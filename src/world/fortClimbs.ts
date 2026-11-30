// Every climbable face of the fort, as plain data the ledge system (ledges.ts) turns into holds: the curtain
// walls' outer faces and the inner wall, and the sides of the buildings marked `climb`. Each face is keyed
// by the tag its wall colliders carry, so the climber only grabs the face it actually stands at.
import { SIDES, NORMALS, blockSpec, sideTag, type Block } from './fortBuild';
import { BLOCKS } from './fortBlocks';
import { WALLS } from './fortLayout';
import type { BuildingSpec } from './layout';

export interface ClimbFace {
  readonly spec: BuildingSpec;
  readonly normal: { readonly x: number; readonly z: number };
  readonly width: number;
  readonly kind: 'street' | 'lane';
}

function blockFaces(b: Block): ClimbFace[] {
  return SIDES.flatMap((side) => {
    const climb = b[side].climb;
    if (!b[side].wall || !climb) return [];
    const width = side === 'n' || side === 's' ? b.x1 - b.x0 : b.z1 - b.z0;
    return [{ spec: blockSpec(b, sideTag(b, side)), normal: NORMALS[side], width, kind: climb }];
  });
}

export const FORT_CLIMBS: readonly ClimbFace[] = [
  ...WALLS.flatMap((w) => w.climbable.map((normal): ClimbFace => ({ spec: w, normal, width: normal.x !== 0 ? w.d : w.w, kind: 'lane' }))),
  ...BLOCKS.flatMap(blockFaces),
];
