// Tents as Mughal armies and caravans pitched them: ridge tents on two poles with their guy ropes, and the shamiana, a
// flat canopy on tall poles behind walls of dyed cloth. Cloth over poles, but a body meets it as something solid.
import { BufferAttribute, BufferGeometry, Color, Matrix4 } from 'three';
import { place, type Batcher } from '../batch';
import { colour, cs } from '../fortKit';
import { DYES } from '../props';
import { pick, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_GROUND, UNIT_PLANE, UNIT_SPHERE } from '../shapes';
import type { CityKit } from './cityKit';

const CANVAS = ['#e6d8b8', '#dccaa2', '#efe4cb', '#c9a27a'];
const POLE = '#8f6f50';

/** Two slopes and two gables, ridge along z, one unit each way, standing on y = 0. */
const RIDGE = flat([
  [-0.5, 0, 0.5], [-0.5, 0, -0.5], [0, 1, -0.5], [-0.5, 0, 0.5], [0, 1, -0.5], [0, 1, 0.5],
  [0.5, 0, -0.5], [0.5, 0, 0.5], [0, 1, 0.5], [0.5, 0, -0.5], [0, 1, 0.5], [0, 1, -0.5],
  [-0.5, 0, 0.47], [0.5, 0, 0.47], [0, 1, 0.47], [0.5, 0, -0.47], [-0.5, 0, -0.47], [0, 1, -0.47],
]);

function flat(points: readonly (readonly [number, number, number])[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points.flat()), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export interface Tent {
  readonly x: number;
  readonly z: number;
  readonly wide: number;
  readonly long: number;
  readonly high: number;
  /** Which way its ridge runs, and the end its door faces. */
  readonly along: 'x' | 'z';
  readonly door: 1 | -1;
}

/** A ridge tent with its door flap tied back. Solid in two steps, so it can be scrambled over but not through. */
export function ridgeTent(kit: CityKit, t: Tent, rng: Rng): void {
  const cloth = colour(pick(rng, CANVAS));
  const band = pick(rng, DYES).clone().lerp(new Color('#d9c39a'), 0.25);
  const across = (w: number, l: number, y: number, h: number): void => kit.collide(t.along === 'z' ? cs(t.x, y, t.z, w, h, l) : cs(t.x, y, t.z, l, h, w), 'tent');
  across(t.wide * 0.82, t.long * 0.98, 0, t.high * 0.36);
  across(t.wide * 0.4, t.long * 0.98, t.high * 0.36, t.high * 0.36);
  const base = place(t.x, 0, t.z, (t.along === 'x' ? Math.PI / 2 : 0) + (t.door < 0 ? Math.PI : 0));
  const slope = Math.atan2(t.wide / 2, t.high);
  kit.deco((batch) => {
    batch.add('cloth', RIDGE, base.clone().multiply(place(0, 0, 0, 0, t.wide, t.high, t.long)), { color: cloth });
    batch.add('dark', RIDGE, base.clone().multiply(place(0, 0, t.long / 2 + 0.01, 0, t.wide * 0.34, t.high * 0.72, 0.02)));
    for (const s of [-1, 1]) {
      batch.add('cloth', UNIT_BOX, base.clone().multiply(place(s * t.wide * 0.27, 0.02, t.long / 2 + 0.05, s * 0.5, t.wide * 0.16, t.high * 0.42, 0.03)), { color: band });
      batch.add('wood', UNIT_BOX, base.clone().multiply(place(0, 0, s * (t.long / 2 + 0.03), 0, 0.09, t.high + 0.3, 0.09)), { color: colour(POLE) });
      batch.add('brass', UNIT_SPHERE, base.clone().multiply(place(0, t.high + 0.36, s * (t.long / 2 + 0.03), 0, 0.16, 0.2, 0.16)));
      // The dyed border along each eave, lying on the slope.
      const eave = base.clone().multiply(place(s * (t.wide / 2 - 0.13), 0.24, 0)).multiply(new Matrix4().makeRotationZ(s * slope));
      batch.add('cloth', UNIT_BOX, eave.multiply(place(s * 0.02, -0.16, 0, 0, 0.02, 0.34, t.long + 0.02)), { color: band });
    }
    for (const s of [-1, 1]) for (const e of [-0.42, 0, 0.42]) guyRope(batch, base, s * t.wide * 0.4, t.high * 0.2, e * t.long, s * (t.wide / 2 + 0.75));
  });
}

/** Rope from the eave down to its peg, drawn as one thin leaning stick. */
function guyRope(batch: Batcher, base: Matrix4, x: number, y: number, z: number, peg: number): void {
  const [dx, length] = [peg - x, Math.hypot(peg - x, y)];
  const rope = base.clone().multiply(place(peg, 0, z)).multiply(new Matrix4().makeRotationZ(Math.atan2(dx, y)));
  batch.add('plain', UNIT_BOX, rope.multiply(place(0, 0, 0, 0, 0.025, length, 0.025)), { color: colour('#a08a64') });
  batch.add('wood', UNIT_BOX, base.clone().multiply(place(peg, 0, z, 0, 0.06, 0.16, 0.06)), { color: colour('#7a5c40') });
}

/** A canopy w by d on tall poles, its back and sides walled with panels of printed cloth. Open toward `front`. */
export function shamiana(kit: CityKit, x: number, z: number, w: number, d: number, h: number, front: 1 | -1, rng: Rng): void {
  const cloth = pick(rng, DYES).clone().lerp(new Color('#d9b48a'), 0.2);
  const panel = pick(rng, DYES).clone().lerp(new Color('#e8d8b8'), 0.35);
  const back = z - (front * d) / 2;
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) {
    if (sx === 0 && sz === front) continue;
    kit.solid(cs(x + (sx * w) / 2, 0, z + (sz * d) / 2, 0.1, h, 0.1), 'wood', POLE, { tag: 'pole' });
  }
  kit.collide(cs(x, 0, back, w, 1.9, 0.12), 'screen');
  for (const s of [-1, 1]) kit.collide(cs(x + (s * w) / 2, 0, z - front * d * 0.18, 0.12, 1.9, d * 0.64), 'screen');
  kit.deco((batch) => {
    for (const s of [-1, 1]) {
      const half = place(x, h + 0.16, z + (s * d) / 4).multiply(new Matrix4().makeRotationX(s * 0.12));
      batch.add('cloth', UNIT_GROUND, half.multiply(place(0, 0, 0, 0, w + 0.3, 1, d / 2 + 0.12)), { color: cloth });
      // A scalloped edge, cut as small hanging tongues.
      for (let u = -w / 2 + 0.2; u < w / 2; u += 0.4) batch.add('cloth', UNIT_PLANE, place(x + u, h - 0.12, z + s * (d / 2 + 0.1), s > 0 ? 0 : Math.PI, 0.34, range(rng, 0.28, 0.34), 1), { color: panel });
    }
    screen(batch, x - w / 2, back, x + w / 2, back, panel, cloth);
    for (const s of [-1, 1]) screen(batch, x + (s * w) / 2, back, x + (s * w) / 2, back + front * d * 0.64, panel, cloth);
  });
}

/** One length of cloth wall: panels between battens, each with its darker border. */
function screen(batch: Batcher, ax: number, az: number, bx: number, bz: number, panel: Color, border: Color): void {
  const length = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.round(length / 1.1));
  const base = place(ax, 0, az, Math.atan2(-(bz - az), bx - ax));
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) * length) / n;
    batch.add('cloth', UNIT_BOX, base.clone().multiply(place(u, 0.03, 0, 0, length / n, 1.87, 0.03)), { color: border });
    batch.add('cloth', UNIT_BOX, base.clone().multiply(place(u, 0.25, 0, 0, length / n - 0.3, 1.4, 0.05)), { color: panel });
    batch.add('wood', UNIT_BOX, base.clone().multiply(place(u - length / n / 2, 0, 0, 0, 0.05, 1.95, 0.07)), { color: colour(POLE) });
  }
}
