// Life on the roof terraces: chhatri pavilions, water pots, rope beds (charpai),
// and the timber plank bridges that carry the rooftop route over the streets.
import { Color, Vector3, type Matrix4 } from 'three';
import { place, type Batcher } from './batch';
import { BUILDINGS, PLANKS, SAFEHOUSE, type BuildingSpec } from './layout';
import { piece, pot } from './props';
import { createRng, hashSeed, pick, range, type Rng } from './rand';
import { UNIT_BOX, UNIT_CYLINDER, domeGeometry } from './shapes';

const DOME = domeGeometry();
const PLANK = { width: 1.2, thickness: 0.15, boards: 5 };
const BUFF = new Color('#e0bf96');
const TIMBER = new Color('#b08e6c');
const ROPE_WEAVE = new Color('#cdb48a');

export function addRoofs(batch: Batcher): void {
  for (const b of BUILDINGS) {
    const rng = createRng(hashSeed(`${b.id}:roof`));
    const corner = pickCorner(b, rng);
    const isSafehouse = Math.hypot(b.x - SAFEHOUSE.x, b.z - SAFEHOUSE.z) < 1;
    if (!isSafehouse && rng() < 0.3) chhatri(batch, place(corner.x, b.h, corner.z), b.style === 'plaster');
    if (rng() < 0.7) waterPots(batch, b, rng);
    if (rng() < 0.45) charpai(batch, b, rng);
  }
  for (const p of PLANKS) plankBridge(batch, p.from, p.to, p.y);
}

/** A roof corner, 1.3 m in from both edges. */
function pickCorner(b: BuildingSpec, rng: Rng): Vector3 {
  const sx = rng() < 0.5 ? -1 : 1;
  const sz = rng() < 0.5 ? -1 : 1;
  return new Vector3(b.x + sx * (b.w / 2 - 1.3), b.h, b.z + sz * (b.d / 2 - 1.3));
}

/** Open domed pavilion on four pillars; marble-domed on plaster houses, sandstone otherwise. */
export function chhatri(batch: Batcher, base: Matrix4, marbleDome: boolean): void {
  piece(batch, 'sandstone', UNIT_BOX, base, [0, 0, 0], [1.7, 0.18, 1.7], BUFF, 0, true);
  for (const x of [-0.65, 0.65]) {
    for (const z of [-0.65, 0.65]) {
      piece(batch, 'sandstone', UNIT_BOX, base, [x, 0.18, z], [0.14, 1.35, 0.14], BUFF, 0, true);
    }
  }
  piece(batch, 'sandstone', UNIT_BOX, base, [0, 1.53, 0], [2.0, 0.08, 2.0], BUFF, 0, true);
  piece(batch, 'sandstone', UNIT_BOX, base, [0, 1.61, 0], [1.5, 0.18, 1.5], BUFF, 0, true);
  piece(batch, marbleDome ? 'marble' : 'sandstone', DOME, base, [0, 1.79, 0], [0.68, 0.68, 0.68], marbleDome ? new Color(1, 1, 1) : BUFF);
  piece(batch, 'brass', UNIT_CYLINDER, base, [0, 2.68, 0], [0.05, 0.35, 0.05], new Color(1, 1, 1));
}

function waterPots(batch: Batcher, b: BuildingSpec, rng: Rng): void {
  const base = place(b.x + range(rng, -b.w / 3, b.w / 3), b.h, b.z + range(rng, -b.d / 3, b.d / 3), rng() * 6);
  for (let i = 0; i < 3; i++) pot(batch, base, i * 0.42, 0, range(rng, -0.1, 0.1), range(rng, 0.4, 0.55), rng);
}

/** Rope bed left out on the terrace. Low, so it reads as clutter rather than an obstacle. */
function charpai(batch: Batcher, b: BuildingSpec, rng: Rng): void {
  const base = place(b.x + range(rng, -b.w / 4, b.w / 4), b.h, b.z + range(rng, -b.d / 4, b.d / 4), rng() * Math.PI);
  for (const x of [-0.42, 0.42]) {
    for (const z of [-0.9, 0.9]) piece(batch, 'wood', UNIT_BOX, base, [x, 0, z], [0.07, 0.38, 0.07], TIMBER);
  }
  piece(batch, 'wood', UNIT_BOX, base, [0, 0.3, 0], [0.92, 0.06, 1.9], TIMBER);
  piece(batch, 'cloth', UNIT_BOX, base, [0, 0.33, 0], [0.82, 0.02, 1.8], ROPE_WEAVE);
  if (rng() < 0.6) {
    const quilt = pick(rng, ['#a3302a', '#2c4a7a', '#d08a2a']);
    piece(batch, 'cloth', UNIT_BOX, base, [0, 0.35, 0.4], [0.84, 0.04, 0.8], new Color(quilt));
  }
}

/** Planks over the street: deck boards on two runners, matching the plank collider box. */
function plankBridge(batch: Batcher, from: readonly [number, number], to: readonly [number, number], y: number): void {
  const a = new Vector3(from[0], y, from[1]);
  const b = new Vector3(to[0], y, to[1]);
  const span = a.distanceTo(b) + 1.2; // rests 0.6 m on each roof
  const mid = a.clone().lerp(b, 0.5);
  const base = place(mid.x, 0, mid.z, Math.atan2(b.x - a.x, b.z - a.z));
  const boardWidth = PLANK.width / PLANK.boards;
  for (let i = 0; i < PLANK.boards; i++) {
    const x = -PLANK.width / 2 + boardWidth * (i + 0.5);
    const tone = TIMBER.clone().multiplyScalar(0.85 + ((i * 37) % 5) * 0.05);
    piece(batch, 'wood', UNIT_BOX, base, [x, y - 0.06, 0], [boardWidth - 0.02, 0.06, span - (i % 2) * 0.3], tone, 0, true);
  }
  for (const x of [-0.4, 0.4]) {
    piece(batch, 'wood', UNIT_BOX, base, [x, y - PLANK.thickness, 0], [0.12, 0.09, span], TIMBER.clone().multiplyScalar(0.7), 0, true);
  }
}
