// The ground of the fort: the paved royal road to the gate, the outer ward's paving and charbagh garden,
// the stairs to the walk, the palace courtyard with its fountain, and the shade trees.
import type { Matrix4 } from 'three';
import { neemTree } from './backdrop';
import { place, type Batcher } from './batch';
import { cs, colour, type Kit } from './fortKit';
import { FORT_BOUNDS, GATE, INNER_WALL, TREES, stairSteps } from './fortLayout';
import { piece } from './props';
import { createRng, range } from './rand';
import { UNIT_BOX, UNIT_GROUND } from './shapes';

const WHITE = '#f4ede2';
const WATER = '#3f5f63';
const LAWN = '#7c8146';
const HEDGE = '#55623a';
const PAVING = '#f2cca4';
const TRUNK = 0.5;
/** The road leaves the bazaar's cross lane here and runs to the gate. */
const ROAD = { from: -28, half: 3 } as const;
const GARDEN = { x: -96.5, length: 13, across: 26 } as const;
const COURT = { x0: -155, x1: -132, half: 11 } as const;

export function addCourt(kit: Kit): void {
  kit.deco(addRoad);
  kit.deco(addGardenAndPaving);
  kit.deco(addPalaceCourt);
  addStair(kit);
  const rng = createRng(1648);
  kit.deco((batch) => {
    for (const [x, z] of TREES) neemTree(batch, x, z, range(rng, 0.85, 1.1), rng);
  });
  for (const [x, z] of TREES) kit.collide([x - TRUNK / 2, 0, z - TRUNK / 2, x + TRUNK / 2, 4, z + TRUNK / 2], 'tree');
  addFountain(kit);
}

function ground(batch: Batcher, key: 'paving' | 'plain' | 'marble' | 'dirt', cx: number, cz: number, w: number, d: number, color: string, y = 0.006): void {
  batch.add(key, UNIT_GROUND, place(cx, y, cz, 0, w, 1, d), { color: colour(color), worldUV: true });
}

/** Sandstone paving from the bazaar to the gate, a forecourt before it, and a walk through the passage. */
function addRoad(batch: Batcher): void {
  const east = FORT_BOUNDS.east;
  ground(batch, 'paving', (ROAD.from + east) / 2, 0, ROAD.from - east, ROAD.half * 2, PAVING);
  ground(batch, 'paving', east + 6, 0, 12, 16, PAVING, 0.007);
  ground(batch, 'paving', GATE.x - 8, 0, 20, GATE.half * 2, PAVING);
}

/** Paved lanes through the ward, the plaza round the hall, the garden's surround and a worn earth stable yard. */
function addGardenAndPaving(batch: Batcher): void {
  const lane = 7.2;
  ground(batch, 'paving', (-78 + INNER_WALL.x1) / 2, 0, -78 - INNER_WALL.x1, lane, PAVING, 0.008);
  ground(batch, 'paving', -113, 0, 20, 17.5, '#eebf94', 0.009);
  ground(batch, 'paving', GARDEN.x, 0, GARDEN.length + 3, GARDEN.across + 3, '#e6b88c', 0.009);
  ground(batch, 'dirt', -93, -16, 22, 6, '#9c7650', 0.011);
  ground(batch, 'dirt', -104.5, -21.5, 7, 9, '#9c7650', 0.011);
  ground(batch, 'paving', -93, 17.5, 16, 9, '#ecc49c', 0.009);
  addGarden(batch);
}

/** Charbagh: four lawns split by water channels in marble kerbs, the long axis running from gate to hall. */
function addGarden(batch: Batcher): void {
  const { x: cx, length, across } = GARDEN;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const qx = cx + sx * (length / 4 + 0.3);
      const qz = sz * (across / 4 + 0.6);
      ground(batch, 'plain', qx, qz, length / 2 - 1.4, across / 2 - 2.4, LAWN, 0.012);
      for (const ez of [-1, 1]) {
        batch.add('foliage', UNIT_BOX, place(qx, 0, qz + ez * (across / 4 - 1.3), 0, length / 2 - 1.4, 0.4, 0.4), { color: colour(HEDGE) });
      }
    }
  }
  channel(batch, place(cx, 0, 0), length + 1, 1.2);
  channel(batch, place(cx, 0, 0, Math.PI / 2), across, 1.2);
  batch.add('marble', UNIT_BOX, place(cx, 0, 0, Math.PI / 4, 3, 0.35, 3), { color: colour(WHITE) });
  batch.add('plain', UNIT_BOX, place(cx, 0.35, 0, Math.PI / 4, 2.4, 0.02, 2.4), { color: colour(WATER) });
}

/** A water channel `length` long along local X, in a low marble kerb (below step height). */
function channel(batch: Batcher, base: Matrix4, length: number, width: number): void {
  piece(batch, 'plain', UNIT_BOX, base, [0, 0.012, 0], [length, 0.05, width], colour(WATER));
  for (const side of [-1, 1]) {
    piece(batch, 'marble', UNIT_BOX, base, [0, 0, side * (width / 2 + 0.15)], [length, 0.18, 0.3], colour(WHITE));
  }
}

/** The palace courtyard: sandstone paving inlaid with marble, corner lawns and cross channels. */
function addPalaceCourt(batch: Batcher): void {
  const { x0, x1, half } = COURT;
  const cx = (x0 + x1) / 2;
  ground(batch, 'marble', (x0 + x1) / 2 - 3, 0, x1 - x0 + 14, 2 * half + 6, '#d6c29c', 0.007);
  ground(batch, 'marble', cx, 0, 9, 9, '#f6efdf', 0.012);
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    ground(batch, 'plain', cx + sx * 7.6, sz * 6.2, 6.4, 6.6, LAWN, 0.012);
    batch.add('foliage', UNIT_BOX, place(cx + sx * 7.6, 0, sz * 6.2 - sz * 3.3, 0, 6.6, 0.4, 0.4), { color: colour(HEDGE) });
  }
  channel(batch, place(cx, 0, 0), x1 - x0 + 6, 1.0);
  channel(batch, place(cx, 0, 0, Math.PI / 2), 2 * half - 2, 1.0);
}

/** The courtyard fountain: a marble cross-shaped basin round a tiered pedestal with a jet. */
function addFountain(kit: Kit): void {
  const cx = (COURT.x0 + COURT.x1) / 2;
  kit.solid(cs(cx, 0, 0, 4.6, 0.5, 2.6), 'marble', WHITE, { tag: 'fort-fountain' });
  kit.solid(cs(cx, 0, 0, 2.6, 0.5, 4.6), 'marble', WHITE, { tag: 'fort-fountain' });
  kit.skin(cs(cx, 0.5, 0, 4.2, 0.02, 2.2), 'plain', WATER);
  kit.skin(cs(cx, 0.5, 0, 2.2, 0.02, 4.2), 'plain', WATER);
  kit.solid(cs(cx, 0.5, 0, 0.9, 1.0, 0.9), 'marble', WHITE, { tag: 'fort-fountain' });
  kit.skin(cs(cx, 1.5, 0, 1.5, 0.14, 1.5), 'marble', WHITE);
  kit.skin(cs(cx, 1.64, 0, 0.4, 0.5, 0.4), 'marble', WHITE);
  kit.skin(cs(cx, 2.1, 0, 0.09, 0.9, 0.09), 'plain', '#bcd6da');
}

/** The north stair: stone flights and landings, a balustrade along the open edge, lamps and a banner on each landing. */
function addStair(kit: Kit): void {
  const steps = stairSteps();
  steps.forEach(([x0, , z0, x1, y1, z1], i) => {
    kit.solid([x0, 0, z0, x1, y1, z1], 'sandstone', i % 2 ? '#d2aa82' : '#c9a07a', { tag: 'fort-stair', grime: 0.5 });
    kit.skin([x0, y1, z0, x1, y1 + 0.05, z0 + 0.2], 'sandstone', '#e6c9a0');
    kit.skin([x0 - 0.02, y1, z0 - 0.04, x1 + 0.02, y1 + 0.9, z0 + 0.16], 'jali', '#e0bd92');
    if (x1 - x0 > 1) {
      kit.skin(cs((x0 + x1) / 2, y1, z0 - 0.02, 0.4, 1.3, 0.4), 'sandstone', '#e0bd92');
      kit.skin(cs((x0 + x1) / 2, y1 + 1.3, z0 - 0.02, 0.3, 0.3, 0.3), 'glow', '#ffffff');
      kit.skin([x0 + 0.1, y1 + 2.2, z1 - 0.06, x0 + 1.5, y1 + 4.6, z1], 'cloth', i % 4 ? '#a3302a' : '#2c4a7a');
    }
  });
  const [x0, , z0, , y1] = steps[0];
  kit.skin([x0 - 0.1, 0, z0 - 0.15, x0 + 0.1, y1 + 0.9, z0 + 0.1], 'sandstone', '#e0bd92');
}
