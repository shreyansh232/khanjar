// Getting onto ledges and climbing them: catch a ledge when jumping at a climbable facade
// (or automatically when free-running into one), then read input relative to the wall.
import type { CollisionWorld } from '../core/collision';
import type { Input } from '../core/input';
import type { LimbTargets, AnimName } from '../core/types';
import { ledgeFaceOf, type LedgeFace, spanAt, uOf } from '../world/ledges';
import { type PlayerBody, RADIUS } from './body';
import { CLIMB, pushesInto, wallNormal } from './climb';
import { LEDGE, LedgeClimb } from './ledgeClimb';
import { MOVE, type Vec2, yawOf } from './locomotion';
import { wallAhead } from './parkour';

/** A jump pressed this long before reaching a facade still catches a ledge, s. */
const GRAB_BUFFER = 0.35;
/** A jump lifts the hands this much above standing reach. */
const JUMP_REACH = 1.75;
/** While airborne, a ledge this close to the hands is caught. */
const AIR_CATCH = 0.5;
const PUSH_IN = 0.3;
const PULL_AWAY = 0.6;

export interface ClimbFrame {
  anim: AnimName;
  restart: boolean;
  targets: LimbTargets | null;
}

export class WallClimbing {
  private climb: LedgeClimb | null = null;
  private sinceJumpPress = Infinity;
  private regrab = 0;
  /**
   * The direction held when the ledge was caught keeps meaning "up" until released: the camera
   * swings round behind the climber, which would otherwise turn a held key into a shimmy.
   */
  private heldFromGrab = false;

  constructor(private readonly collision: CollisionWorld, private readonly input: Input) {}

  /** Call every frame, before anything else reads the climb. */
  tick(dt: number): void {
    this.regrab = Math.max(0, this.regrab - dt);
    this.sinceJumpPress = this.input.wasPressed('Space') ? 0 : this.sinceJumpPress + dt;
  }

  /** Catches a ledge on the facade ahead, if the player is jumping at it (or free-running into it). */
  tryGrab(body: PlayerBody, dir: Vec2, freeRun: boolean): boolean {
    if (this.regrab > 0) return false;
    // Touching the facade, or within arm's reach of it while jumping / airborne / free-running.
    const reaching = freeRun || body.mode === 'air' || this.sinceJumpPress < GRAB_BUFFER;
    const wall = body.lastWall?.climbable ? body.lastWall
      : reaching ? wallAhead(this.collision.colliders, body.position, dir, RADIUS) : null;
    if (!wall?.tag) return false;
    const normal = wallNormal(wall.box, body.position);
    const face = ledgeFaceOf(wall.tag, normal);
    if (!face || !pushesInto(dir, normal)) return false;
    const row = this.rowToCatch(face, body, freeRun);
    if (row < 0) return false;
    const span = face.rows[row].spans[spanAt(face.rows[row], uOf(face, body.position))];
    const half = LEDGE.handSpacing / 2;
    const u = Math.min(span[1] - half, Math.max(span[0] + half, uOf(face, body.position)));
    this.climb = new LedgeClimb(face, row, u, body.position);
    this.heldFromGrab = true;
    body.mode = 'climb';
    body.velocity.set(0, 0, 0);
    body.yaw = this.climb.yaw;
    return true;
  }

  /** Airborne: the ledge at the hands. On the ground: the lowest ledge a jump can reach. */
  private rowToCatch(face: LedgeFace, body: PlayerBody, freeRun: boolean): number {
    const hands = body.position.y + LEDGE.standingReach;
    const u = uOf(face, body.position);
    const usable = (i: number) => spanAt(face.rows[i], u) >= 0;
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
  update(body: PlayerBody, dt: number, dir: Vec2): ClimbFrame {
    const climb = this.climb;
    if (!climb) return { anim: 'fall', restart: false, targets: null };
    const { normal, along } = climb.face;
    const moving = dir.x !== 0 || dir.z !== 0;
    if (!moving) this.heldFromGrab = false;
    const into = this.heldFromGrab ? 1 : -(dir.x * normal.x + dir.z * normal.z);
    const side = this.heldFromGrab ? 0 : dir.x * along.x + dir.z * along.z;
    const jumpHeld = this.input.isDown('Space');
    if (this.input.wasPressed('KeyC') || (into < -PULL_AWAY && jumpHeld)) return this.letGo(body, into < -PULL_AWAY && jumpHeld);
    const step = climb.update(dt, {
      up: into > PUSH_IN || jumpHeld,
      down: into < -PULL_AWAY,
      side: Math.abs(side) > 0.5 ? side : 0,
      fast: jumpHeld && (this.input.isDown('ShiftLeft') || this.input.isDown('ShiftRight')),
    });
    if (step === 'drop') return this.letGo(body, false);
    body.position.copy(step.position);
    body.yaw = step.yaw;
    if (step.finished) {
      this.climb = null;
      body.place('ground');
    }
    return { anim: step.anim, restart: step.restart, targets: step.targets };
  }

  /** Lets go of the wall; `jumpOff` kicks away from it backwards. */
  letGo(body: PlayerBody, jumpOff: boolean): ClimbFrame {
    const n = this.climb?.face.normal ?? { x: 0, z: 0 };
    const push = jumpOff ? CLIMB.jumpOffSpeed : CLIMB.dropSpeed;
    this.climb = null;
    this.regrab = CLIMB.regrabDelay;
    body.launch({ x: n.x * push, z: n.z * push }, jumpOff ? MOVE.jumpSpeed * 0.75 : 0);
    if (jumpOff) body.yaw = yawOf(n.x, n.z);
    return { anim: jumpOff ? 'jump' : 'fall', restart: false, targets: null };
  }

  release(): void {
    this.climb = null;
  }
}
