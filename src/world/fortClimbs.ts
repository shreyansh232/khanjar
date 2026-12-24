// Every climbable face of the fort, as plain data the ledge system (ledges.ts) turns into holds: the curtain
// walls' outer faces and the inner wall, and the sides of the buildings marked `climb`. Each face is keyed
// by the tag its wall colliders carry, so the climber only grabs the face it actually stands at.
import { SIDES, NORMALS, sideSpec, type Block } from './fortBuild';
import { BLOCKS } from './fortBlocks';
import { TOWERS, WALLS } from './fortLayout';
import type { BuildingSpec } from './layout';
import type { Span } from './ledgeRows';

export interface ClimbFace {
  readonly spec: BuildingSpec;
  readonly normal: { readonly x: number; readonly z: number };
  readonly width: number;
  readonly kind: 'street' | 'lane';
  /** The stretch of the face, in u, that a ledge standing `out` off it may have holds in. */
  readonly holds?: (out: number) => Span;
}

function blockFaces(b: Block): ClimbFace[] {
  return SIDES.flatMap((side) => {
    const climb = b[side].climb;
    if (!b[side].wall || !climb) return [];
    const width = side === 'n' || side === 's' ? b.x1 - b.x0 : b.z1 - b.z0;
    return [{ spec: sideSpec(b, side), normal: NORMALS[side], width, kind: climb }];
  });
}

/** A curtain wall's ends run into the round towers: each of its ledges has holds up to where it meets their stone. */
function clearOfTowers(face: ClimbFace): ClimbFace {
  const { spec, normal, width } = face;
  const along = { x: normal.z, z: -normal.x };
  const holds = (out: number): Span => {
    let [from, to] = [-width / 2, width / 2];
    for (const t of TOWERS) {
      const dx = t.x - spec.x - (normal.x * spec.w) / 2;
      const dz = t.z - spec.z - (normal.z * spec.d) / 2;
      // How far past the tower's middle the ledge's edge runs, and so how much of it the tower hides either way.
      const past = out - (dx * normal.x + dz * normal.z);
      if (Math.abs(past) >= t.r) continue;
      const half = Math.sqrt(t.r ** 2 - past ** 2);
      const u = dx * along.x + dz * along.z;
      if (u < 0) from = Math.max(from, u + half);
      else to = Math.min(to, u - half);
    }
    return [from, to];
  };
  return { ...face, holds };
}

export const FORT_CLIMBS: readonly ClimbFace[] = [
  ...WALLS.flatMap((w) => w.climbable.map((normal): ClimbFace => ({ spec: w, normal, width: normal.x !== 0 ? w.d : w.w, kind: 'lane' }))),
  ...BLOCKS.flatMap(blockFaces),
].map(clearOfTowers);
