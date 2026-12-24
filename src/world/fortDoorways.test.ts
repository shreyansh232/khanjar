import { describe, expect, it } from 'vitest';
import { BLOCKS } from './fortBlocks';
import { DOOR, NORMALS, SIDES, thickOf } from './fortBuild';
import { OPENABLE_DOORS } from './fortKit';
import { fortKit } from './fortModel';

describe('the doorways of the fort', () => {
  // A skin has no collider: one hung across a doorway is a wall to the eye that you can walk through.
  const doorways = BLOCKS.flatMap((b) => SIDES.filter((side) => b[side].wall).flatMap((side) => (b[side].doors ?? []).map((door) => {
    const n = NORMALS[side];
    const face = n.z > 0 ? b.z1 : n.z < 0 ? b.z0 : n.x > 0 ? b.x1 : b.x0;
    // The middle of the opening, from just inside the room to just past the outer face.
    const across = [face - (n.x + n.z) * (thickOf(b) + 0.06), face + (n.x + n.z) * 0.02].sort((p, q) => p - q);
    const half = (door.w ?? DOOR.w) / 2 - 0.2;
    const sill = (door.y0 ?? 0) + 0.3;
    const lo = n.z !== 0 ? [door.at - half, sill, across[0]] : [across[0], sill, door.at - half];
    const hi = n.z !== 0 ? [door.at + half, sill + 1.5, across[1]] : [across[1], sill + 1.5, door.at + half];
    return [`${b.id} ${side} at ${door.at}`, lo, hi] as const;
  })));

  it.each(doorways)('has nothing hung across it: %s', (_, lo, hi) => {
    const across = fortKit().pieces.filter((p) => p.mat && !OPENABLE_DOORS.has(p.tag) && [0, 1, 2].every((i) => p.box[i] < hi[i] && p.box[i + 3] > lo[i]));
    expect(across.map((p) => `${p.mat} ${p.box.map((v) => +v.toFixed(2))}`)).toEqual([]);
  });
});
