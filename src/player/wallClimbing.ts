// Getting onto ledges and climbing them: catch a ledge when jumping at a climbable facade
// (or automatically when free-running into one), then read input relative to the wall.
import { Object3D, Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import { events } from '../core/events';
import type { Input } from '../core/input';
import type { LimbTargets, AnimName } from '../core/types';
import { clampToRow } from '../world/ledgeRows';
import { ledgeFaceOf, LEDGE_FACES, type LedgeFace, uOf } from '../world/ledges';
import { type PlayerBody, RADIUS } from './body';
import { CLIMB, pushesInto, wallNormal } from './climb';
import type { WallPlane } from './camera';
import { LedgeClimb, type Limbs } from './ledgeClimb';
import { LEDGE } from './ledgeTuning';
import { cornerLanding } from './ledgeWrap';
import { crenelGap } from './parkour';
import { outAt } from './ledgePose';
import { MOVE, type Vec2, yawOf } from './locomotion';
import { wallAhead } from './parkour';

/** A jump pressed this long before reaching a facade still catches a ledge, s. */
const GRAB_BUFFER = 0.35;
/** A jump lifts the hands this much above standing reach. */
const JUMP_REACH = 1.75;
/** While airborne, a ledge this close to the hands is caught. */
const AIR_CATCH = 0.5;
/** A hold this far to the side of where he meets the wall can still be caught: he jumps across to it, m. */
const GRAB_ASIDE = 0.8;
/**
 * The lens stands this far off the wall plane while climbing: clear of the balconies and panels that project up to
 * 1.3 m, and far enough back that it sees the climber, not just stone.
 */
const CLIMB_STAND_OFF = 2.3;
/** A roof edge is within this far of the player (inside the parapet) to be lowered over, m. */
const LOWER_REACH = 0.9;
/** And a gap in it this far to the side, m. */
const LOWER_ASIDE = 0.5;
/** Leaving the wall sideways (no hold to leap to): speed along the wall and away from it, m/s. */
const SIDE_EJECT = { along: 5.2, out: 1.5, up: 0.7 } as const;
/** Facades are looked for within this far of the body, m. */
const REACH_AHEAD = 1.5;
const PUSH_IN = 0.3;
const PULL_AWAY = 0.6;

export interface ClimbFrame {
  anim: AnimName;
  clipTime?: number;
  targets: LimbTargets | null;
}

/** The wrists and ankles as animated right now (where a catch's reach starts). */
function limbsOf(root: Object3D): Limbs {
  root.updateMatrixWorld(true);
  const at = (name: string): Vector3 => root.getObjectByName(name)!.getWorldPosition(new Vector3());
  return { hands: { L: at('hand_l'), R: at('hand_r') }, soles: { L: at('foot_l'), R: at('foot_r') } };
}

/** Input axes (forward, strafe) as held. */
export interface Axes { forward: number; strafe: number }

export class WallClimbing {
  private climb: LedgeClimb | null = null;
  private sinceJumpPress = Infinity;
  private regrab = 0;
  /**
   * Keys held when the wall under him changes keep their meaning while they stay exactly as held: "up" when a ledge
   * is caught, "along" when he goes round a corner. The camera still has to swing round behind him, and until it has
   * the same keys would read as a shimmy, or as "away from the wall" and drop him. Any change of keys (a new one
   * pressed, one let go) reads relative to the wall again.
   */
  private held: { axes: Axes; into: number; side: number } | null = null;

  constructor(
    private readonly collision: CollisionWorld,
    private readonly input: Input,
    private readonly root: Object3D,
  ) {}

  /** He has not just let go of a hold. */
  get handsFree(): boolean { return this.regrab <= 0; }

  /**
   * Call every frame, before anything else reads the climb. A jump is still wanted while Space is held, and while he is
   * `busy` getting onto what stands before the wall.
   */
  tick(dt: number, busy = false): void {
    this.regrab = Math.max(0, this.regrab - dt);
    if (this.input.wasPressed('Space') || this.input.isDown('Space')) this.sinceJumpPress = 0;
    else if (!busy) this.sinceJumpPress += dt;
  }

  /** Catches a ledge on the facade ahead, if the player is jumping at it (or free-running into it). */
  tryGrab(body: PlayerBody, dir: Vec2, freeRun: boolean, axes: Axes): boolean {
    if (this.regrab > 0) return false;
    // Touching the facade, or within arm's reach of it while jumping / airborne / free-running.
    const reaching = freeRun || body.mode === 'air' || this.sinceJumpPress < GRAB_BUFFER;
    const wall = body.lastWall?.climbable ? body.lastWall
      : reaching ? wallAhead(this.collision.near(body.position.x, body.position.z, REACH_AHEAD), body.position, dir, RADIUS) : null;
    if (!wall?.tag) return false;
    const normal = wallNormal(wall.box, body.position);
    const face = ledgeFaceOf(wall.tag, normal);
    if (!face || !pushesInto(dir, normal)) return false;
    const row = this.rowToCatch(face, body, freeRun);
    if (row < 0) return false;
    const u = clampToRow(face.rows[row], uOf(face, body.position))!;
    this.climb = new LedgeClimb(face, row, u, body.position, limbsOf(this.root));
    this.held = { axes: { ...axes }, into: 1, side: 0 };
    if (body.mode === 'ground') events.emit('jump', { at: body.position.clone() });
    body.mode = 'climb';
    body.velocity.set(0, 0, 0);
    body.yaw = this.climb.yaw;
    return true;
  }

  /** Airborne: the ledge at the hands. On the ground: the lowest ledge a jump can reach. */
  private rowToCatch(face: LedgeFace, body: PlayerBody, freeRun: boolean): number {
    const hands = body.position.y + LEDGE.standingReach;
    const u = uOf(face, body.position);
    const usable = (i: number) => {
      const nearest = clampToRow(face.rows[i], u);
      return nearest !== null && Math.abs(nearest - u) <= GRAB_ASIDE;
    };
    if (body.mode === 'air') {
      return face.rows.findIndex((r, i) => Math.abs(r.y - hands) <= AIR_CATCH && usable(i));
    }
    const jumping = this.sinceJumpPress < GRAB_BUFFER || freeRun;
    if (!jumping) return -1;
    return face.rows.findIndex((r, i) => r.y >= hands - 0.3 && r.y <= hands + JUMP_REACH && usable(i));
  }

  /**
   * One frame on the ledges. `dir` is the camera-relative input direction: into the wall climbs,
   * sideways shimmies, away climbs down (or lets go at the bottom); away + jump kicks off the wall.
   */
  update(body: PlayerBody, dt: number, dir: Vec2, axes: Axes): ClimbFrame {
    const climb = this.climb;
    if (!climb) return { anim: 'fall', targets: null };
    const { normal, along } = climb.face;
    if (this.held && (axes.forward !== this.held.axes.forward || axes.strafe !== this.held.axes.strafe)) this.held = null;
    const into = this.held ? this.held.into : -(dir.x * normal.x + dir.z * normal.z);
    const side = this.held ? this.held.side : dir.x * along.x + dir.z * along.z;
    // Held, or tapped and up again before this frame.
    const jumpHeld = this.input.isDown('Space') || this.input.wasPressed('Space');
    const shift = this.input.isDown('ShiftLeft') || this.input.isDown('ShiftRight');
    // Shift + C is the free-run down: climb down fast and drop clear at the bottom. C alone lets go.
    const freeDown = shift && this.input.isDown('KeyC');
    if ((this.input.wasPressed('KeyC') && !shift) || (into < -PULL_AWAY && jumpHeld)) return this.letGo(body, into < -PULL_AWAY && jumpHeld);
    if (this.input.wasPressed('Space') && Math.abs(side) > 0.5 && into < PUSH_IN) {
      const direction = side > 0 ? 1 : -1;
      if (climb.leap(direction)) events.emit('jump', { at: body.position.clone() });
      else if (climb.idle) return this.sideEject(body, direction);
    }
    const wrapped = Math.abs(side) > 0.5 && !jumpHeld && climb.idle ? this.wrapCorner(climb, side > 0 ? 1 : -1) : null;
    if (wrapped) {
      this.climb = wrapped;
      this.held = { axes: { ...axes }, into: 0, side: Math.sign(side) };
    }
    const step = (wrapped ?? climb).update(dt, {
      up: (into > PUSH_IN || jumpHeld) && !freeDown,
      down: into < -PULL_AWAY || freeDown,
      side: Math.abs(side) > 0.5 ? side : 0,
      fast: freeDown || (jumpHeld && shift),
    });
    if (step === 'drop') return this.letGo(body, false);
    body.position.copy(step.position);
    body.yaw = step.yaw;
    if (step.finished) {
      this.climb = null;
      body.place('ground');
      // Topping out with a key held rolls straight into a walk across the roof, not a stand-and-wait.
      if (axes.forward !== 0 || axes.strafe !== 0) body.velocity.set(-normal.x * MOVE.walkSpeed, 0, -normal.z * MOVE.walkSpeed);
    }
    return { anim: step.anim, clipTime: step.clipTime, targets: step.targets };
  }

  /** Free-run down at a roof edge: climbs over the parapet into a hang on the wall below. */
  tryLower(body: PlayerBody, dir: Vec2): boolean {
    if (this.regrab > 0) return false;
    const pos = body.position;
    for (const face of LEDGE_FACES) {
      if (Math.abs(face.top - pos.y) > 0.05 || dir.x * face.normal.x + dir.z * face.normal.z < 0.5) continue;
      const out = outAt(face, pos);
      const u = clampToRow(face.rows[face.rows.length - 1], crenelGap(face, uOf(face, pos)));
      if (out > 0.1 || out < -LOWER_REACH || u === null || Math.abs(u - uOf(face, pos)) > LOWER_ASIDE) continue;
      this.climb = new LedgeClimb(face, face.rows.length - 1, u, pos, limbsOf(this.root), 'lower', body.yaw);
      this.held = null;
      body.mode = 'climb';
      body.velocity.set(0, 0, 0);
      events.emit('jump', { at: pos.clone() });
      return true;
    }
    return false;
  }

  /** The climb round the building corner at the end of this row, if the next face has a hold there. */
  private wrapCorner(climb: LedgeClimb, direction: -1 | 1): LedgeClimb | null {
    const next = cornerLanding(climb.face, climb.bodyRow, climb.bodyU, direction);
    if (!next) return null;
    return LedgeClimb.wrapped(next.face, climb.bodyRow, next.u, climb);
  }

  /** Throws himself off the wall along it, with no hold to land on; the air catch can still take a ledge beyond. */
  private sideEject(body: PlayerBody, direction: -1 | 1): ClimbFrame {
    const face = this.climb!.face;
    this.climb = null;
    this.regrab = CLIMB.regrabDelay;
    const v = {
      x: face.along.x * direction * SIDE_EJECT.along + face.normal.x * SIDE_EJECT.out,
      z: face.along.z * direction * SIDE_EJECT.along + face.normal.z * SIDE_EJECT.out,
    };
    body.launch(v, SIDE_EJECT.up + MOVE.jumpSpeed * 0.6);
    body.yaw = yawOf(v.x, v.z);
    return { anim: 'jump', targets: null };
  }

  /** Lets go of the wall; `jumpOff` kicks away from it backwards. */
  letGo(body: PlayerBody, jumpOff: boolean): ClimbFrame {
    const n = this.climb?.face.normal ?? { x: 0, z: 0 };
    const push = jumpOff ? CLIMB.jumpOffSpeed : CLIMB.dropSpeed;
    this.climb = null;
    this.regrab = CLIMB.regrabDelay;
    body.launch({ x: n.x * push, z: n.z * push }, jumpOff ? MOVE.jumpSpeed * 0.75 : 0);
    if (jumpOff) body.yaw = yawOf(n.x, n.z);
    return { anim: jumpOff ? 'jump' : 'fall', targets: null };
  }

  /** The wall being climbed, for the camera to stay in front of; none once the climber is over the parapet. */
  wallFor(feet: Vector3): WallPlane | null {
    const face = this.climb?.face;
    if (!face || outAt(face, feet) < 0) return null;
    return { x: face.origin.x, z: face.origin.z, nx: face.normal.x, nz: face.normal.z, clearance: CLIMB_STAND_OFF };
  }

  release(): void {
    this.climb = null;
  }
}
