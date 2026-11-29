// The city beyond the playable block, fading into haze: flat-roofed houses,
// a city gate closing the bazaar street, the red sandstone fort wall with round
// bastions to the east, a domed mosque to the north-west, and neem trees.
import { Color, CylinderGeometry, IcosahedronGeometry } from 'three';
import { place, type Batcher } from './batch';
import { chhatri } from './roofs';
import { piece } from './props';
import { createRng, pick, range, type Rng } from './rand';
import { UNIT_BOX, UNIT_CYLINDER, domeGeometry, pishtaq } from './shapes';

const PLAY_AREA = { x: 31, z: 43 };
const RED = new Color('#b05a3c');
const BUFF = new Color('#dcb890');
const HOUSE_TONES = ['#e9dcc4', '#e3c38c', '#d9a98e', '#c9a27c', '#e0cfae'].map((c) => new Color(c));
const LEAF_TONES = ['#5a6638', '#66703f', '#4c5a32', '#707a48'].map((c) => new Color(c));
const DOME = domeGeometry(18);
const OCTAGON = new CylinderGeometry(0.5, 0.5, 1, 8).translate(0, 0.5, 0);
const BASTION = new CylinderGeometry(0.5, 0.56, 1, 16).translate(0, 0.5, 0);
const CANOPY = new IcosahedronGeometry(0.5, 1);
const GATE_ARCH = pishtaq(5, 5.5, 1.2, 0.6);

export function addBackdrop(batch: Batcher): void {
  const rng = createRng(1638);
  addHouses(batch, rng);
  addCityGate(batch, 0, 54);
  addFortWall(batch, -125);
  addMosque(batch, 45, 140);
  addTrees(batch, rng);
}

function addHouses(batch: Batcher, rng: Rng): void {
  for (let i = 0; i < 260; i++) {
    const x = range(rng, -110, 110);
    const z = range(rng, -130, 130);
    const nearStreet = Math.abs(x) < 6 && z > 0 && z < 60;
    if ((Math.abs(x) < PLAY_AREA.x + 3 && Math.abs(z) < PLAY_AREA.z + 3) || nearStreet) continue;
    const w = range(rng, 6, 13);
    const d = range(rng, 6, 13);
    const h = range(rng, 4, 11);
    const tone = pick(rng, HOUSE_TONES).clone().multiplyScalar(range(rng, 0.9, 1.05));
    batch.add('plaster', UNIT_BOX, place(x, 0, z, 0, w, h, d), { color: tone, worldUV: true, grime: 0.6 });
    batch.add('sandstone', UNIT_BOX, place(x, h, z, 0, w + 0.2, 0.4, d + 0.2), { color: BUFF, worldUV: true });
    addWindows(batch, x, z, w, d, h, rng);
    if (rng() < 0.12) chhatri(batch, place(x + w / 4, h + 0.4, z - d / 4), rng() < 0.5);
  }
}

/** Dark window openings on all four sides of a distant house, one row per storey. */
function addWindows(batch: Batcher, x: number, z: number, w: number, d: number, h: number, rng: Rng): void {
  const dark = new Color(1, 1, 1);
  for (let y = 1.4; y < h - 1; y += 3) {
    for (const side of [-1, 1]) {
      for (let t = -w / 2 + 1.5; t < w / 2 - 1; t += range(rng, 2.5, 4.5)) {
        batch.add('dark', UNIT_BOX, place(x + t, y, z + side * (d / 2), 0, 0.5, 0.8, 0.06), { color: dark });
      }
      for (let t = -d / 2 + 1.5; t < d / 2 - 1; t += range(rng, 2.5, 4.5)) {
        batch.add('dark', UNIT_BOX, place(x + side * (w / 2), y, z + t, 0, 0.06, 0.8, 0.5), { color: dark });
      }
    }
  }
}

/** A tall gateway closing the north end of the bazaar street. */
function addCityGate(batch: Batcher, x: number, z: number): void {
  const base = place(x, 0, z, Math.PI);
  piece(batch, 'sandstone', UNIT_BOX, base, [0, 0, 0], [12, 13, 5], RED, 0, true);
  piece(batch, 'sandstone', GATE_ARCH, base, [0, 0, 2.5], [1, 1, 1], BUFF, 0, true);
  piece(batch, 'dark', UNIT_BOX, base, [0, 0, 2.5], [5, 8.2, 0.02], new Color(1, 1, 1));
  for (const side of [-1, 1]) {
    piece(batch, 'sandstone', OCTAGON, base, [side * 7.2, 0, 0.5], [4, 16, 4], RED, 0, true);
    piece(batch, 'sandstone', UNIT_BOX, base, [side * 7.2, 16, 0.5], [4.6, 0.3, 4.6], BUFF, 0, true);
    chhatri(batch, base.clone().multiply(place(side * 7.2, 16.3, 0.5, 0, 1.4, 1.4, 1.4)), true);
  }
  for (let i = 0; i < 14; i++) {
    piece(batch, 'sandstone', UNIT_BOX, base, [-5.6 + i * 0.86, 13, 2.2], [0.45, 0.6, 0.45], BUFF, 0, true);
  }
}

/** Fort wall running north-south with round bastions and crenellations. */
function addFortWall(batch: Batcher, x: number): void {
  const length = 320;
  batch.add('sandstone', UNIT_BOX, place(x, 0, 0, 0, 6, 20, length), { color: RED, worldUV: true, grime: 0.8 });
  for (let z = -length / 2; z <= length / 2; z += 4) {
    batch.add('sandstone', UNIT_BOX, place(x + 2.7, 20, z, 0, 0.8, 1.6, 2.2), { color: RED, worldUV: true });
  }
  for (let z = -150; z <= 150; z += 38) {
    batch.add('sandstone', BASTION, place(x + 3, 0, z, 0, 14, 23, 14), { color: RED, worldUV: true, grime: 0.8 });
    batch.add('sandstone', UNIT_BOX, place(x + 3, 23, z, 0, 10, 0.5, 10), { color: BUFF, worldUV: true });
  }
  chhatri(batch, place(x, 20, -30, 0, 3.4, 3.4, 3.4), true);
  chhatri(batch, place(x, 20, 46, 0, 3.4, 3.4, 3.4), true);
}

/** Congregational mosque: prayer hall with three bulbous domes and two minarets. */
function addMosque(batch: Batcher, x: number, z: number): void {
  const base = place(x, 0, z, 0.3);
  piece(batch, 'sandstone', UNIT_BOX, base, [0, 0, 0], [60, 4, 34], RED, 0, true);
  piece(batch, 'sandstone', UNIT_BOX, base, [0, 4, 6], [44, 14, 14], RED, 0, true);
  piece(batch, 'sandstone', UNIT_BOX, base, [0, 4, -1.5], [14, 22, 1.5], RED, 0, true);
  piece(batch, 'sandstone', pishtaq(8, 8, 2, 0.5), base, [0, 4, -2.2], [1, 1, 1], BUFF, 0, true);
  const domes: Array<[number, number]> = [[-14, 6], [0, 9], [14, 6]];
  for (const [dx, r] of domes) {
    piece(batch, 'sandstone', OCTAGON, base, [dx, 18, 6], [r * 2, 3, r * 2], RED, 0, true);
    piece(batch, 'marble', DOME, base, [dx, 21, 6], [r, r, r], new Color('#f4ece0'));
    piece(batch, 'brass', UNIT_CYLINDER, base, [dx, 21 + r * 1.34, 6], [0.4, r * 0.5, 0.4], new Color(1, 1, 1));
  }
  for (const side of [-1, 1]) {
    piece(batch, 'sandstone', UNIT_CYLINDER, base, [side * 27, 4, -15], [3, 32, 3], BUFF, 0, true);
    chhatri(batch, base.clone().multiply(place(side * 27, 36, -15, 0, 1.6, 1.6, 1.6)), true);
  }
}

function addTrees(batch: Batcher, rng: Rng): void {
  for (let i = 0; i < 70; i++) {
    const x = range(rng, -115, 115);
    const z = range(rng, -140, 140);
    if (Math.abs(x) < PLAY_AREA.x + 2 && Math.abs(z) < PLAY_AREA.z + 2) continue;
    if (Math.abs(x) < 12 && z > 0 && z < 62) continue; // keep the view of the city gate clear
    const s = range(rng, 0.7, 1.2);
    batch.add('wood', UNIT_CYLINDER, place(x, 0, z, 0, 0.45 * s, 4.5 * s, 0.45 * s), { color: new Color('#6a5444') });
    for (let k = 0; k < 9; k++) {
      // Many small lumps read as a leafy neem crown rather than one green ball.
      const r = range(rng, 1.6, 2.8) * s;
      const at = place(x + range(rng, -2.4, 2.4) * s, (4.5 + range(rng, 0, 3)) * s, z + range(rng, -2.4, 2.4) * s, rng() * 6, r, r * 0.75, r);
      batch.add('foliage', CANOPY, at, { color: pick(rng, LEAF_TONES) });
    }
  }
}
