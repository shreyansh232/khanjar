// One maker for every great gate in the city: two solid piers with a chamber over the passage, a tall arched recess on
// each face, tiers of blind niches, a pierced parapet, corner shafts and a row of kiosks. What stands is what stops you.
import { place } from '../batch';
import { colour } from '../fortKit';
import type { BoxSpec } from '../fortLayout';
import type { MaterialKey } from '../materials';
import { againstWall, UNIT_BOX, archHeight, archPanel, merlonGeometry, pishtaq } from '../shapes';
import { STONE, specOf, type CityKit } from './cityKit';
import { OCTAGON, cuspedScreen } from './forms';
import { starPanels } from './panels';
import { roofKiosk } from './toppings';
import type { Side } from './types';

export interface GateSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  /** Direction you walk through it. */
  readonly through: 'x' | 'z';
  /** Across the passage, along it, and up. */
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  /** Centres (offset along the width) and half widths of the openings. */
  readonly openings: readonly { readonly at: number; readonly half: number; readonly soffit: number }[];
  /** Kiosks along each face's parapet. */
  readonly kiosks: number;
  readonly mat?: MaterialKey;
  readonly color?: string;
  readonly trim?: string;
  readonly domes?: 'marble' | 'stone';
  /** Sides that can be climbed (true compass), e.g. 'ns'. */
  readonly climb?: string;
}

const MERLON = merlonGeometry().translate(0, 0, -0.5);
const NICHE = { w: 1.3, spring: 1.5 } as const;
const NICHE_FRAME = againstWall(pishtaq(NICHE.w, NICHE.spring, 0.22, 0.12));
const NICHE_SHADE = archPanel(NICHE.w, NICHE.spring);

/** Local frame of a gate: u across it, v along the passage. */
function boxAt(g: GateSpec, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number): BoxSpec {
  return g.through === 'z' ? [g.x + u0, y0, g.z + v0, g.x + u1, y1, g.z + v1] : [g.x + v0, y0, g.z + u0, g.x + v1, y1, g.z + u1];
}

export function greatGate(kit: CityKit, g: GateSpec): void {
  kit.gates.push([g.x, g.z]);
  const [mat, color, trim] = [g.mat ?? 'sandstone', g.color ?? STONE.red, g.trim ?? STONE.buff];
  const half = g.width / 2;
  const v = g.depth / 2;
  let cursor = -half;
  const openings = [...g.openings].sort((a, b) => a.at - b.at);
  const piers: [number, number][] = [];
  for (const o of openings) {
    piers.push([cursor, o.at - o.half]);
    kit.mass(boxAt(g, o.at - o.half, o.at + o.half, -v, v, o.soffit, g.height), mat, color, `${g.id}-over`);
    cursor = o.at + o.half;
  }
  piers.push([cursor, half]);
  piers.forEach(([a, b], i) => {
    const id = `${g.id}-${i}`;
    const box = boxAt(g, a, b, -v, v, 0, g.height);
    kit.mass(box, mat, color, id);
    for (const side of [...(g.climb ?? '')] as Side[]) if (isOuterEnd(g, side, i, piers.length)) kit.handholds(specOf(id, box), side, trim, 'lane', starPanels);
  });
  for (const face of [-1, 1]) dressFace(kit, g, face, piers, trim);
  crown(kit, g, trim);
}

/** Only the ends of the row and the pier faces themselves can carry handholds; inner faces look into the passage. */
function isOuterEnd(g: GateSpec, side: Side, i: number, count: number): boolean {
  const alongPassage = g.through === 'z' ? side === 'n' || side === 's' : side === 'e' || side === 'w';
  if (alongPassage) return true;
  const low = side === 'e' || side === 's';
  return low ? i === 0 : i === count - 1;
}

/** Which way (true compass) the face at the low (-1) or high (1) end of the passage looks. */
function faceSide(g: GateSpec, face: number): Side {
  if (g.through === 'z') return face > 0 ? 'n' : 's';
  return face > 0 ? 'w' : 'e';
}

function dressFace(kit: CityKit, g: GateSpec, face: number, piers: [number, number][], trim: string): void {
  const v = g.depth / 2;
  const front = g.through === 'z'
    ? place(g.x, 0, g.z + face * v, face > 0 ? 0 : Math.PI)
    : place(g.x + face * v, 0, g.z, face > 0 ? Math.PI / 2 : -Math.PI / 2);
  // Seen from outside, "along" runs the other way on two of the four faces.
  const flip = g.through === 'z' ? face : -face;
  kit.deco((batch) => {
    for (const o of g.openings) {
      const w = o.half * 2;
      const spring = o.soffit - 0.05 - archHeight(w, 0);
      const arch = cuspedScreen(w - 0.3, spring, 0.15, 0.5);
      const at = front.clone().multiply(place(o.at * flip, 0, -0.45));
      batch.add('sandstone', arch.frame, at, { color: colour(g.color ?? STONE.red), worldUV: true });
      batch.add('marble', arch.line, at, { color: colour(STONE.white) });
      // The tall frame round the arch, one band of pale stone and one of white.
      const border = Math.min(1.1, w * 0.18);
      const top = Math.min(g.height - 0.9, o.soffit + 1.6);
      // Set back a finger's breadth from the opening: where houses line the passage their walls stand in its plane.
      for (const s of [-1, 1]) batch.add('sandstone', UNIT_BOX, front.clone().multiply(place(o.at * flip + s * (o.half + border / 2 + 0.012), 0, 0.09, 0, border, top, 0.18)), { color: colour(trim), worldUV: true });
      batch.add('sandstone', UNIT_BOX, front.clone().multiply(place(o.at * flip, top - border, 0.09, 0, w, border, 0.18)), { color: colour(trim), worldUV: true });
      for (const s of [-1, 1]) batch.add('marble', UNIT_BOX, front.clone().multiply(place(o.at * flip + s * (o.half + border + 0.06), 0, 0.12, 0, 0.12, top + 0.12, 0.14)), { color: colour(STONE.white) });
      batch.add('marble', UNIT_BOX, front.clone().multiply(place(o.at * flip, top, 0.12, 0, w + border * 2 + 0.24, 0.12, 0.14)), { color: colour(STONE.white) });
    }
    if (!g.climb?.includes(faceSide(g, face))) for (const [a, b] of piers) {
      const room = b - a - 2.2;
      const columns = Math.floor(room / 2.1);
      for (let c = 0; c < columns; c++) {
        const u = (a + b) / 2 + (c - (columns - 1) / 2) * 2.1;
        for (let y = 1.1; y + 2.9 < g.height - 0.8; y += 3.2) {
          const at = front.clone().multiply(place(u * flip, y, 0));
          batch.add('sandstone', NICHE_FRAME, at, { color: colour(trim), worldUV: true });
          batch.add('interior', NICHE_SHADE, at.clone().multiply(place(0, 0, 0.012)), { color: colour('#ffffff') });
        }
      }
    }
    batch.add('sandstone', UNIT_BOX, front.clone().multiply(place(0, g.height - 0.55, 0.12, 0, g.width + 0.5, 0.35, 0.24)), { color: colour(trim), worldUV: true });
    for (const [a, b] of piers) batch.add('sandstone', UNIT_BOX, front.clone().multiply(place(((a + b) / 2) * flip, 0, 0.1, 0, b - a - 0.06, 0.55, 0.2)), { color: colour(STONE.deep), worldUV: true });
  });
}

/** Parapet, corner shafts and kiosks. */
function crown(kit: CityKit, g: GateSpec, trim: string): void {
  const [half, v] = [g.width / 2, g.depth / 2];
  const at = (u: number, w: number): [number, number] => (g.through === 'z' ? [g.x + u, g.z + w] : [g.x + w, g.z + u]);
  kit.deco((batch) => {
    for (const face of [-1, 1]) {
      const count = Math.round(g.width / 0.62);
      for (let i = 0; i < count; i++) {
        const [x, z] = at(-half + (g.width / count) * (i + 0.5), face * (v - 0.12));
        batch.add('sandstone', MERLON, place(x, g.height, z, g.through === 'z' ? 0 : Math.PI / 2, 0.5, 0.42, 0.16), { color: colour(trim), worldUV: true });
      }
    }
    for (const u of [-half, half]) for (const w of [-v, v]) {
      const [x, z] = at(u, w);
      batch.add('sandstone', OCTAGON, place(x, 0, z, 0, 0.75, g.height + 1.3, 0.75), { color: colour(trim), worldUV: true });
      batch.add('marble', OCTAGON, place(x, g.height + 1.3, z, 0, 0.52, 0.5, 0.52), { color: colour(STONE.white) });
    }
  });
  for (let i = 0; i < g.kiosks; i++) {
    const u = g.kiosks === 1 ? 0 : -half + 1.4 + ((g.width - 2.8) * i) / (g.kiosks - 1);
    for (const face of g.depth > 4.5 ? [-1, 1] : [0]) {
      const [x, z] = at(u, face * (v - 1.25));
      roofKiosk(kit, x, g.height, z, g.domes === 'marble', 0.95);
    }
  }
}

/** Timber leaves standing open against the sides of a passage, or shut across it. */
export function gateLeaves(kit: CityKit, g: GateSpec, shut: boolean): void {
  for (const o of g.openings) {
    for (const s of [-1, 1]) {
      const box = shut
        ? boxAt(g, o.at + (s < 0 ? -o.half : 0), o.at + (s < 0 ? 0 : o.half), -0.12, 0.12, 0, o.soffit - 0.4)
        : boxAt(g, o.at + s * (o.half - 0.16), o.at + s * (o.half - 0.02), -g.depth / 2 + 0.6, -g.depth / 2 + 0.6 + o.half * 0.95, 0, o.soffit - 0.8);
      kit.solid([Math.min(box[0], box[3]), box[1], Math.min(box[2], box[5]), Math.max(box[0], box[3]), box[4], Math.max(box[2], box[5])], 'wood', '#7a5a40', { tag: `${g.id}-leaf` });
    }
  }
}

/** A round-cornered tower of eight sides with a kiosk on it. */
export function octTower(kit: CityKit, id: string, x: number, z: number, r: number, h: number, color: string, marble = true): void {
  const [long, short] = [r * 0.98, r * 0.42];
  for (const [hx, hz] of [[long, short], [short, long], [r * 0.72, r * 0.72]]) kit.collide([x - hx, 0, z - hz, x + hx, h, z + hz], id, 'roof');
  kit.deco((batch) => {
    batch.add('sandstone', OCTAGON, place(x, 0, z, 0, r * 2, h, r * 2), { color: colour(color), worldUV: true, grime: 0.8 });
    for (const y of [h * 0.45, h - 0.35]) batch.add('sandstone', OCTAGON, place(x, y, z, 0, r * 2 + 0.5, 0.3, r * 2 + 0.5), { color: colour(STONE.buff), worldUV: true });
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const at = place(x, h * 0.45 + 0.9, z, a).multiply(place(0, 0, r * 0.93));
      if (h * 0.55 > 3.6) batch.add('sandstone', NICHE_FRAME, at, { color: colour(STONE.buff), worldUV: true });
      if (h * 0.55 > 3.6) batch.add('interior', NICHE_SHADE, at.multiply(place(0, 0, 0.012)));
    }
  });
  roofKiosk(kit, x, h, z, marble, r * 0.8);
}

