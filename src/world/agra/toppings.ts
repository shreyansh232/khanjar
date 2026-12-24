// What people keep on their roofs: a summer sleeping room, a domed kiosk, a pigeon loft, a cloth awning over a rope
// bed; and on any of them water jars, chillies drying, mats and fuel. All solid things go through the kit.
import { Color, Matrix4 } from 'three';
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import type { BoxSpec } from '../fortLayout';
import { DYES } from '../props';
import { createRng, hashSeed, pick, range, type Rng } from '../rand';
import { chhatri } from '../roofs';
import { againstWall, UNIT_BOX, UNIT_GROUND, UNIT_PLANE, archPanel, pishtaq } from '../shapes';
import { STONE, type CityKit } from './cityKit';
import { bed, household } from './household';
import { archRow } from './parts';
import { divideTerrace } from './terraces';
import type { House, Rect, Side } from './types';

const ROOM = { w: 3.6, d: 3, h: 2.35 } as const;
const DOOR = archPanel(0.95, 1.35);
const DOOR_FRAME = againstWall(pishtaq(0.95, 1.35, 0.14, 0.07));

export function addTopping(kit: CityKit, h: House): void {
  const rng = createRng(hashSeed(`${h.id}:top`));
  if (h.topping === 'storey') return upperStorey(kit, h, rng);
  const corner = cornerOf(h, rng, h.topping === 'room' ? 2.12 : 1.4); // 2.12, not 2.1: a room's back wall must not share a plane with a neighbour's balcony
  if (h.topping === 'room') sleepingRoom(kit, h, corner, rng);
  else if (h.topping === 'kiosk') roofKiosk(kit, corner.x, h.h, corner.z, h.style === 'plaster');
  else if (h.topping === 'loft') pigeonLoft(kit, h, corner);
  else if (h.topping === 'awning') awning(kit, h, corner, rng);
  divideTerrace(kit, h, corner, h.topping === 'room' ? 2.8 : 2, createRng(hashSeed(`${h.id}:terrace`)));
  const busy = h.topping === 'bare' ? [] : [around(corner.x, corner.z, h.topping === 'room' ? 2.4 : 1.6)];
  household(kit, { x: h.x, z: h.z, w: h.w, d: h.d, y: h.h }, busy, createRng(hashSeed(`${h.id}:household`)));
}

const around = (x: number, z: number, room: number): Rect => [x - room, z - room, x + room, z + room];

/** A corner of the terrace, `inset` metres in from both edges (or the middle of a narrow wing). */
function cornerOf(h: House, rng: Rng, inset: number): { x: number; z: number } {
  const at = (centre: number, size: number): number => centre + (rng() < 0.5 ? -1 : 1) * Math.max(0, size / 2 - inset);
  return { x: at(h.x, h.w), z: at(h.z, h.d) };
}

/** Barsati: one room for the hot nights, with a door toward the middle of the roof and a flat top to stand on. */
function sleepingRoom(kit: CityKit, h: House, at: { x: number; z: number }, rng: Rng): void {
  const mat = h.style === 'sandstone' ? 'plaster' : h.style;
  const tone = pick(rng, ['#eadfca', '#e3cba0', '#dfc0a0']);
  kit.solid(cs(at.x, h.h, at.z, ROOM.w, ROOM.h, ROOM.d), mat, tone, { tag: 'terrace-room' });
  kit.skin(cs(at.x, h.h + ROOM.h - 0.12, at.z, ROOM.w + 0.5, 0.08, ROOM.d + 0.5), 'sandstone', STONE.buff);
  const toward = at.z > h.z ? -1 : 1;
  const front = place(at.x, h.h, at.z + (toward * ROOM.d) / 2, toward > 0 ? 0 : Math.PI);
  kit.deco((batch) => {
    batch.add('dark', DOOR, front.clone().multiply(place(0.4, 0.02, 0.012)));
    batch.add('sandstone', DOOR_FRAME, front.clone().multiply(place(0.4, 0, 0)), { color: colour(STONE.buff), worldUV: true });
    batch.add('dark', UNIT_BOX, front.clone().multiply(place(-1, 1.1, 0, 0, 0.45, 0.6, 0.02)));
    // The night air has to pass through: pierced openings in the other three walls.
    for (const [turn, half, width] of [[Math.PI, ROOM.d, ROOM.w], [Math.PI / 2, ROOM.w, ROOM.d], [-Math.PI / 2, ROOM.w, ROOM.d]] as const) {
      const wall = place(at.x, h.h, at.z, turn + (toward > 0 ? 0 : Math.PI)).multiply(place(0, 0, half / 2));
      for (const u of [-0.24, 0.24]) {
        batch.add('sandstone', UNIT_BOX, wall.clone().multiply(place(u * width, 0.86, 0, 0, 0.74, 0.92, 0.06)), { color: colour(STONE.buff), worldUV: true });
        batch.add('jali', UNIT_PLANE, wall.clone().multiply(place(u * width, 1.32, 0.036, 0, 0.56, 0.74)), { color: colour(STONE.cream) });
      }
    }
  });
}

/** Walk left clear between an upper storey and the edge of the roof, so whoever climbs up has somewhere to stand. */
const EDGE_WALK = 1.15;
/** Low enough to pull up onto from the terrace. */
const STOREY = 2.5;

/** A second floor over part of the terrace, added when the family grew: rooms on the long side, a lower stair-head beside. */
function upperStorey(kit: CityKit, h: House, rng: Rng): void {
  const alongX = h.w >= h.d;
  const [long, across] = alongX ? [h.w, h.d] : [h.d, h.w];
  const length = (long - EDGE_WALK * 2) * range(rng, 0.52, 0.66);
  const depth = Math.min(5.2, across - EDGE_WALK * 2);
  const end = rng() < 0.5 ? -1 : 1;
  const back = rng() < 0.5 ? -1 : 1;
  const u = end * (long / 2 - EDGE_WALK - length / 2);
  const v = back * (across / 2 - EDGE_WALK - depth / 2);
  const at = (a: number, b: number): [number, number] => (alongX ? [h.x + a, h.z + b] : [h.x + b, h.z + a]);
  const box = (a: number, b: number, sa: number, sb: number, y: number, top: number): BoxSpec => {
    const [x, z] = at(a, b);
    return alongX ? cs(x, y, z, sa, top, sb) : cs(x, y, z, sb, top, sa);
  };
  const [mat, tone] = h.style === 'sandstone' ? ['plaster', '#e6d0a8'] as const : [h.style, h.style === 'brick' ? '#e4b594' : pick(rng, ['#eadfca', '#e3cba0', '#dfc0a0'])] as const;
  kit.mass(box(u, v, length, depth, h.h, STOREY), mat, tone, 'terrace-storey');
  kit.skin(box(u, v, length + 0.24, depth + 0.24, h.h + STOREY - 0.18, 0.16), 'sandstone', STONE.buff); // just under the roof, never level with it
  const stair = u - end * (length / 2 + 0.8);
  kit.solid(box(stair, v, 1.6, Math.min(2.6, depth), h.h, 1.9), mat, tone, { tag: 'terrace-room', grime: 0.8 });
  // Doors to the open side of the terrace, windows to the street behind.
  const front: Side = alongX ? (back > 0 ? 's' : 'n') : back > 0 ? 'e' : 'w';
  const [mx, mz] = at(u, v);
  const line = (s: Side): number => ({ s: mz - depth / 2, n: mz + depth / 2, e: mx - depth / 2, w: mx + depth / 2 })[s];
  const middle = alongX ? mx : mz;
  const row = { from: middle - length / 2 + 0.2, to: middle + length / 2 - 0.2, color: tone, trim: STONE.buff, depth: 0.1 };
  archRow(kit, { ...row, side: front, line: line(front), y: h.h, bay: 1.9, open: 0.95, spring: 1.25, shade: ['door', 'interior', 'door'] });
  const rear: Side = ({ s: 'n', n: 's', e: 'w', w: 'e' } as const)[front];
  const window = { y: h.h + 0.85, bay: 2.1, open: 0.7, spring: 0.6, shade: ['screen', 'dark'] } as const;
  archRow(kit, { ...row, ...window, side: rear, line: line(rear) });
  const cross = alongX ? mz : mx;
  for (const s of [-1, 1]) {
    const side: Side = alongX ? (s < 0 ? 'e' : 'w') : s < 0 ? 's' : 'n';
    archRow(kit, { ...row, ...window, from: cross - depth / 2 + 0.2, to: cross + depth / 2 - 0.2, side, line: middle + (s * length) / 2 });
  }
  const [w, d] = alongX ? [length, depth] : [depth, length];
  household(kit, { x: mx, z: mz, w, d, y: h.h + STOREY }, [], rng);
  household(kit, { x: h.x, z: h.z, w: h.w, d: h.d, y: h.h }, [], rng);
}

/** A chhatri standing on `y`: deck and pillars are solid, the canopy is overhead. */
export function roofKiosk(kit: CityKit, x: number, y: number, z: number, marble: boolean, s = 1): void {
  kit.deco((batch) => chhatri(batch, place(x, y, z, 0, s, s, s), marble));
  kit.collide(cs(x, y, z, 1.7 * s, 0.18 * s, 1.7 * s), 'terrace-chhatri');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.collide(cs(x + sx * 0.65 * s, y, z + sz * 0.65 * s, 0.14 * s, 1.53 * s, 0.14 * s), 'terrace-chhatri');
}

function pigeonLoft(kit: CityKit, h: House, at: { x: number; z: number }): void {
  kit.solid(cs(at.x, h.h, at.z, 1.3, 1.9, 1.3), 'plaster', '#e9dcc0', { tag: 'terrace-loft' });
  kit.skin(cs(at.x, h.h + 1.9, at.z, 1.6, 0.1, 1.6), 'wood', '#8a6a4c');
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const [u, y] = [((i % 3) - 1) * 0.36, h.h + 0.5 + Math.floor(i / 3) * 0.45];
      kit.skin(cs(at.x + u, y, at.z + side * 0.65, 0.16, 0.2, 0.03), 'dark', '#ffffff');
      kit.skin(cs(at.x + side * 0.65, y, at.z + u, 0.03, 0.2, 0.16), 'dark', '#ffffff');
    }
    kit.skin(cs(at.x, h.h + 0.42, at.z + side * 0.75, 1.2, 0.04, 0.2), 'wood', '#9a7656');
  }
}

/** Faded cloth on four poles, slack in the middle, with a bed below. */
function awning(kit: CityKit, h: House, at: { x: number; z: number }, rng: Rng): void {
  const [w, d] = [2.6, 2.4];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.solid(cs(at.x + (sx * w) / 2, h.h, at.z + (sz * d) / 2, 0.08, 2.1 + sx * 0.12, 0.08), 'wood', '#8a6a4c', { tag: 'terrace-pole' });
  const cloth = pick(rng, DYES).clone().lerp(new Color('#e8d8b8'), 0.55);
  kit.deco((batch) => {
    for (const s of [-1, 1]) {
      const tilt = place(at.x + (s * w) / 4, h.h + 2.0 + s * 0.06, at.z, 0);
      tilt.multiply(new Matrix4().makeRotationZ(s * 0.13 + 0.05));
      batch.add('cloth', UNIT_GROUND, tilt.multiply(place(0, 0, 0, 0, w / 2 + 0.12, 1, d + 0.3)), { color: cloth });
    }
  });
  bed(kit, at.x, h.h, at.z, 'x', rng);
}
