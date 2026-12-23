// The people of every quarter but the bazaar. There are far more places for them than bodies: a small company of
// characters is lent to whichever groups are near the camera, and only ever changes places where nobody can see it.
import { Frustum, Matrix4, Sphere, Vector3 } from 'three';
import type { GameContext } from '../core/types';
import { Body } from './body';
import { Ring, Strollers, type CrowdGroup, type Flights } from './crowdGroups';
import { planFolk } from './folkPlan';
import { distanceXZ, type P2 } from './geometry';

const FOLK_SEED = 1631;
export const FOLK_TUNING = {
  /** Characters shared by all the quarters. */
  company: 64,
  /** Those of them there from the start, and all that go out on a machine that cannot keep up. */
  core: 30,
  /** Seconds between one more of the rest and the next, so that loading does not wait for them. */
  joining: 0.1,
  /** Groups nearer than this get bodies, and keep them until they are this much farther away, m. */
  reach: 92,
  release: 108,
  /** From here on a figure is a few pixels in the haze and may appear in plain view, m. */
  faint: 74,
  /** Never fill or empty a place closer than this, even behind the camera's back, m. */
  close: 12,
  /** A nearer group may take bodies from one at least this much farther off, m. */
  worthMoving: 18,
  /** The camera has cut to another place when it moves this far between looks: everyone may be put down at once, m. */
  cut: 25,
  /** Seconds between looks at who should be where. */
  every: 0.4,
} as const;

const EYE = 1.5;
const FRUSTUM = new Frustum();
const VIEW = new Matrix4();
const AT = new Vector3();
const GROUP_BOUNDS = new Sphere(new Vector3(), 3);

export class DistrictFolk {
  /** The whole company, in the scene or waiting. */
  readonly bodies: Body[] = [];
  /** Set while the machine cannot keep up. */
  strained = false;
  private readonly groups: readonly CrowdGroup[];
  private readonly waiting: Body[] = [];
  private clock: number = FOLK_TUNING.every;
  private sinceJoined = 0;
  private readonly lastEye = new Vector3(Infinity, 0, 0);
  private cut = true;

  constructor(private readonly ctx: GameContext, private readonly flights: Flights) {
    this.groups = planFolk(FOLK_SEED).map((p) => (p.kind === 'walk' ? new Strollers(ctx, p.points, p.party, flights) : new Ring(ctx, p.places, flights, true)));
    while (this.bodies.length < FOLK_TUNING.core) this.join();
  }

  /** Those standing somewhere in the city now. */
  get present(): readonly Body[] {
    return this.groups.flatMap((g) => g.bodies);
  }

  update(dt: number): void {
    this.sinceJoined += dt;
    if (this.sinceJoined >= FOLK_TUNING.joining && this.bodies.length < this.most) {
      this.sinceJoined = 0;
      this.join();
    }
    this.clock += dt;
    if (this.clock >= FOLK_TUNING.every) {
      this.clock = 0;
      this.recast();
    }
    for (const group of this.groups) group.update(dt);
  }

  reset(): void {
    for (const group of this.groups) {
      this.dismiss(group);
      group.reset();
    }
    this.clock = FOLK_TUNING.every;
  }

  /** How many may be out at once. */
  private get most(): number {
    return this.strained ? FOLK_TUNING.core : FOLK_TUNING.company;
  }

  /** How many more can be called in now; below zero when too many are out. */
  private get free(): number {
    return Math.min(this.waiting.length, this.most - (this.bodies.length - this.waiting.length));
  }

  private join(): void {
    const body = new Body(this.ctx, 'civilian', FOLK_SEED + this.bodies.length);
    body.character.root.visible = false;
    this.bodies.push(body);
    this.waiting.push(body);
  }

  /** Sends home the groups left behind and calls in those the camera is coming to, nearest first. */
  private recast(): void {
    const eye = this.ctx.camera.position;
    this.cut = !(this.lastEye.distanceTo(eye) < FOLK_TUNING.cut);
    this.lastEye.copy(eye);
    FRUSTUM.setFromProjectionMatrix(VIEW.multiplyMatrices(this.ctx.camera.projectionMatrix, this.ctx.camera.matrixWorldInverse));
    const away = (g: CrowdGroup): number => distanceXZ(g.spot, eye);
    for (const g of this.groups) if (g.bodies.length > 0 && away(g) > FOLK_TUNING.release) this.dismiss(g);
    if (this.free < 0) this.makeRoom(0, 0, away);
    const wanted = this.groups.filter((g) => g.bodies.length === 0 && away(g) < FOLK_TUNING.reach).sort((a, b) => away(a) - away(b));
    for (const g of wanted) {
      if (!this.unseen(g)) continue;
      if (this.free < g.size) this.makeRoom(g.size, away(g) + FOLK_TUNING.worthMoving, away);
      if (this.free < g.size) return;
      this.summon(g);
    }
  }

  /** Dismisses unseen groups beyond `farther`, farthest first, until `size` more could be called in. */
  private makeRoom(size: number, farther: number, away: (g: CrowdGroup) => number): void {
    const idle = this.groups.filter((g) => g.bodies.length > 0 && away(g) > farther && this.unseen(g)).sort((a, b) => away(b) - away(a));
    for (const g of idle) {
      if (this.free >= size) return;
      this.dismiss(g);
    }
  }

  private summon(group: CrowdGroup): void {
    const bodies = this.waiting.splice(0, group.size);
    for (const body of bodies) body.character.root.visible = true;
    group.fill(bodies);
  }

  private dismiss(group: CrowdGroup): void {
    for (const body of group.bodies) {
      body.character.root.visible = false;
      this.flights.delete(body);
      this.waiting.push(body);
    }
    group.fill([]);
  }

  /** True where a figure can come or go without the player noticing: just after a cut, far in the haze, out of frame or behind a wall. */
  private unseen({ spot, bodies }: CrowdGroup): boolean {
    if (this.cut) return true;
    const places: readonly P2[] = bodies.length > 0 ? bodies.map((b) => b.position) : [spot];
    const eye = this.ctx.camera.position;
    return places.every(({ x, z }) => {
      const distance = Math.hypot(x - eye.x, z - eye.z);
      if (distance < FOLK_TUNING.close) return false;
      if (distance > FOLK_TUNING.faint) return true;
      GROUP_BOUNDS.center.set(x, 1, z);
      return !FRUSTUM.intersectsSphere(GROUP_BOUNDS) || !this.ctx.collision.lineOfSight(eye, AT.set(x, EYE, z));
    });
  }
}
