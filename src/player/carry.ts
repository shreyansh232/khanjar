// What is left of one move when the next one starts before it has ended: the climber's own path into the next, still moving as he
// was. It fades out like a damped spring, so neither his place nor his speed ever jumps.
import { Vector3 } from 'three';

/** How quickly the old movement fades, 1/s. */
const FADE = 13;

const PULL = new Vector3();

export class Carry {
  /** How far he still is from the new move's own path, m. */
  readonly offset = new Vector3();
  private readonly velocity = new Vector3();

  /** A new move begins with him `offset` from its start, moving at `velocity`. */
  start(offset: Vector3, velocity: Vector3): void {
    this.offset.copy(offset);
    this.velocity.copy(velocity);
  }

  update(dt: number): void {
    PULL.copy(this.velocity).addScaledVector(this.offset, FADE);
    const left = Math.exp(-FADE * dt);
    this.offset.addScaledVector(PULL, dt).multiplyScalar(left);
    this.velocity.addScaledVector(PULL, -FADE * dt).multiplyScalar(left);
  }
}
