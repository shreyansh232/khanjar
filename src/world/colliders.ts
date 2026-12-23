// Turns the layout into collision boxes. Visual meshes live in build.ts; this
// file is the authority on what the player can stand on and bump into.
import { Box3, Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import { addAgraColliders } from './agra/registry';
import { addFortColliders } from './fortColliders';
import { BUILDINGS, PLANKS } from './layout';

const PLANK_WIDTH = 1.2;
const PLANK_THICKNESS = 0.15;

export function addLayoutColliders(world: CollisionWorld): void {
  for (const b of BUILDINGS) {
    world.add(
      new Box3(new Vector3(b.x - b.w / 2, 0, b.z - b.d / 2), new Vector3(b.x + b.w / 2, b.h, b.z + b.d / 2)),
      true,
      b.id,
    );
  }
  for (const p of PLANKS) {
    const [x0, z0] = p.from;
    const [x1, z1] = p.to;
    const half = PLANK_WIDTH / 2;
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    world.add(
      new Box3(
        new Vector3(Math.min(x0, x1) - (alongX ? 0 : half), p.y - PLANK_THICKNESS, Math.min(z0, z1) - (alongX ? half : 0)),
        new Vector3(Math.max(x0, x1) + (alongX ? 0 : half), p.y, Math.max(z0, z1) + (alongX ? half : 0)),
      ),
      false,
      'plank',
    );
  }
  addFortColliders(world);
  addAgraColliders(world);
}
