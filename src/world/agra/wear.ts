// What feet, hooves, wheels and water do to open ground: pale paths where everyone walks, dark ruts where carts go, wet
// earth at a well or a trough, straw and dung under the animals. Soft patches of the bazaar's dust in other colours, two
// triangles each, laid flat on the ground: they stop nobody and cast no shadow.
import { CatmullRomCurve3, Color, Vector3 } from 'three';
import { place } from '../batch';
import type { Vec2 } from '../layout';
import { createRng, range, type Rng } from '../rand';
import { UNIT_GROUND } from '../shapes';
import { BEAST_SIZE, type BeastSpec } from './beasts';
import type { CityKit } from './cityKit';
import { bankHeight } from './river';
import type { Rect } from './types';

/** Laid over the tan of the dust itself, so above 1 is paler than the ground and below it darker. */
const LOOKS = {
  worn: new Color(1.6, 1.95, 2.5), churned: new Color(0.62, 0.52, 0.44), rut: new Color(0.36, 0.3, 0.25), wet: new Color(0.2, 0.16, 0.13), straw: new Color(1.7, 1.75, 1.05),
  dung: new Color(0.26, 0.2, 0.1), foot: new Color(0.12, 0.09, 0.07), ash: new Color(0.24, 0.26, 0.32), marble: new Color(1.75, 2.5, 4.1),
} as const;
export type Look = keyof typeof LOOKS;
/** Patches laid on one another for one mark: a single one hides a third of the ground at its middle and next to none at its rim. */
const LAYERS: Record<Look, number> = { worn: 2, churned: 2, rut: 2, wet: 3, straw: 1, dung: 2, foot: 2, ash: 3, marble: 2 };

const HEIGHT = 0.022;
/** Half the way between a cart's wheels, m. */
const TRACK = 0.72;
/** How far apart along a path its patches lie, and how far it strays from the straight line, m. */
const STRIDE = 2.6;
const STRAY = 0.6;

export type Way = readonly Vec2[];

/** One soft mark, `long` by `wide` metres. Left out on the sloping bank, which has its own colours. */
export function patch(kit: CityKit, look: Look, x: number, z: number, long: number, wide: number, yaw: number): void {
  for (let i = 0; i < LAYERS[look]; i++) {
    // Each layer is turned round and lies a little to one side, so that what they cover together is no plain oval.
    const [off, way] = [i ? wide * 0.3 : 0, x * 12.9 + z * 78.2 + i * 2.4];
    const [px, pz] = [x + Math.cos(way) * off, z + Math.sin(way) * off];
    if (Math.abs(bankHeight(px, pz)) > 0.05) continue;
    const at = place(px, HEIGHT, pz, yaw + i * Math.PI, wide * (1 - i * 0.12), 1, long * (1 - i * 0.12));
    kit.deco((batch) => batch.add('dust', UNIT_GROUND, at, { color: LOOKS[look] }));
  }
}

/** `count` patches of about `size` metres scattered over a piece of ground. */
export function scatter(kit: CityKit, look: Look, [x0, z0, x1, z1]: Rect, count: number, size: number, rng: Rng): void {
  for (let i = 0; i < count; i++) patch(kit, look, range(rng, x0, x1), range(rng, z0, z1), size * range(rng, 0.7, 1.4), size * range(rng, 0.45, 1), range(rng, 0, Math.PI));
}

/** Ground trodden pale along ways people take, a pace or two wide. */
export function trodden(kit: CityKit, ways: readonly Way[], rng: Rng): void {
  for (const way of ways) follow(way, STRIDE, rng, (at, yaw) => patch(kit, 'worn', ...at(range(rng, -0.4, 0.4)), range(rng, 3.4, 4.8), range(rng, 1.7, 3.3), yaw + range(rng, -0.16, 0.16)));
}

/** Pairs of lines cut by wheels, two carts to a way. They come and go: a wheel sinks in only where the ground was soft. */
export function ruts(kit: CityKit, ways: readonly Way[], rng: Rng): void {
  for (const way of [...ways, ...ways]) {
    let soft = false;
    follow(way, STRIDE * 0.7, rng, (at, yaw) => {
      soft = rng() < (soft ? 0.8 : 0.3);
      if (soft) for (const side of [-TRACK, TRACK]) patch(kit, 'rut', ...at(side), range(rng, 2.6, 3.8), range(rng, 0.34, 0.6), yaw + range(rng, -0.04, 0.04));
    });
  }
}

/** Calls `lay` every `stride` metres along a way, its corners rounded as feet round them, with the way's direction there and the place so many metres to its side. */
function follow(way: Way, stride: number, rng: Rng, lay: (at: (aside: number) => Vec2, yaw: number) => void): void {
  const curve = new CatmullRomCurve3(way.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal');
  const count = Math.max(1, Math.round(curve.getLength() / stride));
  let drift = range(rng, -STRAY, STRAY);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const { x: dx, z: dz } = curve.getTangentAt(t);
    const { x, z } = curve.getPointAt(t);
    drift = Math.max(-STRAY, Math.min(STRAY, drift + range(rng, -0.2, 0.2)));
    const aside = drift;
    lay((more) => [x + dz * (aside + more), z - dx * (aside + more)], Math.atan2(dx, dz));
  }
}

/** Slopped water all round something `halfX` by `halfZ` that is filled and drunk from. */
export function damp(kit: CityKit, x: number, z: number, halfX: number, halfZ: number): void {
  const rng = seeded(x, z);
  const count = Math.round(5 + Math.hypot(halfX, halfZ) * 2.4);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + range(rng, -0.25, 0.25);
    const out = range(rng, 0, 0.6);
    patch(kit, 'wet', x + Math.cos(a) * (halfX + out), z + Math.sin(a) * (halfZ + out), range(rng, 2.2, 3.6), range(rng, 1.5, 2.4), range(rng, 0, Math.PI));
  }
}

/** The dark rim where something heavy, `halfX` by `halfZ`, sits in the ground: hidden from the sky, and earth washed up against it. */
export function foot(kit: CityKit, x: number, z: number, halfX: number, halfZ: number): void {
  const rng = seeded(x, z);
  const count = Math.max(8, Math.round((Math.PI * (halfX + halfZ)) / 0.6));
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const along = Math.atan2(-Math.sin(a) * halfX, Math.cos(a) * halfZ);
    patch(kit, 'foot', x + Math.cos(a) * halfX, z + Math.sin(a) * halfZ, range(rng, 1.2, 1.6), range(rng, 0.7, 1.05), along);
  }
}

/** The same along the four sides of something square. */
export function footOfBox(kit: CityKit, x: number, z: number, halfX: number, halfZ: number): void {
  const rng = seeded(x, z);
  for (const [half, out, alongX] of [[halfX, halfZ, true], [halfZ, halfX, false]] as const) {
    const count = Math.ceil((half * 2) / 0.7);
    for (let i = 0; i <= count; i++) for (const side of [-out, out]) {
      const u = -half + (i / count) * half * 2;
      patch(kit, 'foot', x + (alongX ? u : side), z + (alongX ? side : u), range(rng, 1.2, 1.7), range(rng, 0.7, 1.05), alongX ? Math.PI / 2 : 0);
    }
  }
}

/** Litter where an animal stands all morning. */
export function litter(kit: CityKit, { kind, x, z }: BeastSpec): void {
  const rng = seeded(x, z);
  const r = BEAST_SIZE[kind][0] * 1.4;
  scatter(kit, 'straw', [x - r, z - r, x + r, z + r], 5, 1.1, rng);
  scatter(kit, 'dung', [x - r * 1.3, z - r * 1.3, x + r * 1.3, z + r * 1.3], 3, 0.42, rng);
}

const seeded = (x: number, z: number): Rng => createRng(Math.abs(Math.round(x * 31 + z * 17)) + 1);
