import { Box3, Triangle, Vector3, type BufferAttribute, type Material } from 'three';
import { describe, expect, it } from 'vitest';
import { addFort } from './fort';
import { BLOCKS } from './fortBlocks';
import { DOOR, NORMALS, SIDES, thickOf } from './fortBuild';
import { drawn, Noted } from './noted';

/** The middle of each ground or upper opening, from just inside the room to just past the outer face. */
const doorways = BLOCKS.flatMap((b) => SIDES.filter((side) => b[side].wall).flatMap((side) => (b[side].doors ?? []).map((door) => {
  const n = NORMALS[side];
  const face = n.z > 0 ? b.z1 : n.z < 0 ? b.z0 : n.x > 0 ? b.x1 : b.x0;
  const across = [face - (n.x + n.z) * (thickOf(b) + 0.06), face + (n.x + n.z) * 0.06].sort((p, q) => p - q);
  const half = (door.w ?? DOOR.w) / 2 - 0.2;
  const sill = (door.y0 ?? 0) + 0.3;
  const min = n.z !== 0 ? new Vector3(door.at - half, sill, across[0]) : new Vector3(across[0], sill, door.at - half);
  const max = n.z !== 0 ? new Vector3(door.at + half, sill + 1.5, across[1]) : new Vector3(across[1], sill + 1.5, door.at + half);
  return [`${b.id} ${side} at ${door.at}`, new Box3(min, max)] as const;
})));

const CORNERS = [new Vector3(), new Vector3(), new Vector3()] as const;
const TRIANGLE = new Triangle(...CORNERS);

/** The paint and the middle of every triangle drawn in `opening`. */
function across(fort: Noted, opening: Box3): string[] {
  return drawn(fort.near(opening)).flatMap(({ geometry, material }) => {
    const position = geometry.getAttribute('position') as BufferAttribute;
    const index = geometry.index!;
    const found: string[] = [];
    for (let i = 0; i < index.count; i += 3) {
      CORNERS.forEach((corner, k) => corner.fromBufferAttribute(position, index.getX(i + k)));
      if (opening.intersectsTriangle(TRIANGLE)) found.push(`${(material as Material).name} at ${TRIANGLE.getMidpoint(new Vector3()).toArray().map((n) => n.toFixed(2))}`);
    }
    return found;
  });
}

describe('the doorways of the fort', () => {
  const fort = new Noted();
  addFort(fort);

  // What is only drawn has no collider: hung across a doorway, it is a wall or a rail you can walk through.
  it.each(doorways)('has nothing drawn across it: %s', (_, opening) => {
    expect([...new Set(across(fort, opening))].slice(0, 6)).toEqual([]);
  });
});
