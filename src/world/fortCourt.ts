// Inside and before the fort: the paved royal road from the bazaar, the stairs up to the walk, a charbagh
// garden with water channels, the arcaded hall, and shade trees. Shapes match fortColliders.ts.
import { Color, type Matrix4 } from 'three';
import { neemTree } from './backdrop';
import { place, type Batcher } from './batch';
import { FORT_BOUNDS, GATE, HALL, TREES, hallColumns, stairSteps } from './fortLayout';
import { piece } from './props';
import { createRng, range } from './rand';
import { chhatri } from './roofs';
import { UNIT_BOX, UNIT_GROUND, archHeight, pishtaq } from './shapes';

const RED = new Color('#a9553a');
const BUFF = new Color('#d9b48a');
const WHITE = new Color('#f4ede2');
const WATER = new Color('#3f5f63');
const LAWN = new Color('#7c8146');
const HEDGE = new Color('#55623a');
const PAVING = new Color('#c99474');
/** The road leaves the bazaar's cross lane here and runs to the gate. */
const ROAD = { from: -28, half: 3 } as const;
/** Top of the arcade's arches, under the frieze. */
const ARCH_TOP = 4.85;

export function addFortCourt(batch: Batcher): void {
  addRoad(batch);
  addStairs(batch);
  addGarden(batch);
  addHall(batch);
  const rng = createRng(1648);
  for (const [x, z] of TREES) neemTree(batch, x, z, range(rng, 0.85, 1.1), rng);
}

/** Sandstone paving from the bazaar to the gate, a forecourt before it, and a walk through the passage. */
function addRoad(batch: Batcher): void {
  const east = FORT_BOUNDS.east;
  const length = ROAD.from - east;
  batch.add('paving', UNIT_GROUND, place((ROAD.from + east) / 2, 0.006, 0, 0, length, 1, ROAD.half * 2), {
    color: PAVING, worldUV: true,
  });
  batch.add('paving', UNIT_GROUND, place(east + 6, 0.007, 0, 0, 12, 1, 16), { color: PAVING, worldUV: true });
  batch.add('paving', UNIT_GROUND, place(GATE.x - 8, 0.006, 0, 0, 20, 1, GATE.half * 2), { color: PAVING, worldUV: true });
}

function addStairs(batch: Batcher): void {
  for (const [x0, , z0, x1, y1, z1] of stairSteps()) {
    batch.add('sandstone', UNIT_BOX, place((x0 + x1) / 2, 0, (z0 + z1) / 2, 0, x1 - x0, y1, z1 - z0), {
      color: BUFF.clone().multiplyScalar(0.9), worldUV: true, grime: 0.5,
    });
  }
}

/** Charbagh: four lawns split by water channels in marble kerbs, the long axis running from gate to hall. */
function addGarden(batch: Batcher): void {
  const cx = (GATE.x + HALL.x + HALL.w / 2 + 2) / 2;
  const length = GATE.x - (HALL.x + HALL.w / 2 + 2) - 2;
  const across = 34;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const qx = cx + sx * (length / 4 + 0.6);
      const qz = sz * (across / 4 + 0.6);
      batch.add('plain', UNIT_GROUND, place(qx, 0.01, qz, 0, length / 2 - 2.4, 1, across / 2 - 2.4), { color: LAWN });
      for (const ez of [-1, 1]) {
        batch.add('foliage', UNIT_BOX, place(qx, 0, qz + ez * (across / 4 - 1.3), 0, length / 2 - 2.4, 0.4, 0.4), { color: HEDGE });
      }
    }
  }
  channel(batch, place(cx, 0, 0), length, 1.2);
  channel(batch, place(cx, 0, 0, Math.PI / 2), across, 1.2);
  batch.add('marble', UNIT_BOX, place(cx, 0, 0, Math.PI / 4, 3, 0.35, 3), { color: WHITE });
  batch.add('plain', UNIT_BOX, place(cx, 0.35, 0, Math.PI / 4, 2.4, 0.02, 2.4), { color: WATER });
}

/** A water channel `length` long along local X, in a low marble kerb (below step height). */
function channel(batch: Batcher, base: Matrix4, length: number, width: number): void {
  piece(batch, 'plain', UNIT_BOX, base, [0, 0, 0], [length, 0.05, width], WATER);
  for (const side of [-1, 1]) {
    piece(batch, 'marble', UNIT_BOX, base, [0, 0, side * (width / 2 + 0.15)], [length, 0.18, 0.3], WHITE);
  }
}

/** The hall: red sandstone plinth, white columns carrying cusped arches, a frieze, roof, eave and corner chhatris. */
function addHall(batch: Batcher): void {
  const { x, z, w, d, plinth, columnTop, roof, column } = HALL;
  const step = plinth / 2;
  batch.add('sandstone', UNIT_BOX, place(x, 0, z, 0, w + 4, step, d + 4), { color: RED, worldUV: true });
  batch.add('sandstone', UNIT_BOX, place(x, 0, z, 0, w + 2.4, plinth, d + 2.4), { color: RED, worldUV: true });
  batch.add('marble', UNIT_GROUND, place(x, plinth + 0.005, z, 0, w + 2.3, 1, d + 2.3), { color: WHITE });
  for (const [cx, cz] of hallColumns()) {
    batch.add('marble', UNIT_BOX, place(cx, plinth, cz, 0, column, columnTop - plinth, column), { color: WHITE });
    batch.add('marble', UNIT_BOX, place(cx, plinth, cz, 0, column + 0.2, 0.3, column + 0.2), { color: WHITE });
    batch.add('marble', UNIT_BOX, place(cx, ARCH_TOP - 0.4, cz, 0, column + 0.16, 0.25, column + 0.16), { color: WHITE });
  }
  addArcade(batch);
  batch.add('marble', UNIT_BOX, place(x, ARCH_TOP, z, 0, w + column, columnTop - ARCH_TOP, d + column), { color: WHITE });
  batch.add('sandstone', UNIT_BOX, place(x, columnTop, z, 0, w + 1.2, roof, d + 1.2), { color: BUFF, worldUV: true });
  batch.add('sandstone', UNIT_BOX, place(x, columnTop - 0.08, z, 0, w + 2.2, 0.08, d + 2.2), { color: BUFF, worldUV: true });
  batch.add('marble', UNIT_BOX, place(x - w / 2 + 1.6, plinth, z, 0, 1.6, 1.1, 3.4), { color: WHITE }); // throne dais
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      chhatri(batch, place(x + sx * (w / 2 - 0.4), columnTop + roof, z + sz * (d / 2 - 0.4), 0, 1.3, 1.3, 1.3), true);
    }
  }
}

/** An arch between each pair of neighbouring columns on all four sides, springing so every crown meets the frieze. */
function addArcade(batch: Batcher): void {
  const { x, z, w, d, plinth, column } = HALL;
  const sides: Array<[from: [number, number], to: [number, number], bays: number]> = [
    [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], 6],
    [[x - w / 2, z + d / 2], [x + w / 2, z + d / 2], 6],
    [[x - w / 2, z - d / 2], [x - w / 2, z + d / 2], 4],
    [[x + w / 2, z - d / 2], [x + w / 2, z + d / 2], 4],
  ];
  for (const [[ax, az], [bx, bz], bays] of sides) {
    const bay = Math.hypot(bx - ax, bz - az) / bays;
    const opening = bay - column;
    const spring = ARCH_TOP - 0.05 - plinth - archHeight(opening, 0);
    const arch = pishtaq(opening, spring, 0.03, 0.2);
    const ry = Math.abs(bx - ax) > 0 ? 0 : Math.PI / 2;
    for (let i = 0; i < bays; i++) {
      const t = (i + 0.5) / bays;
      batch.add('marble', arch, place(ax + (bx - ax) * t, plinth, az + (bz - az) * t, ry).multiply(place(0, 0, -0.1)), { color: WHITE });
    }
  }
}
