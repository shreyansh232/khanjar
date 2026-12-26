// What makes a lane lived in: the well under its pipal and the small shrine at the root, washing on ropes between the
// houses, and by the walls whatever will not fit indoors. Placed after everything else, and only where nobody walks.
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import type { Vec2 } from '../layout';
import { DYES, basket, hangingCloth, pot } from '../props';
import { createRng, hashSeed, pick, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER } from '../shapes';
import { STONE, type CityKit } from './cityKit';
import { AGRA_HOUSES, DISTRICTS } from './districts';
import { COURT_BALES, PIPAL, WELL } from './mohalla';
import { bales } from './nakhasGoods';
import { pitch, treeSeat } from './square';
import type { TreeSpec } from './trees';
import { OUTWARD, footprint, type House, type Rect, type Side } from './types';
import { ruts, trodden } from './wear';
import { trough, well } from './yard';

export const LANE_PIPAL: TreeSpec = { species: 'pipal', x: PIPAL[0], z: PIPAL[1], h: 12 };

/** Ropes from wall to wall: two points and a height out of a tall man's reach. */
const ROPES: readonly (readonly [from: Vec2, to: Vec2, y: number])[] = [
  [[-3, -50], [3, -50], 4.5], [[21, -50], [23.2, -50], 4.2], [[21, -53.4], [23.2, -53.4], 4.4], [[23.4, -66.4], [25.6, -66.4], 4.4], [[10.5, -68.6], [12.5, -68.6], 4.4],
  [[-47.4, -51], [-44, -51], 4.3], [[-47.4, -57], [-44, -57], 4.6], [[-24.4, -50], [-22.2, -50], 4.4], [[-46.2, -81.6], [-44, -81.6], 4.4], [[-46.2, -90], [-44, -90], 4.6],
  // Over the ways into the yards of the north row.
  [[-40.2, 47.4], [-38, 47.4], 4.4], [[10.4, 131.6], [12.6, 131.6], 4.4], [[-12.8, 131], [-10.5, 131], 4.6], [[-45.6, 130.6], [-43.4, 130.6], 4.4],
  [[-85.4, 131.4], [-83, 131.4], 4.5], [[-137.4, 129.4], [-135, 129.4], 4.4],
];

/** Small traders with their backs to the mosque wall: rosaries and books, scent, sweets, brass. [x, z, wide, deep]. */
const WALL_TRADERS: readonly (readonly [number, number, number, number])[] = [
  [-12, 60.9, 2.6, 1.7], [-20.5, 60.9, 2.4, 1.7], [-33, 60.8, 2.8, 1.8], [-44, 60.9, 2.4, 1.7], [-6, 119.2, 2.6, 1.8], [-24, 119.2, 2.4, 1.8], [-42.5, 119.2, 2.8, 1.8],
];

/** Quarters whose streets are beaten earth: feet wear them pale, and where carts pass they are rutted as well. */
const EARTHEN: Record<string, { readonly carts: boolean }> = { mohalla: { carts: false }, northside: { carts: true }, garden: { carts: false }, fields: { carts: true } };

/** Kinds of thing kept by a wall, all within half a metre of it. */
const KEPT = ['jars', 'firewood', 'baskets', 'bed', 'fuel'] as const;
const REACH = 0.5;
/** Clear width kept either side of a line people walk. */
const WALKWAY = 1.15;
/** Room left to the house across: less and the path finder cannot get a man past, m. */
const PASSAGE = 1;

export function addLanes(kit: CityKit): void {
  well(kit, WELL);
  trough(kit, WELL[0] - 4.4, WELL[1] + 2.6, 'z', 2.6);
  treeSeat(kit, ...PIPAL);
  shrine(kit, PIPAL[0] - 2.6, PIPAL[1] - 0.4);
  for (const [from, to, y] of ROPES) rope(kit, from, to, y);
  const cotton = createRng(1663);
  for (const [x, z, abreast, layers] of COURT_BALES) bales(kit, x, z, [abreast, 1], layers, cotton);
  const rng = createRng(1662);
  WALL_TRADERS.forEach(([x, z, w, d], i) => pitch(kit, x, z, w, d, i * 5 + 1, rng));
  for (const { id, paths } of DISTRICTS) {
    if (!EARTHEN[id]) continue;
    trodden(kit, paths, rng);
    if (EARTHEN[id].carts) ruts(kit, paths, rng);
  }
  for (const h of AGRA_HOUSES) for (const side of ['n', 's', 'e', 'w'] as const) byTheWall(kit, h, side);
}

/** A vermilion stone in a niche a metre high, with its lamp, marigolds and a small flag. */
function shrine(kit: CityKit, x: number, z: number): void {
  kit.solid(cs(x, 0, z, 1.3, 0.3, 1.3), 'sandstone', STONE.buff, { tag: 'shrine' });
  kit.solid(cs(x, 0.3, z, 0.9, 1, 0.9), 'plaster', '#f0e2c4', { tag: 'shrine' });
  kit.skin(cs(x, 0.42, z + 0.44, 0.5, 0.62, 0.04), 'interior', '#ffffff');
  kit.skin(cs(x, 0.42, z + 0.48, 0.2, 0.34, 0.1), 'plain', '#c2411f', { round: true });
  kit.deco((batch) => {
    for (const [w, y] of [[0.72, 1.3], [0.52, 1.5], [0.32, 1.7]] as const) batch.add('plaster', UNIT_BOX, place(x, y, z, 0, w, 0.22, w), { color: colour('#ead7b2') });
    batch.add('wood', UNIT_CYLINDER, place(x + 0.5, 0.3, z - 0.4, 0, 0.04, 2.9, 0.04), { color: colour('#8d7253') });
    hangingCloth(batch, place(x + 0.76, 0, z - 0.4), 0, 3.15, 0, 0.5, 0.34, 0, colour('#e2761f'));
    for (let i = 0; i < 7; i++) batch.add('plain', UNIT_CYLINDER, place(x - 0.42 + i * 0.14, 0.3, z + 0.56, i, 0.1, 0.06, 0.1), { color: colour(i % 2 ? '#e79a24' : '#d8641c') });
  });
}

/** A rope and the family's washing, long lengths first. */
function rope(kit: CityKit, [ax, az]: Vec2, [bx, bz]: Vec2, y: number): void {
  const rng = createRng(hashSeed(`${ax}:${az}`));
  const length = Math.hypot(bx - ax, bz - az);
  const base = place((ax + bx) / 2, 0, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax));
  kit.deco((batch) => {
    batch.add('plain', UNIT_BOX, base.clone().multiply(place(0, y, 0, 0, length, 0.02, 0.02)), { color: colour('#8a7658') });
    for (let u = -length / 2 + 0.45; u < length / 2 - 0.3;) {
      const w = range(rng, 0.5, 1);
      const color = rng() < 0.35 ? colour('#e9e0cc') : pick(rng, DYES).clone().lerp(colour('#e8d8b8'), range(rng, 0.15, 0.5));
      hangingCloth(batch, base, u, y, 0, w, range(rng, 0.9, 1.7), range(rng, -0.08, 0.08), color);
      u += w + range(rng, 0.12, 0.4);
    }
  });
}

/** Something kept at one end of a wall, if there is room for it that nobody needs. */
function byTheWall(kit: CityKit, h: House, side: Side): void {
  const rng = createRng(hashSeed(`${h.id}:${side}:kept`));
  if (h.own?.includes(side) || rng() < 0.4) return;
  const [x0, z0, x1, z1] = footprint(h);
  const out = OUTWARD[side];
  const end = (rng() < 0.5 ? -1 : 1) * 1.1;
  const at = (lo: number, hi: number): number => (end < 0 ? lo - end : hi - end);
  const [x, z] = out.x !== 0 ? [(out.x > 0 ? x1 : x0) + out.x * REACH, at(z0, z1)] : [at(x0, x1), (out.z > 0 ? z1 : z0) + out.z * REACH];
  const [halfX, halfZ] = out.x !== 0 ? [0.42, 0.8] : [0.8, 0.42];
  const taken: Rect = [x - halfX, z - halfZ, x + halfX, z + halfZ];
  if (!vacant(kit, taken) || narrows(h, taken, out)) return;
  keep(kit, pick(rng, KEPT), x, z, Math.atan2(out.x, out.z), [halfX, halfZ], rng);
}

/** Whether another house stands within a passage's width of `[x0, z0, x1, z1]`, on the side away from `own`. */
function narrows(own: House, [x0, z0, x1, z1]: Rect, out: { x: number; z: number }): boolean {
  const [dx, dz] = [out.x * PASSAGE, out.z * PASSAGE];
  return AGRA_HOUSES.some((h) => {
    const [a, b, c, d] = footprint(h);
    return h !== own && c > x0 + dx && a < x1 + dx && d > z0 + dz && b < z1 + dz;
  });
}

/** True when nothing stands in `r` and no path or gathering needs it. */
export function vacant(kit: CityKit, r: Rect): boolean {
  const hits = (x0: number, z0: number, x1: number, z1: number): boolean => x1 > r[0] && x0 < r[2] && z1 > r[1] && z0 < r[3];
  if (AGRA_HOUSES.some((h) => hits(...footprint(h)))) return false;
  if (kit.pieces.some(({ box, hit }) => hit !== 'none' && box[1] < 2 && hits(box[0], box[2], box[3], box[5]))) return false;
  const middle: Vec2 = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
  const reach = Math.max(r[2] - r[0], r[3] - r[1]) / 2;
  return DISTRICTS.every((d) => d.paths.every((path) => path.every((b, i) => i === 0 || offLine(middle, path[i - 1], b) > WALKWAY + reach * 0.6))
    && d.gatherings.every((g) => Math.hypot(g.at[0] - middle[0], g.at[1] - middle[1]) > g.radius + 1.3)
    && d.rounds.every(({ points }) => points.every((b, i) => i === 0 || offLine(middle, points[i - 1], b) > WALKWAY + reach * 0.6)));
}

/** Distance (m) from a place to the nearest way that people walk. */
export function fromWays(at: Vec2): number {
  return Math.min(...DISTRICTS.flatMap((d) => d.paths.flatMap((path) => path.slice(1).map((b, i) => offLine(at, path[i], b)))));
}

function offLine([x, z]: Vec2, [ax, az]: Vec2, [bx, bz]: Vec2): number {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

/** Draws one of the kept things in the wall's frame (+Z away from the wall) and makes it solid. */
function keep(kit: CityKit, what: (typeof KEPT)[number], x: number, z: number, yaw: number, [halfX, halfZ]: Vec2, rng: Rng): void {
  const base = place(x, 0, z, yaw);
  const tall = { jars: 0.6, firewood: 0.95, baskets: 0.4, bed: 1.2, fuel: 0.8 }[what];
  kit.collide(cs(x, 0, z, halfX * 1.7, tall, halfZ * 1.7), 'kept');
  kit.deco((batch) => {
    if (what === 'jars') for (const [u, v, s] of [[-0.45, -0.1, 0.62], [0, -0.14, 0.5], [0.42, -0.06, 0.56], [0.12, 0.24, 0.34]] as const) pot(batch, base, u, 0, v, s, rng);
    else if (what === 'baskets') for (const u of [-0.45, 0, 0.45]) basket(batch, base, u, 0, range(rng, -0.12, 0.12), rng);
    else if (what === 'firewood') {
      for (let i = 0; i < 22; i++) {
        const [row, col] = [Math.floor(i / 6), i % 6];
        const log = base.clone().multiply(place(range(rng, -0.05, 0.05), 0.1 + row * 0.2, -0.32 + col * 0.12, Math.PI / 2 + range(rng, -0.08, 0.08), 0.13, 0.13, range(rng, 1.1, 1.5)));
        batch.add('bark', UNIT_BOX, log, { color: colour(pick(rng, ['#9a8069', '#86705c', '#a68d74'])) });
      }
    } else if (what === 'fuel') {
      // Cakes of dung and straw, stacked like plates to dry: every household's fuel.
      for (let i = 0; i < 24; i++) batch.add('dirt', UNIT_CYLINDER, base.clone().multiply(place(-0.45 + (i % 3) * 0.42, Math.floor(i / 3) * 0.095, range(rng, -0.05, 0.05), i, 0.4, 0.085, 0.4)), { color: colour(pick(rng, ['#8c7350', '#7d6646', '#9a815b'])) });
    } else {
      // A rope bed stood on its side against the wall for the day.
      const lean = base.clone().multiply(place(0, 0.06, -0.24, 0));
      for (const y of [0, 0.98]) batch.add('wood', UNIT_BOX, lean.clone().multiply(place(0, y, y * -0.12, 0, 1.6, 0.07, 0.07)), { color: colour('#a98a68') });
      for (const u of [-0.78, 0.78]) batch.add('wood', UNIT_BOX, lean.clone().multiply(place(u, -0.06, -0.06, 0, 0.09, 1.16, 0.09)), { color: colour('#8a6a4c') });
      batch.add('sacking', UNIT_BOX, lean.clone().multiply(place(0, 0.06, -0.05, 0, 1.48, 0.9, 0.02)), { color: colour('#cdb48a') });
    }
  });
}
