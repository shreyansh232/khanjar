// Life on the roof terraces: chhatri pavilions, water pots, rope beds (charpai),
// and the timber plank bridges that carry the rooftop route over the streets.
import { Box3, Color, Vector3, type Matrix4 } from 'three';
import type { CollisionWorld } from '../core/collision';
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

export function addRoofs(batch: Batcher, collision: CollisionWorld): void {
  for (const b of BUILDINGS) {
    const rng = createRng(hashSeed(`${b.id}:roof`));
    const corner = pickCorner(b, rng);
    const isSafehouse = Math.hypot(b.x - SAFEHOUSE.x, b.z - SAFEHOUSE.z) < 1;
    if (!isSafehouse && rng() < 0.3) {
      chhatri(batch, place(corner.x, b.h, corner.z), b.style === 'plaster');
      chhatriColliders(collision, corner);
    }
    if (rng() < 0.7) waterPots(batch, collision, b, rng);
    if (rng() < 0.45) charpai(batch, collision, b, rng);
  }
  for (const p of PLANKS) plankBridge(batch, p.from, p.to, p.y);
}

/** Roof props are obstacles like any other: low ones step or vault, none leave a dead end on a roof edge. */
function addProp(collision: CollisionWorld, x: number, y: number, z: number, hx: number, h: number, hz: number, tag: string): void {
  collision.add(new Box3(new Vector3(x - hx, y, z - hz), new Vector3(x + hx, y + h, z + hz)), false, tag);
}

/** A chhatri's deck and its four pillars (the canopy above head height is not a collider). */
function chhatriColliders(collision: CollisionWorld, at: Vector3): void {
  addProp(collision, at.x, at.y, at.z, 0.85, 0.18, 0.85, 'roof-chhatri');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addProp(collision, at.x + sx * 0.65, at.y, at.z + sz * 0.65, 0.07, 1.53, 0.07, 'roof-chhatri');
}

const quarterTurn = (angle: number): number => Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);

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

function waterPots(batch: Batcher, collision: CollisionWorld, b: BuildingSpec, rng: Rng): void {
  const [x, z] = [b.x + range(rng, -b.w / 3, b.w / 3), b.z + range(rng, -b.d / 3, b.d / 3)];
  const turn = quarterTurn(rng() * 6);
  const base = place(x, b.h, z, turn);
  for (let i = 0; i < 3; i++) {
    const dz = range(rng, -0.1, 0.1);
    const size = range(rng, 0.4, 0.55);
    pot(batch, base, i * 0.42, 0, dz, size, rng);
    const [lx, lz] = [i * 0.42, dz];
    const wx = x + lx * Math.cos(turn) + lz * Math.sin(turn);
    const wz = z - lx * Math.sin(turn) + lz * Math.cos(turn);
    addProp(collision, wx, b.h, wz, size * 0.38, size, size * 0.38, 'roof-pot');
  }
}

/** Rope bed left out on the terrace. Low (under step height), so it is walked onto rather than around. */
function charpai(batch: Batcher, collision: CollisionWorld, b: BuildingSpec, rng: Rng): void {
  const [x, z] = [b.x + range(rng, -b.w / 4, b.w / 4), b.z + range(rng, -b.d / 4, b.d / 4)];
  const turn = quarterTurn(rng() * Math.PI);
  const base = place(x, b.h, z, turn);
  for (const lx of [-0.42, 0.42]) {
    for (const lz of [-0.9, 0.9]) piece(batch, 'wood', UNIT_BOX, base, [lx, 0, lz], [0.07, 0.38, 0.07], TIMBER);
  }
  piece(batch, 'wood', UNIT_BOX, base, [0, 0.3, 0], [0.92, 0.06, 1.9], TIMBER);
  piece(batch, 'cloth', UNIT_BOX, base, [0, 0.33, 0], [0.82, 0.02, 1.8], ROPE_WEAVE);
  if (rng() < 0.6) {
    const quilt = pick(rng, ['#a3302a', '#2c4a7a', '#d08a2a']);
    piece(batch, 'cloth', UNIT_BOX, base, [0, 0.35, 0.4], [0.84, 0.04, 0.8], new Color(quilt));
  }
  const across = Math.abs(Math.sin(turn)) > 0.5;
  addProp(collision, x, b.h, z, across ? 0.99 : 0.49, 0.37, across ? 0.49 : 0.99, 'roof-charpai');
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
    piece(batch, 'wood', UNIT_BOX, base, [x, y - 0.055, 0], [boardWidth - 0.02, 0.06, span - (i % 2) * 0.3], tone, 0, true);
  }
  for (const x of [-0.4, 0.4]) {
    piece(batch, 'wood', UNIT_BOX, base, [x, y - PLANK.thickness, 0], [0.12, 0.09, span], TIMBER.clone().multiplyScalar(0.7), 0, true);
  }
}
