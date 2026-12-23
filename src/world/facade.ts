// Facade elements of Mughal-era Agra houses: arched shopfronts, jali windows,
// jharokha balconies and chhajja eaves. Everything is placed in a face's frame.
import { Color, CylinderGeometry } from 'three';
import type { FacePainter } from './faces';
import type { MaterialKey } from './materials';
import { pick, range, type Rng } from './rand';
import { againstWall, UNIT_BOX, UNIT_CYLINDER, archHeight, archPanel, pishtaq } from './shapes';

export interface FacadePalette {
  bodyKey: MaterialKey;
  body: Color;
  trim: Color;
  wood: Color;
}

import { GROUND_STOREY } from './ledgeRows';

export { GROUND_STOREY };

const SHOP = { w: 1.9, spring: 1.75, border: 0.2, depth: 0.12 };
const WINDOW = { w: 0.75, spring: 0.65, border: 0.12, depth: 0.08 };
const BALCONY_ROOF = new CylinderGeometry(0.5, 0.5, 1, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
const SHOP_FRAME = againstWall(pishtaq(SHOP.w, SHOP.spring, SHOP.border, SHOP.depth));
const SHOP_OPENING = archPanel(SHOP.w, SHOP.spring);
const WINDOW_FRAME = againstWall(pishtaq(WINDOW.w, WINDOW.spring, WINDOW.border, WINDOW.depth));
const WINDOW_OPENING = archPanel(WINDOW.w, WINDOW.spring);
const DOOR_OPENING = archPanel(1.1, 1.6);
const DOOR_FRAME = againstWall(pishtaq(1.1, 1.6, 0.14, 0.08));

const INTERIOR_WARM = new Color(0xffd2a0);
const SHADE = new Color(0x2a2420);
const GLOW = new Color(1, 1, 1);
/** Bolts of dyed cloth, brass pots, spice jars: what glints on a shop's shelves. */
const WARES = ['#8a3a2a', '#b88a4a', '#3a4a66', '#6a6a3a', '#c8b48a', '#7a4a5a', '#a0683a', '#9a5a3a']
  .map((c) => new Color(c));
const BOLT = new CylinderGeometry(0.5, 0.5, 1, 8).rotateX(Math.PI / 2).translate(0, 0.5, 0);

/** Arched shop opening with a stone pishtaq frame, dim interior and folding shutters. */
export function shopfront(p: FacePainter, u: number, palette: FacadePalette, rng: Rng): void {
  const shuttered = rng() < 0.25;
  p.add('interior', SHOP_OPENING, { u, y: 0.02, out: 0.01 }, INTERIOR_WARM);
  if (!shuttered) shelves(p, u, palette, rng);
  p.add('sandstone', SHOP_FRAME, { u, y: 0, out: 0 }, palette.trim, true);
  const leafW = SHOP.w * (shuttered ? 0.5 : 0.22);
  for (const side of [-1, 1]) {
    p.box('wood', u + side * (SHOP.w / 2 - leafW / 2), 0.1, 0.02, [leafW - 0.02, SHOP.spring - 0.1, 0.05], palette.wood);
  }
  p.box('sandstone', u, 0, 0, [SHOP.w + 0.5, 0.18, 0.35], palette.trim); // threshold step
  const top = archHeight(SHOP.w, SHOP.spring);
  lantern(p, u, top - 0.15, 0.3);
}

/** Two shelves of wares just inside the opening. */
function shelves(p: FacePainter, u: number, palette: FacadePalette, rng: Rng): void {
  const width = SHOP.w * 0.7;
  for (const y of [0.75, 1.35]) {
    p.box('wood', u, y, 0.012, [width, 0.04, 0.1], palette.wood);
    for (let x = -width / 2 + 0.08; x < width / 2 - 0.08; x += range(rng, 0.1, 0.16)) {
      // Jars on one shelf, rolled cloth bolts lying end-on on the other.
      const jar = y < 1;
      const size = jar ? range(rng, 0.07, 0.1) : 0.08;
      const geometry = jar ? UNIT_CYLINDER : BOLT;
      const scale: [number, number, number] = jar ? [size, range(rng, 0.12, 0.22), size] : [size, size, 0.09];
      p.add('plain', geometry, { u: u + x, y: y + 0.04, out: 0.06, scale }, pick(rng, WARES));
    }
  }
}

/** Small brass lamp hung from a bracket. */
function lantern(p: FacePainter, u: number, y: number, out: number): void {
  p.box('brass', u, y + 0.05, 0, [0.03, 0.03, out], GLOW);
  p.box('brass', u, y - 0.32, out - 0.07, [0.14, 0.05, 0.14], GLOW);
  p.box('glow', u, y - 0.27, out - 0.05, [0.1, 0.18, 0.1], GLOW);
  p.box('brass', u, y - 0.09, out - 0.08, [0.16, 0.05, 0.16], GLOW);
}

/** Arched window with a pierced-stone jali screen. */
export function jaliWindow(p: FacePainter, u: number, y: number, palette: FacadePalette): void {
  p.add('dark', WINDOW_OPENING, { u, y, out: 0.01 }, SHADE);
  p.add('jali', WINDOW_OPENING, { u, y, out: 0.04 }, palette.trim);
  p.add('sandstone', WINDOW_FRAME, { u, y, out: 0 }, palette.trim, true);
  p.box('sandstone', u, y - 0.08, 0, [WINDOW.w + 0.4, 0.08, 0.16], palette.trim); // sill
}

/** Plain shuttered window for narrow alleys. */
export function alleyWindow(p: FacePainter, u: number, y: number, palette: FacadePalette): void {
  p.box('dark', u, y, 0, [0.6, 0.8, 0.01], SHADE);
  p.box('wood', u - 0.22, y, 0.01, [0.16, 0.8, 0.04], palette.wood);
  p.box('sandstone', u, y - 0.06, 0, [0.8, 0.06, 0.1], palette.trim);
  p.box('sandstone', u, y + 0.8, 0, [0.8, 0.08, 0.06], palette.trim);
}

/** Arched house door with plank leaves. */
export function doorway(p: FacePainter, u: number, palette: FacadePalette): void {
  p.add('dark', DOOR_OPENING, { u, y: 0.02, out: 0.01 }, SHADE);
  p.box('wood', u - 0.3, 0.02, 0.015, [0.48, 1.6, 0.05], palette.wood);
  p.add('sandstone', DOOR_FRAME, { u, y: 0, out: 0 }, palette.trim, true);
}

/** Jharokha: a projecting balcony on corbels with jali walls and a curved bangla roof. */
export function jharokha(p: FacePainter, u: number, y: number, palette: FacadePalette): void {
  const w = 1.8;
  const depth = 0.7;
  const { trim } = palette;
  for (const du of [-0.7, 0, 0.7]) {
    p.box('sandstone', u + du, y - 0.5, 0, [0.16, 0.22, 0.25], trim);
    p.box('sandstone', u + du, y - 0.28, 0, [0.16, 0.28, 0.5], trim);
  }
  p.box('sandstone', u, y, 0, [w + 0.1, 0.14, depth + 0.05], trim);
  p.box('dark', u, y + 0.14, 0, [w - 0.3, 1.3, 0.01], SHADE);
  p.box('jali', u, y + 0.14, depth - 0.04, [w - 0.1, 0.62, 0.03], trim);
  for (const side of [-1, 1]) {
    p.box('jali', u + side * (w / 2 - 0.06), y + 0.14, 0, [0.03, 0.62, depth - 0.04], trim);
  }
  for (const du of [-w / 2 + 0.06, -w / 6, w / 6, w / 2 - 0.06]) {
    p.box('sandstone', u + du, y + 0.14, depth - 0.1, [0.08, 1.3, 0.08], trim);
  }
  p.box('sandstone', u, y + 1.44, 0, [w + 0.25, 0.08, depth + 0.2], trim);
  p.add('sandstone', BALCONY_ROOF, { u, y: y + 1.5, out: (depth + 0.2) / 2, scale: [w + 0.15, 0.7, depth + 0.15] }, trim, true);
  p.box('brass', u, y + 1.82, depth / 2, [0.05, 0.22, 0.05], GLOW);
}

/** Chhajja: a sloping stone sunshade on brackets, running the full width of a wall. */
export function chhajja(p: FacePainter, y: number, depth: number, palette: FacadePalette): void {
  const { width } = p.face;
  p.add('sandstone', UNIT_BOX, { u: 0, y, out: depth / 2, scale: [width + 0.1, 0.06, depth], tilt: 0.28 }, palette.trim, true);
  p.box('sandstone', 0, y - 0.05, 0, [width, 0.12, 0.12], palette.trim);
  const count = Math.max(2, Math.round(width / 1.4));
  for (let i = 0; i < count; i++) {
    const u = -width / 2 + (width / count) * (i + 0.5);
    p.box('sandstone', u, y - 0.32, 0, [0.1, 0.3, depth * 0.5], palette.trim);
  }
}
