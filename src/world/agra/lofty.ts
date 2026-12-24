// A rich merchant's house seen from behind: three floors of thick wall with small windows, nothing a hand could hold,
// and on the roof a pillared summer room. "The lofty stone houses of Banyan merchants have the appearance of old castles
// buried in forests" (Bernier). They stand where the walkable city ends.
import { place, type Batcher } from '../batch';
import { alleyWindow, doorway, jaliWindow, jharokha, type FacadePalette } from '../facade';
import { FacePainter } from '../faces';
import { cs } from '../fortKit';
import { bayCentres } from '../ledgeFace';
import { createRng, hashSeed, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_GROUND } from '../shapes';
import { STONE, faceOf, tint, type CityKit } from './cityKit';
import { paletteOf } from './houses';
import { drawParapet } from './parapets';
import { archRow } from './parts';
import { roofKiosk } from './toppings';
import { SIDES, type House, type Side } from './types';

const FLOOR = 3.1;

/** `front` looks into the city; the other sides carry fewer openings. */
export function loftyHouse(kit: CityKit, b: House, front: Side): void {
  const seed = hashSeed(b.id);
  const palette = paletteOf(b, createRng(seed));
  kit.collide(cs(b.x, 0, b.z, b.w, b.h, b.d), 'lofty');
  kit.deco((batch) => {
    batch.add(palette.bodyKey, UNIT_BOX, place(b.x, 0, b.z, 0, b.w, b.h - 0.02, b.d), { color: palette.body, worldUV: true, grime: 1 });
    batch.add('plaster', UNIT_GROUND, place(b.x, b.h, b.z, 0, b.w, 1, b.d), { color: tint('#cfae86', 0.96), worldUV: true });
    drawParapet(batch, b, palette.trim, createRng(seed + 1));
    for (const side of SIDES) drawWall(batch, b, side, side === front, palette, createRng(hashSeed(`${b.id}:${side}`)));
  });
  summerRoom(kit, b, front, seed);
}

function drawWall(batch: Batcher, b: House, side: Side, front: boolean, palette: FacadePalette, rng: Rng): void {
  const p = new FacePainter(batch, faceOf(b, side, 'alley'));
  const { width } = p.face;
  p.box('sandstone', 0, 0, 0, [width + 0.02, 0.7, 0.07], palette.trim.clone().multiplyScalar(0.75));
  for (let y = FLOOR; y < b.h - 1; y += FLOOR) p.box('sandstone', 0, y, 0, [width + 0.04, 0.16, 0.05], palette.trim);
  p.box('sandstone', 0, b.h - 0.42, 0, [width + 0.14, 0.34, 0.16], palette.trim);
  const centres = bayCentres(width);
  const door = Math.floor(rng() * centres.length);
  if (front) doorway(p, centres[door], palette);
  const balcony = front ? Math.floor(rng() * centres.length) : -1;
  for (let floor = 1; floor * FLOOR < b.h - 2; floor++) {
    centres.forEach((u, i) => {
      const y = floor * FLOOR + 0.75;
      if (i === balcony && (floor + 2) * FLOOR > b.h) jharokha(p, u, y - 0.2, palette);
      else if (rng() < (front ? 0.7 : 0.4)) (floor % 2 ? jaliWindow : alleyWindow)(p, u + range(rng, -0.12, 0.12), y, palette);
    });
  }
}

/** An open pillared room at one end of the roof, or a pair of kiosks: what makes these roofs a skyline. */
function summerRoom(kit: CityKit, b: House, front: Side, seed: number): void {
  if (seed % 3 === 0) {
    for (const s of [-1, 1]) roofKiosk(kit, front === 'e' ? b.x : b.x + s * (b.w / 2 - 1.8), b.h, front === 'e' ? b.z + s * (b.d / 2 - 1.8) : b.z, b.style === 'plaster', 1.5);
    return;
  }
  const [w, d] = [b.w * 0.52, b.d * 0.5];
  const [x, z] = [b.x + (seed % 2 ? 1 : -1) * (b.w / 2 - w / 2 - 0.5), b.z];
  const roof = b.h + 2.7;
  for (const u of [-0.5, -0.17, 0.17, 0.5]) for (const v of [-0.5, 0.5]) kit.skin([x + u * w - 0.16, b.h, z + v * d - 0.16, x + u * w + 0.16, roof, z + v * d + 0.16], 'sandstone', STONE.buff);
  // Behind the verandah a plastered room, its arches shaded or shuttered.
  const [rw, rd] = [w * 0.3, d * 0.27];
  kit.skin([x - rw, b.h, z - rd, x + rw, roof, z + rd], 'plaster', '#d9bf97');
  const arches = { y: b.h, bay: 1.35, open: 0.8, spring: 1.3, color: '#d9bf97', trim: STONE.buff, depth: 0.08, shade: ['door', 'interior'] } as const;
  for (const s of [-1, 1]) {
    archRow(kit, { ...arches, side: s < 0 ? 's' : 'n', line: z + s * rd, from: x - rw, to: x + rw });
    archRow(kit, { ...arches, side: s < 0 ? 'e' : 'w', line: x + s * rw, from: z - rd, to: z + rd });
  }
  kit.skin([x - w / 2 - 0.6, roof, z - d / 2 - 0.6, x + w / 2 + 0.6, roof + 0.16, z + d / 2 + 0.6], 'sandstone', STONE.buff);
  kit.skin([x - w / 2 - 0.1, roof + 0.16, z - d / 2 - 0.1, x + w / 2 + 0.1, roof + 0.55, z + d / 2 + 0.1], 'plaster', '#e3cba0');
}
