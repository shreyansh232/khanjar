// Houses and shops of the bazaar block. The wall mass matches the collider box
// exactly (the player climbs these walls and walks the roofs at b.h); facade detail
// sits on the surface or projects slightly, like real stone trim.
import { Color } from 'three';
import { place, type Batcher } from './batch';
import {
  GROUND_STOREY, alleyWindow, chhajja, doorway, jaliWindow, jharokha, shopfront, type FacadePalette,
} from './facade';
import { FacePainter, buildingFaces } from './faces';
import { BUILDINGS, type BuildingSpec } from './layout';
import type { MaterialKey } from './materials';
import { createRng, hashSeed, pick, range, type Rng } from './rand';
import { UNIT_BOX, UNIT_GROUND } from './shapes';

const BAY_WIDTH = 2.6;
const PARAPET = { band: 0.2, thickness: 0.2, merlon: 0.12, spacing: 0.36 };

const BODY_KEY: Record<BuildingSpec['style'], MaterialKey> = {
  sandstone: 'sandstone', plaster: 'plaster', brick: 'brick',
};
const RED_SANDSTONE = ['#b2593b', '#a84f35', '#bb6646'];
const BUFF_SANDSTONE = ['#dcb48a', '#e2c29a', '#d3a679'];
const LIMEWASH = ['#efe4cc', '#e9c98c', '#e6b49a', '#f0dcb4', '#dccaa8'];
const WOOD_TONES = ['#8a6a4c', '#6f5a48', '#5d6d70', '#7a4a32'];

export function addBuildings(batch: Batcher): void {
  for (const b of BUILDINGS) {
    const rng = createRng(hashSeed(b.id));
    const palette = paletteFor(b, rng);
    addMass(batch, b, palette, rng);
    for (const face of buildingFaces(b)) decorateFace(new FacePainter(batch, face), palette, rng);
  }
}

function paletteFor(b: BuildingSpec, rng: Rng): FacadePalette {
  const jitter = (hex: string): Color => new Color(hex).multiplyScalar(range(rng, 0.92, 1.06));
  const base = { bodyKey: BODY_KEY[b.style], wood: jitter(pick(rng, WOOD_TONES)) };
  switch (b.style) {
    case 'sandstone':
      return { ...base, body: jitter(pick(rng, RED_SANDSTONE)), trim: jitter(pick(rng, BUFF_SANDSTONE)) };
    case 'plaster':
      return { ...base, body: jitter(pick(rng, LIMEWASH)), trim: jitter(pick(rng, RED_SANDSTONE)) };
    case 'brick':
      return { ...base, body: jitter('#ffffff'), trim: jitter(pick(rng, BUFF_SANDSTONE)) };
  }
}

/** Wall body, lime-plastered roof terrace, cornice and crenellated parapet. */
function addMass(batch: Batcher, b: BuildingSpec, palette: FacadePalette, rng: Rng): void {
  // Body stops 2 cm short so the roof plane at exactly b.h doesn't z-fight with it.
  batch.add(palette.bodyKey, UNIT_BOX, place(b.x, 0, b.z, 0, b.w, b.h - 0.02, b.d), {
    color: palette.body, worldUV: true, grime: 1,
  });
  const roofTone = new Color('#d6a47a').multiplyScalar(range(rng, 0.9, 1.02));
  batch.add('plaster', UNIT_GROUND, place(b.x, b.h, b.z, 0, b.w, 1, b.d), { color: roofTone, worldUV: true });
  addParapet(batch, b, palette.trim);
}

function addParapet(batch: Batcher, b: BuildingSpec, trim: Color): void {
  const { band, thickness, merlon, spacing } = PARAPET;
  const runs: Array<[x: number, z: number, length: number, alongX: boolean]> = [
    [b.x, b.z - b.d / 2 + thickness / 2, b.w, true],
    [b.x, b.z + b.d / 2 - thickness / 2, b.w, true],
    [b.x - b.w / 2 + thickness / 2, b.z, b.d, false],
    [b.x + b.w / 2 - thickness / 2, b.z, b.d, false],
  ];
  for (const [x, z, length, alongX] of runs) {
    const [sx, sz] = alongX ? [length, thickness] : [thickness, length];
    batch.add('sandstone', UNIT_BOX, place(x, b.h, z, 0, sx + 0.06, band, sz + 0.06), { color: trim, worldUV: true });
    const count = Math.floor(length / spacing);
    for (let i = 0; i < count; i++) {
      const t = -length / 2 + spacing * (i + 0.5);
      const [mx, mz] = alongX ? [x + t, z] : [x, z + t];
      batch.add('sandstone', UNIT_BOX, place(mx, b.h + band, mz, 0, merlon, merlon, merlon), { color: trim, worldUV: true });
    }
  }
}

function decorateFace(p: FacePainter, palette: FacadePalette, rng: Rng): void {
  const { kind, width, building } = p.face;
  const bays = Math.max(1, Math.floor((width - 0.6) / BAY_WIDTH));
  const bayWidth = width / bays;
  const centres = Array.from({ length: bays }, (_, i) => -width / 2 + bayWidth * (i + 0.5));
  const plinthTone = palette.trim.clone().multiplyScalar(0.78);
  const pilasterTone = palette.body.clone().multiplyScalar(1.1);

  p.box('sandstone', 0, 0, 0, [width + 0.02, 0.38, 0.06], plinthTone);
  p.box('sandstone', 0, building.h - 0.42, 0, [width + 0.12, 0.3, 0.1], palette.trim); // cornice
  if (kind === 'alley') {
    decorateAlley(p, centres, palette, rng);
    return;
  }
  for (let i = 0; i <= bays; i++) {
    // Pilasters in the wall's own finish, a shade lighter: relief rather than framing.
    p.box(palette.bodyKey, -width / 2 + bayWidth * i, 0.38, 0, [0.22, building.h - 0.8, 0.05], pilasterTone);
  }
  addGroundStorey(p, centres, palette, rng);
  chhajja(p, GROUND_STOREY, kind === 'street' ? 0.65 : 0.5, palette);
  addUpperStorey(p, centres, palette, rng);
}

function addGroundStorey(p: FacePainter, centres: number[], palette: FacadePalette, rng: Rng): void {
  const { kind } = p.face;
  if (kind === 'outer') {
    doorway(p, centres[Math.floor(rng() * centres.length)], palette);
    return;
  }
  for (const u of centres) shopfront(p, u, palette, rng);
}

function addUpperStorey(p: FacePainter, centres: number[], palette: FacadePalette, rng: Rng): void {
  const windowY = GROUND_STOREY + 0.75;
  const balconyAt = p.face.kind === 'street' ? Math.floor(rng() * centres.length) : -1;
  centres.forEach((u, i) => {
    if (i === balconyAt) jharokha(p, u, GROUND_STOREY + 0.55, palette);
    else jaliWindow(p, u, windowY, palette);
  });
}

function decorateAlley(p: FacePainter, centres: number[], palette: FacadePalette, rng: Rng): void {
  for (const u of centres) {
    if (rng() < 0.6) alleyWindow(p, u, GROUND_STOREY + 0.9, palette);
  }
  if (rng() < 0.4) doorway(p, pick(rng, centres), palette);
}
