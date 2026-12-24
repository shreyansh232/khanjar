// The ground of the fort: the paved royal road to the gate, the outer ward's paving and charbagh garden,
// the stairs to the walk, the palace courtyard with its fountain, and the shade trees.
import type { Matrix4 } from 'three';
import { place, type Batcher } from './batch';
import { slabRects, type Rect } from './fortBuild';
import { cs, colour, type Kit } from './fortKit';
import { FORT_BOUNDS, GATE, INNER_WALL, TREES } from './fortLayout';
import { hedge, lawn } from './fortGarden';
import { addNorthStair } from './fortStair';
import { piece } from './props';
import { createRng, range } from './rand';
import { UNIT_BOX, UNIT_GROUND } from './shapes';

const WHITE = '#f4ede2';
const WATER = '#3f5f63';
const JET = '#a9bfc4';
const LAWN = '#7c8146';
const PAVING = '#f2cca4';
const TRUNK = 0.5;
/** What gives the shade, and how tall it stands (m). */
const SHADE = [['neem', 9], ['neem2', 9.5], ['mango', 7.5], ['neem2', 8.5], ['pipal', 12]] as const;
/** The road leaves the bazaar's cross lane here and runs to the gate. */
const ROAD = { from: -28, half: 3 } as const;
const GARDEN = { x: -96.5, length: 13, across: 26 } as const;
const COURT = { x0: -155, x1: -132, half: 11 } as const;

export function addCourt(kit: Kit): void {
  kit.deco(addRoad);
  kit.deco(addGardenAndPaving);
  kit.deco(addPalaceCourt);
  addNorthStair(kit);
  const rng = createRng(1648);
  kit.deco((batch) => {
    for (const [i, [x, z]] of TREES.entries()) {
      const [species, height] = SHADE[i % SHADE.length];
      batch.plant({ species, x, z, h: height * range(rng, 0.9, 1.1) });
    }
  });
  for (const [x, z] of TREES) kit.collide([x - TRUNK / 2, 0, z - TRUNK / 2, x + TRUNK / 2, 4, z + TRUNK / 2], 'tree');
  addFountain(kit);
}

function ground(batch: Batcher, key: 'paving' | 'plain' | 'marble' | 'dirt', cx: number, cz: number, w: number, d: number, color: string, y = 0.006): void {
  batch.add(key, UNIT_GROUND, place(cx, y, cz, 0, w, 1, d), { color: colour(color), worldUV: true });
}

const around = (cx: number, cz: number, w: number, d: number): Rect => ({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });

/** Sheets of paving in one plane, each cut away under those that follow it: laid over one another they flicker. */
function pave(batch: Batcher, sheets: readonly (readonly [Rect, string])[]): void {
  sheets.forEach(([sheet, color], i) => {
    for (const { x0, x1, z0, z1 } of slabRects(sheet, sheets.slice(i + 1).map(([over]) => over))) {
      ground(batch, 'paving', (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, color, 0.009);
    }
  });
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
  pave(batch, [
    [around((-78 + INNER_WALL.x1) / 2, 0, -78 - INNER_WALL.x1, lane), PAVING],
    [around(-113, 0, 20, 17.5), '#eebf94'],
    [around(GARDEN.x, 0, GARDEN.length + 3, GARDEN.across + 3), '#e6b88c'],
    [around(-93, 17.5, 16, 9), '#ecc49c'],
  ]);
  ground(batch, 'dirt', -93, -16, 22, 6, '#9c7650', 0.014);
  ground(batch, 'dirt', -104.5, -21.5, 7, 9, '#9c7650', 0.014);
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
      for (const ez of [-1, 1]) hedge(batch, qx, qz + ez * (across / 4 - 1.3), length / 2 - 1.4, true, 0.4);
      lawn(batch, qx, qz, length / 2 - 1.6, across / 2 - 2.6);
    }
  }
  channel(batch, place(cx, 0, 0), length + 1, 1.2);
  channel(batch, place(cx, 0, 0, Math.PI / 2), across, 1.2);
  batch.add('marble', UNIT_BOX, place(cx, 0, 0, Math.PI / 4, 3, 0.35, 3), { color: colour(WHITE) });
  batch.add('water', UNIT_BOX, place(cx, 0.35, 0, Math.PI / 4, 2.4, 0.02, 2.4), { color: colour(WATER) });
}

/** A water channel `length` long along local X, in a low marble kerb (below step height). */
function channel(batch: Batcher, base: Matrix4, length: number, width: number): void {
  piece(batch, 'water', UNIT_BOX, base, [0, 0.012, 0], [length, 0.05, width], colour(WATER));
  for (const side of [-1, 1]) {
    // Just under the fountain's first step, which it runs beneath.
    piece(batch, 'marble', UNIT_BOX, base, [0, 0, side * (width / 2 + 0.15)], [length, 0.175, 0.3], colour(WHITE));
  }
}

/** The palace courtyard: sandstone paving inlaid with marble, corner lawns and cross channels. */
function addPalaceCourt(batch: Batcher): void {
  const { x0, x1, half } = COURT;
  const cx = (x0 + x1) / 2;
  ground(batch, 'marble', (x0 + x1) / 2 - 3, 0, x1 - x0 + 14, 2 * half + 6, '#d6c29c', 0.007);
  ground(batch, 'marble', cx, 0, 9, 9, '#f6efdf', 0.012);
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    bedKerb(batch, cx + sx * 7.6, sz * 6.2, 6.4, 6.6);
  }
  channel(batch, place(cx, 0, 0), x1 - x0 + 6, 1.0);
  channel(batch, place(cx, 0, 0, Math.PI / 2), 2 * half - 2, 1.0);
}

/** A parterre bed: a low marble kerb round dark earth (the planting is added in fortGarden.ts). */
function bedKerb(batch: Batcher, x: number, z: number, w: number, d: number): void {
  ground(batch, 'plain', x, z, w, d, '#4f6a34', 0.02);
  ground(batch, 'dirt', x, z, w - 1.6, d - 1.6, '#7a5a3a', 0.025);
  for (const [dx, dz, sx, sz] of [[0, -1, w + 0.5, 0.25], [0, 1, w + 0.5, 0.25], [-1, 0, 0.25, d], [1, 0, 0.25, d]] as const) {
    batch.add('marble', UNIT_BOX, place(x + dx * (w / 2 + 0.12), 0, z + dz * (d / 2 + 0.12), 0, sx, 0.22, sz), { color: colour(WHITE) });
  }
}

/** The courtyard fountain: two round steps, a marble basin with a rim and water, a tiered pedestal and a jet. */
function addFountain(kit: Kit): void {
  const cx = (COURT.x0 + COURT.x1) / 2;
  const ring = (d: number, y: number, h: number, mat: 'marble' | 'water' | 'plain' | 'brass', color: string, solid = true): void => {
    kit.add(cs(cx, y, 0, d, h, d), mat, color, { hit: solid ? 'prop' : 'none', tag: 'fort-fountain', round: true });
  };
  ring(6.2, 0, 0.18, 'marble', '#efe6d4');
  ring(5.2, 0.18, 0.18, 'marble', '#f4ede2');
  ring(4.2, 0.36, 0.5, 'marble', WHITE);
  ring(4.4, 0.86, 0.1, 'marble', '#e8dcc0', false);
  ring(3.7, 0.84, 0.04, 'water', WATER, false);
  ring(0.9, 0.84, 1.1, 'marble', WHITE);
  ring(1.9, 1.9, 0.18, 'marble', WHITE, false);
  ring(1.6, 2.08, 0.1, 'water', WATER, false);
  ring(0.4, 2.0, 0.9, 'marble', WHITE, false);
  ring(0.09, 2.9, 1.5, 'water', JET, false);
  ring(0.26, 4.4, 0.12, 'brass', '#ffffff', false);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    kit.skin(cs(cx + Math.cos(a) * 1.15, 1.7, Math.sin(a) * 1.15, 0.06, 0.5, 0.06), 'water', JET, { round: true });
    kit.skin(cs(cx + Math.cos(a) * 0.55, 2.7, Math.sin(a) * 0.55, 0.05, 0.7, 0.05), 'water', JET, { round: true });
  }
}
