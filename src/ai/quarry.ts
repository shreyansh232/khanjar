// A man who is followed. He walks his own road, stops where he would, looks over his shoulder after a warning that can
// be read, steps into a doorway when he is sure somebody is watching him, and waits for whoever has lost him: never a
// chase, and never a failure. Pure: the world says where he is and what can be seen, and moves him as he orders.
import type { Vec2 } from '../world/layout';
import { stepMeter } from './detection';
import { distanceXZ, headingTo, p2, type P2 } from './geometry';

export const QUARRY = {
  /** His walk, and his walk while he lifts his head before looking round, m/s. */
  pace: 1.35, slowed: 0.5,
  warnSeconds: 0.8,
  /** Turned about, looking back along his road, s. */
  lookSeconds: 2.2,
  stopSeconds: 6,
  /** In a doorway, s; and then until the man has been out of his sight this long. */
  asideSeconds: 12, clearSeconds: 1,
  /** How far he sees, m. */
  sight: 14,
  /** Lost: farther than this (m) and out of the man's sight for this long (s). */
  lostBeyond: 35, lostSeconds: 8,
  /** Found again: in sight within the first, or merely as near as the second, m. */
  foundInSight: 25, foundAnyway: 10,
  /** How long he lingers over his cup once he has been pointed out, minding nobody, s. */
  setOffSeconds: 5,
  /** The doubt left in him as he steps out of a doorway again. */
  stillWary: 0.4,
  /** Walking, and no farther than the second (m) in the first (s): he gives the spot up. */
  stuckSeconds: 5, stuckWithin: 0.5,
} as const;

/** A corner of his road. */
export interface Waypoint {
  readonly at: Vec2;
  /** He stands a while here, facing this way (0 = +z). */
  readonly stop?: number;
  /** He looks back from here. */
  readonly look?: true;
  /** Once he has left it he minds who is about: the man only when he has first had him at his back, or anyone at once. */
  readonly heeds?: Heed;
}

export type Heed = 'behind' | 'anyone';

export interface Road {
  /** From where he waits to where he is bound. */
  readonly waypoints: readonly Waypoint[];
  /** Places beside the road to step aside into. */
  readonly doorways: readonly Vec2[];
  /** Which way he stands once he is there. */
  readonly endFacing: number;
}

export type QuarryMode = 'waiting' | 'settingOff' | 'walking' | 'stopped' | 'warning' | 'looking' | 'aside' | 'arrived';

/** What can be known of this moment. */
export interface Senses {
  readonly at: P2;
  /** The man is in his sight, and doubt fills at this rate while he is. */
  seen: boolean;
  rate: number;
  /** To the man, m; which way he is from here; whether he is at his back; whether the man has him in sight. */
  distance: number;
  bearing: number;
  behind: boolean;
  inView: boolean;
}

/** What his body should do now. */
export interface Orders {
  goal: P2 | null;
  speed: number;
  /** Which way to turn while standing. */
  face: number | null;
  /** His head is up: he is about to look round. */
  headUp: boolean;
}

export type QuarryEvent = 'doubted' | 'lost' | 'arrived' | null;

/** Near enough to a corner to have reached it, m. */
const REACHED = 0.5;
/** A doorway farther off than this is no refuge: he stands where he is, m. */
const DOORWAY_REACH = 12;

export class Quarry {
  mode: QuarryMode = 'waiting';
  /** The corner he is walking to, or standing at. */
  leg = 1;
  doubt = 0;
  lost = false;
  readonly orders: Orders = { goal: null, speed: 0, face: null, headUp: false };
  private timer = 0;
  private lostFor = 0;
  private clearFor = 0;
  private refuge: P2 = { x: 0, z: 0 };
  private stuckFor = 0;
  private stuckAt: P2 = { x: 0, z: 0 };
  /** Whom he has come to mind; until then he sets out thinking of nothing. */
  private heed: Heed | null = null;
  /** The road's corners and doorways as points, made once: he asks after them every frame. */
  private readonly corners: readonly P2[];
  private readonly doorways: readonly P2[];

  constructor(private readonly road: Road) {
    this.corners = road.waypoints.map((w) => p2(w.at));
    this.doorways = road.doorways.map(p2);
    this.recallHeed();
  }

  get marked(): boolean {
    return this.mode !== 'waiting';
  }

  /** How many of his stops he has come to. */
  get stopsMade(): number {
    const { waypoints } = this.road;
    let made = 0;
    for (let i = 0; i < waypoints.length; i++) {
      if (waypoints[i].stop !== undefined && (i < this.leg || (i === this.leg && this.mode === 'stopped'))) made++;
    }
    return made;
  }

  /** Where he is bound next, to stand: a stop, or the end of the road. */
  get nextStop(): Vec2 {
    const { waypoints } = this.road;
    return (waypoints.slice(this.leg).find((w) => w.stop !== undefined) ?? waypoints[waypoints.length - 1]).at;
  }

  /** He has been pointed out, and will soon be on his way. */
  mark(): void {
    if (this.mode === 'waiting') this.enter('settingOff');
  }

  reset(): void {
    this.restore(1, 'waiting');
  }

  /** Blows close by: he gets off the road until they are over. */
  startle(at: P2): void {
    if (this.marked && this.mode !== 'aside') this.stepAside(at);
  }

  /** Back where he was on his road, bound for corner `leg`, with nothing on his mind. */
  restore(leg: number, mode: QuarryMode): void {
    this.leg = leg;
    this.recallHeed();
    this.doubt = 0;
    this.lost = false;
    this.lostFor = 0;
    const settled = mode === 'waiting' || mode === 'settingOff' || mode === 'arrived';
    this.enter(settled ? mode : 'walking');
    this.halt(null);
  }

  step(dt: number, senses: Senses): QuarryEvent {
    if (this.mode === 'waiting') return null;
    this.timer += dt;
    if (this.heed === 'behind' && senses.behind) this.heed = 'anyone';
    const seen = senses.seen && this.heed === 'anyone' && this.mode !== 'settingOff';
    this.doubt = stepMeter(this.doubt, seen ? senses.rate : 0, dt);
    this.clearFor = seen ? 0 : this.clearFor + dt;
    const event = this.keepInTouch(dt, senses);
    if (this.doubt >= 1 && this.mode !== 'aside') {
      this.stepAside(senses.at);
      return 'doubted';
    }
    return this.act(dt, senses) ?? event;
  }

  private act(dt: number, { at, bearing }: Senses): QuarryEvent {
    const corner = this.road.waypoints[this.leg];
    switch (this.mode) {
      case 'settingOff':
        this.halt(null);
        if (this.timer >= QUARRY.setOffSeconds) this.enter('walking');
        break;
      case 'walking':
        this.walk(this.corners[this.leg], QUARRY.pace);
        if (this.reached(dt, at, this.corners[this.leg])) return this.atCorner(corner);
        break;
      case 'stopped':
        this.halt(corner.stop ?? null);
        if (!this.lost && this.timer >= QUARRY.stopSeconds) this.goOn(corner);
        break;
      case 'warning':
        this.walk(this.corners[this.leg], QUARRY.slowed);
        this.orders.headUp = true;
        if (this.timer >= QUARRY.warnSeconds) this.enter('looking');
        break;
      case 'looking':
        this.halt(this.backAlongRoad());
        if (this.timer >= QUARRY.lookSeconds) this.enter('walking');
        break;
      case 'aside':
        if (this.reached(dt, at, this.refuge)) this.halt(bearing);
        else this.walk(this.refuge, QUARRY.pace);
        if (this.timer >= QUARRY.asideSeconds && this.clearFor >= QUARRY.clearSeconds) {
          this.doubt = Math.min(this.doubt, QUARRY.stillWary);
          this.enter('walking');
        }
        break;
      case 'arrived':
        this.halt(this.road.endFacing);
        break;
    }
    return null;
  }

  /** The way from the corner he has just left to the one before it. */
  private backAlongRoad(): number {
    return headingTo(this.corners[this.leg - 1], this.corners[this.leg - 2]);
  }

  private atCorner(corner: Waypoint): QuarryEvent {
    if (this.leg === this.road.waypoints.length - 1) {
      this.enter('arrived');
      this.lost = false;
      return 'arrived';
    }
    if (corner.stop !== undefined) this.enter('stopped');
    else this.goOn(corner);
    return null;
  }

  /** Leaves a corner, looking back from it if it is one to look back from and somebody may be there. */
  private goOn(corner: Waypoint): void {
    this.leg++;
    this.takeHeed(corner);
    this.enter(corner.look && !this.lost ? 'warning' : 'walking');
  }

  /** Whom he minds by the corners already behind him. */
  private recallHeed(): void {
    this.heed = null;
    for (const corner of this.road.waypoints.slice(0, this.leg)) this.takeHeed(corner);
  }

  private takeHeed({ heeds }: Waypoint): void {
    if (heeds && this.heed !== 'anyone') this.heed = heeds;
  }

  private keepInTouch(dt: number, { distance, inView }: Senses): QuarryEvent {
    // On the last stretch, or at the end of it (even stepped aside from there), there is nowhere left to lose him to.
    if (this.leg === this.road.waypoints.length - 1) {
      this.lost = false;
      return null;
    }
    if (this.lost) {
      this.lost = !((inView && distance < QUARRY.foundInSight) || distance < QUARRY.foundAnyway);
      return null;
    }
    this.lostFor = distance > QUARRY.lostBeyond && !inView ? this.lostFor + dt : 0;
    if (this.lostFor < QUARRY.lostSeconds) return null;
    this.lost = true;
    this.lostFor = 0;
    return 'lost';
  }

  private stepAside(at: P2): void {
    const doors = this.doorways.filter((d) => distanceXZ(at, d) <= DOORWAY_REACH);
    this.refuge = doors.reduce((best, d) => (distanceXZ(at, d) < distanceXZ(at, best) ? d : best), doors[0] ?? { ...at });
    this.clearFor = 0;
    this.enter('aside');
  }

  /** True once he is at `goal`, or has plainly given up getting there. */
  private reached(dt: number, at: P2, goal: P2): boolean {
    if (distanceXZ(at, goal) <= REACHED) return true;
    this.stuckFor += dt;
    if (distanceXZ(at, this.stuckAt) > QUARRY.stuckWithin) {
      this.stuckAt = { x: at.x, z: at.z };
      this.stuckFor = 0;
    }
    return this.stuckFor >= QUARRY.stuckSeconds;
  }

  private enter(mode: QuarryMode): void {
    this.mode = mode;
    this.timer = 0;
    this.stuckFor = 0;
  }

  private walk(goal: P2, speed: number): void {
    this.orders.goal = goal;
    this.orders.speed = speed;
    this.orders.face = null;
    this.orders.headUp = false;
  }

  private halt(face: number | null): void {
    this.orders.goal = null;
    this.orders.speed = 0;
    this.orders.face = face;
    this.orders.headUp = false;
  }
}
