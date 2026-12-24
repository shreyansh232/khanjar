// Safehouse roof marker: a pigeon coop with roosting birds and a tall bamboo
// pole flying an indigo-and-saffron banner, readable from across the rooftops.
import { Color, PlaneGeometry } from 'three';
import { place, type Batcher } from './batch';
import { SAFEHOUSE } from './layout';
import { roostingPigeon } from './pigeonShape';
import { piece } from './props';
import { UNIT_BOX, UNIT_CYLINDER, UNIT_SPHERE } from './shapes';

const COOP_WOOD = new Color('#9c7a58');
const BAMBOO = new Color('#c9b07a');
const INDIGO = new Color('#2a2f7a');
const SAFFRON = new Color('#e8901e');
/** A bird asleep on its feet, in as few triangles as will do from across the roof; each part has one colour. */
const ROOSTING = roostingPigeon();
/** Banner with a little droop: a plane bent along its length. */
const BANNER = bentPlane(1.6, 0.7);

export function addSafehouse(batch: Batcher): void {
  const { x, z, y } = SAFEHOUSE;
  pigeonCoop(batch, x + 1.6, y, z + 1.4);
  bannerPole(batch, x - 1.5, y, z - 1.3);
  // Woven reed mat marks the spot to stand on.
  piece(batch, 'cloth', UNIT_BOX, place(x, y, z, 0.3), [0, 0, 0], [2.2, 0.02, 1.4], new Color('#c8a86a'));
}

function pigeonCoop(batch: Batcher, x: number, y: number, z: number): void {
  const base = place(x, y, z, 0.4);
  for (const lx of [-0.6, 0.6]) {
    for (const lz of [-0.45, 0.45]) piece(batch, 'wood', UNIT_BOX, base, [lx, 0, lz], [0.08, 0.7, 0.08], COOP_WOOD);
  }
  piece(batch, 'wood', UNIT_BOX, base, [0, 0.7, 0], [1.4, 0.08, 1.1], COOP_WOOD, 0, true);
  piece(batch, 'wood', UNIT_BOX, base, [0, 0.78, -0.05], [1.3, 0.9, 0.9], COOP_WOOD, 0, true);
  piece(batch, 'dark', UNIT_BOX, base, [0, 0.82, 0.4], [1.2, 0.8, 0.02], new Color(1, 1, 1));
  for (let i = 0; i < 9; i++) {
    piece(batch, 'wood', UNIT_BOX, base, [-0.6 + i * 0.15, 0.78, 0.52], [0.04, 0.9, 0.04], COOP_WOOD);
  }
  piece(batch, 'wood', UNIT_BOX, base, [0, 1.68, 0], [1.6, 0.08, 1.3], COOP_WOOD, 0, true);
  piece(batch, 'wood', UNIT_BOX, base, [0, 1.76, 0], [1.2, 0.18, 0.9], COOP_WOOD, 0, true);
  const perches: Array<[number, number, number]> = [[-0.5, 1.94, 0.2], [-0.15, 1.94, -0.25], [0.3, 1.94, 0.1], [0.55, 1.76, 0.6]];
  for (const [px, py, pz] of perches) {
    for (const [shape, color] of ROOSTING) piece(batch, 'plain', shape, base, [px, py, pz], [1, 1, 1], color, px * 9);
  }
}

function bannerPole(batch: Batcher, x: number, y: number, z: number): void {
  const base = place(x, y, z);
  piece(batch, 'wood', UNIT_CYLINDER, base, [0, 0, 0], [0.09, 4.2, 0.09], BAMBOO);
  piece(batch, 'brass', UNIT_SPHERE, base, [0, 4.25, 0], [0.14, 0.14, 0.14], new Color(1, 1, 1));
  // Banner streams toward the east, downwind of the westerly breeze.
  piece(batch, 'cloth', BANNER, base, [-0.84, 3.6, 0], [1, 1, 1], INDIGO);
  piece(batch, 'cloth', BANNER, base, [-0.84, 3.15, 0.002], [1, 0.25, 1], SAFFRON);
}

function bentPlane(length: number, height: number): PlaneGeometry {
  const plane = new PlaneGeometry(length, height, 8, 1);
  const pos = plane.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getX(i) + length / 2) / length;
    pos.setZ(i, Math.sin(t * Math.PI * 1.5) * 0.12);
    pos.setY(i, pos.getY(i) - t * t * 0.15);
  }
  plane.computeVertexNormals();
  return plane;
}
