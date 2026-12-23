// The houses of the new quarters. Same bones as the bazaar's (solid mass, sunshade, string courses, parapet) but
// lived in rather than traded from: a door on a stone step, few and high windows below, balconies above, a mended wall.
import { Color } from 'three';
import { place, type Batcher } from '../batch';
import {
  GROUND_STOREY, alleyWindow, doorway, jaliWindow, jharokha, shopfront, type FacadePalette,
} from '../facade';
import { FacePainter } from '../faces';
import { SILL_Y, bayCentres, ledgeFace } from '../ledgeFace';
import type { MaterialKey } from '../materials';
import { createRng, hashSeed, pick, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_GROUND } from '../shapes';
import { drawHandholds, STONE, tint, type CityKit } from './cityKit';
import { AGRA_HOUSES, DISTRICTS } from './districts';
import { passageRoom } from './haveli';
import { houseFaces, type OpenSide } from './houseFaces';
import { drawParapet } from './parapets';
import { addTopping } from './toppings';
import { type House } from './types';

const LIME = ['#efe2c6', '#e8cf9d', '#e3bf9a', '#eee6d4', '#d9c39a', '#e6d3b4'];
const BRICK = ['#e8b896', '#dca684', '#edc6a6'];
const RED = ['#b2593b', '#a84f35', '#bd6a49'];
const BUFF = ['#dcb48a', '#e2c29a', '#cfa076'];
const DOORS = ['#7b5a3e', '#5f4a3a', '#50626a', '#4f6a55', '#7a4a32'];

export function addHouses(kit: CityKit): void {
  for (const h of AGRA_HOUSES) {
    addTopping(kit, h);
    kit.deco((batch) => drawHouse(batch, h));
  }
  for (const v of DISTRICTS.flatMap((d) => d.havelis)) {
    const box = passageRoom(v);
    kit.mass(box, v.style === 'brick' ? 'brick' : v.style, v.style === 'sandstone' ? RED[0] : LIME[0], `${v.id}-gate`);
    const [x0, y0, z0, x1, , z1] = box;
    // The beam that carries the room, showing under it at both ends of the passage.
    for (const [a, b] of [[z0, z0 + 0.35], [z1 - 0.35, z1]]) kit.skin([x0 + 0.02, y0 - 0.3, a, x1 - 0.02, y0, b], 'wood', '#8a6a4c');
  }
}

export function paletteOf(h: House, rng: Rng): FacadePalette {
  const jitter = (options: readonly string[]): Color => tint(pick(rng, options), range(rng, 0.93, 1.05));
  const wood = jitter(DOORS);
  if (h.style === 'sandstone') return { bodyKey: 'sandstone', body: jitter(RED), trim: jitter(BUFF), wood };
  if (h.style === 'brick') return { bodyKey: 'brick', body: jitter(BRICK), trim: jitter(BUFF), wood };
  return { bodyKey: 'plaster', body: jitter(LIME), trim: rng() < 0.45 ? jitter(RED) : jitter(BUFF), wood };
}

function drawHouse(batch: Batcher, h: House): void {
  // Wings of one house share its colours.
  const family = h.id.startsWith('hv-') ? h.id.slice(0, h.id.lastIndexOf('-')) : h.id;
  const palette = paletteOf(h, createRng(hashSeed(family)));
  const rng = createRng(hashSeed(`${h.id}:walls`));
  batch.add(palette.bodyKey, UNIT_BOX, place(h.x, 0, h.z, 0, h.w, h.h - 0.02, h.d), { color: palette.body, worldUV: true, grime: 1 });
  const roof = tint('#cfae86', range(rng, 0.88, 1.05));
  batch.add('plaster', UNIT_GROUND, place(h.x, h.h, h.z, 0, h.w, 1, h.d), { color: roof, worldUV: true });
  drawParapet(batch, h, palette.trim, rng);
  for (const face of houseFaces(h)) drawSide(new FacePainter(batch, face), face, h, palette, rng);
}

function drawSide(p: FacePainter, face: OpenSide, h: House, palette: FacadePalette, rng: Rng): void {
  const { width, kind } = face;
  p.box('sandstone', 0, 0, 0, [width + 0.02, range(rng, 0.3, 0.6), 0.06], palette.trim.clone().multiplyScalar(0.75));
  p.box('sandstone', 0, h.h - 0.42, 0, [width + 0.12, 0.3, 0.1], palette.trim);
  patches(p, h, palette, rng);
  const centres = bayCentres(width);
  if (kind === 'alley') {
    for (const u of centres) if (rng() < 0.5) alleyWindow(p, u, GROUND_STOREY + range(rng, 0.2, 1.4), palette);
    drainSpout(p, range(rng, -width / 2 + 0.6, width / 2 - 0.6), h.h, palette);
    return;
  }
  const ledges = ledgeFace(face.building, face.normal, width, kind as 'street' | 'lane');
  drawHandholds(p, ledges, palette);
  const shops = h.shops.includes(face.side);
  if (shops) for (const u of centres) shopfront(p, u, palette, rng);
  else dwelling(p, centres, palette, rng);
  for (const u of centres) {
    if (u === ledges.balconyU) jharokha(p, u, GROUND_STOREY + 0.55, palette);
    else if (rng() < (shops ? 0.85 : 0.6)) jaliWindow(p, u, SILL_Y, palette);
  }
}

/** A family's street front: one door on its step, a lamp niche beside it, and slits too high to look in at. */
function dwelling(p: FacePainter, centres: number[], palette: FacadePalette, rng: Rng): void {
  const door = pick(rng, centres);
  for (const u of centres) {
    if (u === door) {
      doorway(p, u, palette);
      p.box('sandstone', u, 0, 0, [1.7, 0.16, 0.5], palette.trim);
      p.box('dark', u + 1.05, 1.15, 0, [0.22, 0.32, 0.01], tint('#ffffff', 1));
      p.box('sandstone', u + 1.05, 1.08, 0, [0.34, 0.07, 0.08], palette.trim);
    } else if (rng() < 0.45) {
      alleyWindow(p, u, range(rng, 1.7, 2.1), palette);
    } else if (rng() < 0.5) {
      // A bench of brick against the wall, where the household sits at evening.
      p.box('brick', u, 0, 0, [range(rng, 1.4, 2.2), 0.42, 0.45], tint('#e6cdb6', 0.95));
    }
  }
}

/** Where the lime has fallen the brick shows; where it was mended the colour never matched. */
function patches(p: FacePainter, h: House, palette: FacadePalette, rng: Rng): void {
  if (palette.bodyKey === 'sandstone') return;
  const key: MaterialKey = palette.bodyKey === 'plaster' ? 'brick' : 'plaster';
  const count = Math.round(p.face.width / 5);
  for (let i = 0; i < count; i++) {
    const w = range(rng, 0.5, 1.5);
    const u = range(rng, -p.face.width / 2 + w, p.face.width / 2 - w);
    const y = rng() < 0.6 ? 0 : range(rng, 0.8, h.h - 2.4);
    for (let k = 0; k < 3; k++) {
      const [sw, sh] = [w * range(rng, 0.35, 0.8), range(rng, 0.25, 0.8)];
      p.box(key, u + range(rng, -w / 3, w / 3), y + range(rng, 0, 0.7), 0, [sw, sh, 0.012 + k * 0.004], tint(key === 'brick' ? '#e8d2c2' : STONE.lime, range(rng, 0.85, 1)));
    }
  }
}

/** Roofs shed the rains through a stone spout. */
function drainSpout(p: FacePainter, u: number, top: number, palette: FacadePalette): void {
  p.box('sandstone', u, top - 0.2, 0, [0.16, 0.12, 0.55], palette.trim);
}

