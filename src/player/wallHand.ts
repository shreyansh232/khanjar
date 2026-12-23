// A hand put up against a wall he is walking into, instead of standing with his nose to the bricks.
import { Vector3 } from 'three';
import type { Collider, CollisionWorld } from '../core/collision';
import type { LimbTargets } from '../core/types';
import type { PlayerBody } from './body';

const HAND = {
  /** Slower than this he is held by the wall, not sliding along it, m/s. */
  held: 0.6,
  /** Where the hand goes: this high, this far to his left, on a wall no further off than `reach`, m. */
  height: 1.3,
  left: 0.2,
  reach: 0.75,
  /** The wrist stays this far off the wall: the thickness of a palm, m. */
  palm: 0.065,
  /** How fast it goes up and comes down, 1/s. */
  up: 6,
  down: 5,
} as const;
/** Spacing of the looks for the wall, m. */
const LOOK = 0.02;

/** The way the side of `box` that (x, z) stands before faces. */
function facing({ box }: Collider, x: number, z: number, out: Vector3): Vector3 {
  const [dx, dz] = [x - Math.min(Math.max(x, box.min.x), box.max.x), z - Math.min(Math.max(z, box.min.z), box.max.z)];
  return Math.abs(dx) > Math.abs(dz) ? out.set(Math.sign(dx), 0, 0) : out.set(0, 0, Math.sign(dz) || 1);
}

export class WallHand {
  private raised = 0;
  private readonly at = new Vector3();
  private readonly normal = new Vector3();
  private readonly targets: LimbTargets = { handL: this.at, palm: this.normal, ease: 0 };

  constructor(private readonly collision: CollisionWorld) {}

  /** Where the hand is this frame; null when it hangs with the pose. `free`: nothing else needs his hands. */
  update(dt: number, body: PlayerBody, free: boolean): LimbTargets | null {
    const pushing = free && body.mode === 'ground' && !!body.lastWall && body.groundSpeed < HAND.held && this.find(body);
    this.raised = pushing ? Math.min(1, this.raised + HAND.up * dt) : Math.max(0, this.raised - HAND.down * dt);
    if (this.raised <= 0) return null;
    this.targets.ease = this.raised * this.raised * (3 - 2 * this.raised);
    return this.targets;
  }

  /** Looks for the wall in front of his left shoulder; a low one gives the hand nothing to lean on. */
  private find(body: PlayerBody): boolean {
    const { position: p, yaw, lastWall } = body;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const y = p.y + HAND.height;
    for (let d = 0; d <= HAND.reach; d += LOOK) {
      const x = p.x + cos * HAND.left + sin * d;
      const z = p.z - sin * HAND.left + cos * d;
      if (!this.collision.solidAt(x, y, z)) continue;
      facing(lastWall!, p.x, p.z, this.normal);
      this.at.set(x, y, z).addScaledVector(this.normal, HAND.palm + LOOK / 2);
      return true;
    }
    return false;
  }
}
