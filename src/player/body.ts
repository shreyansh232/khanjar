// The player's physical body: position, velocity, facing and the ground/air state,
// stepped through the collision world each frame.
import { Vector3 } from 'three';
import type { Collider, CollisionWorld } from '../core/collision';
import type { Surface } from '../core/events';
import type { PlayerMode } from '../core/types';
import { isRoof, surfaceUnder } from './climb';
import { MOVE, type Vec2, approachVec } from './locomotion';

/** Scratch: this frame's displacement (the collision world only reads it). */
const STEP = new Vector3();

export const RADIUS = 0.3;
export const HEIGHT = 1.75;

export class PlayerBody {
  readonly velocity = new Vector3();
  yaw = 0;
  mode: PlayerMode = 'ground';
  airTime = 0;
  onRoof = false;
  /** Wall that blocked horizontal motion last step (for grabbing). */
  lastWall: Collider | null = null;

  constructor(readonly position: Vector3, private readonly collision: CollisionWorld) {}

  get groundSpeed(): number {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  /**
   * Steers horizontal velocity toward `target`, applies gravity and resolves collisions.
   * Returns the downward speed of a landing this step, or 0 when there was none.
   */
  step(dt: number, target: Vec2, accel: number): number {
    const v = this.velocity;
    const h = approachVec(v.x, v.z, target.x, target.z, accel * dt);
    v.x = h.x;
    v.z = h.z;
    v.y -= MOVE.gravity * dt;
    const { x, z } = this.position;
    const result = this.collision.move(this.position, STEP.copy(v).multiplyScalar(dt), RADIUS, HEIGHT);
    this.lastWall = result.wall;
    if (result.wall) this.stopAgainstWall(x, z, dt);
    if (result.hitCeiling && v.y > 0) v.y = 0;
    let landing = 0;
    if (result.grounded) {
      if (this.mode === 'air') {
        landing = -v.y;
        this.mode = 'ground';
      }
      v.y = 0;
      this.airTime = 0;
    } else {
      this.airTime += dt;
      if (this.mode === 'ground' && this.airTime > MOVE.coyoteTime) this.mode = 'air';
    }
    this.onRoof = result.grounded && this.standingOnRoof();
    return landing;
  }

  /** What a wall blocked is gone: only the speed the body really moved at is kept (it slides on, or stands). */
  private stopAgainstWall(fromX: number, fromZ: number, dt: number): void {
    if (dt <= 0) return;
    const v = this.velocity;
    const keep = (speed: number, moved: number): number => (moved * speed <= 0 ? 0 : Math.sign(speed) * Math.min(Math.abs(speed), Math.abs(moved)));
    v.x = keep(v.x, (this.position.x - fromX) / dt);
    v.z = keep(v.z, (this.position.z - fromZ) / dt);
  }

  launch(velocity: Vec2, up: number): void {
    this.velocity.set(velocity.x, up, velocity.z);
    this.mode = 'air';
    this.airTime = MOVE.coyoteTime;
  }

  /** After a scripted move: grounded or falling depending on what is underfoot. */
  settle(): void {
    this.velocity.y = 0;
    const floor = this.collision.groundAt(this.position.x, this.position.z, this.position.y, RADIUS);
    this.mode = this.position.y - floor > 0.05 ? 'air' : 'ground';
    this.onRoof = this.standingOnRoof();
  }

  /** Stands on whatever is underfoot (teleport, end of a climb). */
  place(mode: PlayerMode): void {
    this.mode = mode;
    this.airTime = 0;
    this.lastWall = null;
    this.onRoof = this.standingOnRoof();
  }

  /** What the feet are on: street, a roof, a plank or a prop (stall, cart, goods). */
  get surface(): Surface {
    const under = surfaceUnder(this.collision.near(this.position.x, this.position.z, RADIUS), this.position, RADIUS);
    if (!under) return 'street';
    if (under.tag === 'plank') return 'plank';
    return under.climbable ? 'roof' : 'prop';
  }

  /** Hay, straw or cloth underfoot: a fall onto it hurts nobody. */
  get onSoftGround(): boolean {
    const under = surfaceUnder(this.collision.near(this.position.x, this.position.z, RADIUS), this.position, RADIUS);
    return /hay|straw|awning/.test(under?.tag ?? '');
  }

  private standingOnRoof(): boolean {
    return isRoof(surfaceUnder(this.collision.near(this.position.x, this.position.z, RADIUS), this.position, RADIUS));
  }
}
