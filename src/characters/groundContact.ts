// An NPC's feet on the ground: planted on what is under them and heard on it, but only near enough to the camera to
// be seen and heard (the player's figure does the same for him: player/figure.ts).
import type { CollisionWorld } from '../core/collision';
import { events } from '../core/events';
import type { Character } from '../core/types';
import { surfaceAt } from '../player/footing';

/** Closer to the camera than this, feet are planted and heard, m. */
const NEAR = 16;

export class GroundContact {
  private near = false;
  private readonly ground: (x: number, z: number, y: number) => number;
  private readonly solid: (x: number, y: number, z: number) => boolean;

  constructor(private readonly character: Character, collision: CollisionWorld) {
    this.ground = (x, z, y) => collision.groundAt(x, z, y);
    this.solid = (x, y, z) => collision.solidAt(x, y, z);
    character.onFootfall((_, speed) => {
      if (!this.near) return;
      const { position } = character.root;
      const at = { x: position.x, y: position.y, z: position.z };
      events.emit('footstep', { at, surface: surfaceAt(collision, position), speed, by: 'npc' });
    });
  }

  /** `distance`: how far the camera is. */
  update(distance: number): void {
    const near = distance < NEAR;
    if (near === this.near) return;
    this.near = near;
    this.character.standOn(near ? this.ground : null, this.solid);
  }
}
