// What a guard does with his legs outside a fight: walks his round or holds his post, answers a commotion,
// runs the player down, stands off from one he cannot reach, and searches. Perception and weapons are the
// guard's own (guards.ts).
import type { CollisionWorld } from '../core/collision';
import type { Point } from '../core/events';
import type { Vec2 } from '../world/layout';
import type { Body } from './body';
import { Errand } from './errand';
import { FiringSpot } from './firingSpot';
import { closestOnRoute, distanceXZ, headingTo, type P2 } from './geometry';
import { GUARD_TUNING } from './guardBrain';
import type { NavPoint } from './navGrid';
import { RouteCursor } from './path';
import { pathfinderFor } from './pathfinder';
import { type Goal, LEVEL_TOLERANCE } from './pathSearch';
import { Posse, Standoff, sweepSpot } from './standoff';

const WALK_SPEED = 1.4;
const SEARCH_SPEED = 2.2;
const LOOK_AROUND_RATE = 1.4;
/** How long a hunter looks about at one spot of a sweep before moving on, s. */
const SWEEP_LOOK_SECONDS = 1.5;
/** Each hunter makes for his own spot this far round the goal, so a group does not arrive as one man. */
const OWN_SPOT = 1.1;

export interface Beat {
  readonly points: readonly Vec2[];
  /** Height the round is walked at: 0 in the streets, the wall walk for rampart guards. */
  readonly level: number;
  /** A post guard stands still, facing this way. */
  readonly postFacing: number | null;
  /** Posted on a wall or roof with a bow: he hunts from it and never leaves it. */
  readonly holdsWall: boolean;
  readonly id: number;
  /** Shares vantage points among hunters. */
  readonly posse: Posse;
  /** Where on his round he stands a while, point by point; he walks straight on from a point with none. */
  readonly halts?: readonly (Halt | null)[];
}

/** A stand on a round: which way he looks, and for how long, s. */
export interface Halt {
  readonly face: number;
  readonly seconds: number;
}

/** Somebody he has stopped on his round: whom he faces, where he steps to, what he looks at, where his free hand is held. */
export interface Address {
  readonly face: P2;
  readonly stand?: P2;
  readonly eyes?: Point;
  readonly hand?: Point | null;
}

/** A spot he has been told to hold, and the way he looks while he stands there. */
export interface Station {
  readonly at: Goal;
  facing: number;
}

/** Holding a spot he still goes for a man who comes this near it, m. */
const LEAVES_IT_FOR = 9;
/** Farther from it than this he runs, m. */
const HURRIES_BEYOND = 4;

export class GuardDuty {
  /** Set while he must stay by one spot: round, chase and search all give way to it. */
  post: Station | null = null;
  /** Set while the player is somewhere this guard cannot walk to. */
  readonly standoff: Standoff;
  /** A noise to look at, or somewhere the level stands him. */
  readonly errand: Errand;
  /** The man he has stopped on his round to speak to. */
  addressed: Address | null = null;
  /** Wall archers only: where to shoot from. */
  private readonly firing: FiringSpot;
  private readonly route: RouteCursor;
  private lookTime = 0;
  /** How long he has stood at the halt he is at, s. */
  private halted = 0;
  /** Drawn away from his round (prisoners breaking out): where, and for how long yet. */
  private lureAt: Goal | null = null;
  private lureFace: P2 = { x: 0, z: 0 };
  private lureLeft = 0;
  private sweeping: NavPoint | null = null;
  private leg = 0;

  constructor(private readonly collision: CollisionWorld, private readonly body: Body, private readonly beat: Beat) {
    this.route = new RouteCursor(beat.points, 'pingpong');
    this.standoff = new Standoff(beat.posse);
    this.firing = new FiringSpot(beat.posse.firing);
    this.errand = new Errand(collision, body, () => this.rejoin());
  }

  /** Taken up already: stopped to speak, drawn off, or held where no noise reaches him. */
  get busy(): boolean { return this.addressed !== null || this.lureAt !== null || this.errand.deaf; }

  /** Back to the start of the round. */
  reset(): void {
    const { points, level, postFacing } = this.beat;
    this.route.reset();
    this.lureAt = null;
    this.addressed = null;
    this.post = null;
    this.errand.reset();
    this.standoff.lift();
    this.firing.release();
    this.sweeping = null;
    this.leg = 0;
    this.halted = 0;
    const [x, z] = points[0];
    const [nx, nz] = points[1];
    this.body.place(x, z, postFacing ?? Math.atan2(nx - x, nz - z), level);
    this.route.next();
  }

  /** Draws an unaware guard to `at` for `seconds`, to stand there watching `face`; an alerted one ignores it. */
  lure(at: Goal, seconds: number, face: P2 = { x: at.x - 4, z: at.z }): void {
    this.lureAt = at;
    this.lureFace = face;
    this.lureLeft = seconds;
  }

  /** After a search he may be far from his round; heads for the nearest waypoint. */
  rejoin(): void {
    this.halted = 0;
    this.route.rejoinAt(this.route.nearestIndex(this.body.position));
  }

  patrol(dt: number): void {
    this.lookTime = 0;
    this.standoff.lift();
    this.firing.release();
    if (this.post) return this.hold(this.post, dt);
    if (this.addressed) return this.attend(this.addressed, dt);
    if (this.lured(dt) || this.errand.update(dt)) return;
    const { postFacing } = this.beat;
    const there = this.walk({ ...this.route.point, y: this.beat.level }, WALK_SPEED, dt);
    if (postFacing === null) {
      const halt = there ? this.beat.halts?.[this.route.index] : null;
      if (halt && this.halted < halt.seconds) {
        this.halted += dt;
        this.body.animate('idle');
        this.body.turnTo(halt.face, dt);
        return;
      }
      if (there) {
        this.halted = 0;
        this.route.next();
      }
      this.body.animate('walk');
    } else if (there) {
      this.body.animate('idle');
      this.body.turnTo(postFacing, dt);
    } else {
      this.body.animate('walk');
    }
  }

  /** Facing the man, stepping first to where he has to stand. */
  private attend({ face, stand }: Address, dt: number): void {
    const stepping = !!stand && distanceXZ(this.body.position, stand) > 0.1;
    if (stepping) this.body.dash(this.collision, stand, WALK_SPEED, dt, face);
    else this.body.turnTo(headingTo(this.body.position, face), dt);
    this.body.animate(stepping ? 'walk' : 'idle');
  }

  /** Runs for where the player was last seen. */
  chase(at: Goal, dt: number): void {
    this.lureAt = null;
    this.errand.drop();
    if (this.post && distanceXZ(at, this.post.at) > LEAVES_IT_FOR) return this.hold(this.post, dt);
    if (this.onWall) return this.manWall(at, GUARD_TUNING.chaseSpeed, dt);
    if (this.standoff.holds(at, this.body.position)) return this.watchFrom(at, dt);
    this.standoff.lift();
    const arrived = this.walk(this.ownSpot(at), GUARD_TUNING.chaseSpeed, dt);
    this.body.animate(arrived ? 'guard' : 'run');
    if (this.body.unreachable) this.standoff.begin(this.ground, at, this.body.position);
  }

  /** Looks for a lost player where he was last seen, or round the building he was on. */
  search(at: Goal, dt: number): void {
    this.errand.drop();
    if (this.post) return this.hold(this.post, dt);
    if (this.onWall) return this.manWall(at, SEARCH_SPEED, dt);
    if (this.standoff.quarry) return this.sweep(at, dt);
    if (this.walk(this.ownSpot(at), SEARCH_SPEED, dt)) this.lookAbout(dt);
    else this.body.animate('walk');
  }

  private hold({ at, facing }: Station, dt: number): void {
    const far = distanceXZ(this.body.position, at) > HURRIES_BEYOND;
    if (this.walk(at, far ? GUARD_TUNING.chaseSpeed : WALK_SPEED, dt)) {
      this.body.animate('idle');
      this.body.turnTo(facing, dt);
    } else {
      this.body.animate(far ? 'run' : 'walk');
    }
  }

  /** Posted up and still up there: an archer knocked or placed on the ground hunts like anyone else. */
  private get onWall(): boolean {
    return this.beat.holdsWall && Math.abs(this.body.position.y - this.beat.level) < LEVEL_TOLERANCE;
  }

  private get ground() {
    return { collision: this.collision, grid: pathfinderFor(this.collision).grid };
  }

  private walk(goal: Goal, speed: number, dt: number): boolean {
    return this.body.navigate(this.collision, goal, speed, dt);
  }

  private lured(dt: number): boolean {
    if (!this.lureAt) return false;
    this.lureLeft -= dt;
    if (this.lureLeft <= 0) {
      this.lureAt = null;
      return false;
    }
    if (this.walk(this.ownSpot(this.lureAt), WALK_SPEED, dt)) {
      this.body.animate('idle');
      this.body.turnTo(headingTo(this.body.position, this.lureFace), dt);
    } else {
      this.body.animate('walk');
    }
    return true;
  }

  /** `at`, offset to this guard's own side of it when nothing stands between the two. */
  private ownSpot(at: Goal): Goal {
    const y = at.y ?? this.beat.level;
    const angle = this.beat.id * 2.4;
    const spot = { x: at.x + Math.sin(angle) * OWN_SPOT, y, z: at.z + Math.cos(angle) * OWN_SPOT };
    return this.ground.grid.walk({ x: at.x, y, z: at.z }, spot.x, spot.z) === null ? at : spot;
  }

  private watchFrom(at: Goal, dt: number): void {
    this.standoff.update(dt, this.ground, at, this.body.position);
    const { spot } = this.standoff;
    if (spot && !this.walk(spot, GUARD_TUNING.chaseSpeed, dt)) {
      this.body.animate('run');
      return;
    }
    this.body.animate('guard');
    this.body.turnTo(headingTo(this.body.position, at), dt);
  }

  private sweep(around: Goal, dt: number): void {
    this.sweeping ??= sweepSpot(this.ground.grid, around, this.body.position.y, this.beat.id, this.leg);
    if (this.sweeping && !this.walk(this.sweeping, SEARCH_SPEED, dt) && !this.body.unreachable) {
      this.body.animate('walk');
      this.lookTime = 0;
      return;
    }
    this.lookAbout(dt);
    if (this.lookTime < SWEEP_LOOK_SECONDS) return;
    this.lookTime = 0;
    this.sweeping = null;
    this.leg++;
  }

  private lookAbout(dt: number): void {
    this.lookTime += dt;
    this.body.animate('idle');
    this.body.turnTo(this.body.facing + LOOK_AROUND_RATE * dt * Math.sign(Math.sin(this.lookTime)), dt);
  }

  /**
   * Goes to a spot on his own level with a shot at `at`; with none, along his walk to the point nearest it.
   * He never leaves the wall.
   */
  private manWall(at: Goal, speed: number, dt: number): void {
    const post = { ...closestOnRoute(this.beat.points, at), y: this.beat.level };
    const goal = this.firing.update(dt, this.ground, post, at) ?? post;
    if (this.walk(goal, speed, dt)) {
      this.body.animate('idle');
      this.body.turnTo(headingTo(this.body.position, at), dt);
    } else {
      this.body.animate('run');
    }
  }
}
