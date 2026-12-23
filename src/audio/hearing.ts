// The ear in the world: where the camera listens from, what kind of space it is in and what stands between it and a
// sound. The space is measured a few times a second, not every frame.
import { Vector3, type PerspectiveCamera } from 'three';
import type { CollisionWorld } from '../core/collision';
import type { Point } from '../core/events';
import type { Space } from './acoustics';
import type { Listener } from './mix';
import { openness, spaceAt } from './surroundings';

const MEASURE_SECONDS = 0.3;

export class Hearing {
  private measuredAt = -Infinity;
  private space: Space = 'open';
  private readonly heading = new Vector3();

  constructor(private readonly camera: PerspectiveCamera, private readonly collision: CollisionWorld) {}

  readonly listener = (): Listener => {
    const { position: p } = this.camera;
    this.camera.getWorldDirection(this.heading);
    return { x: p.x, y: p.y, z: p.z, fx: this.heading.x, fz: this.heading.z };
  };

  /** The kind of space the listener is in, as of the last measurement. */
  spaceNow(seconds: number): Space {
    if (seconds - this.measuredAt >= MEASURE_SECONDS) {
      this.measuredAt = seconds;
      this.space = spaceAt(this.collision.colliders, this.camera.position);
    }
    return this.space;
  }

  /** 0 (solid wall between) to 1 (clear). */
  openTo(at: Point): number {
    return openness(this.collision, this.camera.position, at);
  }
}
