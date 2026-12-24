// The town is closed: at street height, over the garden walls and above the roofs, nothing that starts in the bazaar
// gets past its edge. Judged by flooding the room a body has at each height.
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../../core/collision';
import { addLayoutColliders } from '../colliders';
import { CITY } from './sites';

const CELL = 0.2;
const BODY = { radius: 0.3, height: 1.7 };
const [WEST_END, SOUTH, EAST_END, NORTH] = CITY;
/** The ground flooded: a margin past the furthest any unseen wall stands. */
const [X0, Z0, X1, Z1] = [WEST_END - 40, SOUTH - 14, EAST_END + 12, NORTH + 14];
const COLUMNS = Math.ceil((X1 - X0) / CELL);
const ROWS = Math.ceil((Z1 - Z0) / CELL);

/** Cells a body standing with its feet at `y` cannot be in. */
function taken(world: CollisionWorld, y: number): Uint8Array {
  const solid = new Uint8Array(COLUMNS * ROWS);
  const span = (min: number, max: number, from: number, count: number): [number, number] =>
    [Math.max(0, Math.ceil((min - BODY.radius - from) / CELL - 0.5)), Math.min(count - 1, Math.floor((max + BODY.radius - from) / CELL - 0.5))];
  for (const { box } of world.colliders) {
    if (box.max.y <= y + 0.02 || box.min.y >= y + BODY.height) continue;
    const [i0, i1] = span(box.min.x, box.max.x, X0, COLUMNS);
    const [k0, k1] = span(box.min.z, box.max.z, Z0, ROWS);
    for (let k = k0; k <= k1 && i0 <= i1; k++) solid.fill(1, k * COLUMNS + i0, k * COLUMNS + i1 + 1);
  }
  return solid;
}

/** The first place past the town that the flood from the bazaar gets to, if it gets anywhere. */
function wayOut(solid: Uint8Array): string | null {
  const start = Math.floor((0 - Z0) / CELL) * COLUMNS + Math.floor((0 - X0) / CELL);
  const seen = new Uint8Array(COLUMNS * ROWS);
  const queue = [start];
  seen[start] = 1;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const column = cell % COLUMNS;
    const x = X0 + (column + 0.5) * CELL;
    const z = Z0 + (Math.floor(cell / COLUMNS) + 0.5) * CELL;
    if (x < WEST_END - 34 || x > EAST_END + 6 || z < SOUTH - 8 || z > NORTH + 8) return `${x.toFixed(1)}, ${z.toFixed(1)}`;
    for (const next of [column > 0 ? cell - 1 : -1, column < COLUMNS - 1 ? cell + 1 : -1, cell - COLUMNS, cell + COLUMNS]) {
      if (next < 0 || next >= seen.length || seen[next] || solid[next]) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return null;
}

describe('the edge of town', () => {
  const world = new CollisionWorld();
  addLayoutColliders(world);

  // The street, just over the lowest garden walls, over the highest of them, and over the houses on the line.
  it.each([0, 4, 5.5, 10.5, 13])('is closed %s m up', (y) => {
    expect(wayOut(taken(world, y))).toBeNull();
  }, 60_000);
});
