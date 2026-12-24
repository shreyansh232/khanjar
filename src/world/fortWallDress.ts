// Breaks up the long curtain and inner-wall faces: blind arched niches along the foot, buttresses and
// arrow loops on the faces nobody climbs, torches, drain spouts and banners. Runs last, so it can see which
// stretches are already taken by buildings, stairs and props and leave those alone.
import { Color, Vector3 } from 'three';
import { FacePainter, type Face } from './faces';
import { banner } from './fortDetail';
import { cs, type Kit } from './fortKit';
import { RAMPART, WALLS, type WallSpec } from './fortLayout';
import { againstWall, archPanel, pishtaq } from './shapes';

const BUFF = new Color('#e0bd92');
const NICHE_DARK = new Color('#3a2a22');
const GLOW = new Color(1, 1, 1);
const NICHE = { w: 1.7, spring: 1.2, border: 0.16, pitch: 3.6 };
const NICHE_FRAME = againstWall(pishtaq(NICHE.w, NICHE.spring, NICHE.border, 0.14));
const NICHE_HOLE = archPanel(NICHE.w, NICHE.spring);
const NORMALS = [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }];

/** A wall face in the facade frame (u along it, out away from it). */
export function faceOf(w: WallSpec, nx: number, nz: number, width: number): Face {
  return {
    building: w,
    origin: new Vector3(w.x + (nx * w.w) / 2, 0, w.z + (nz * w.d) / 2),
    normal: new Vector3(nx, 0, nz),
    along: new Vector3(nz, 0, -nx),
    width,
    kind: 'lane',
  };
}

export function dressWalls(kit: Kit): void {
  const solids = kit.pieces.filter((p) => p.hit !== 'none').map((p) => p.box);
  const taken = (x: number, z: number, y0: number, y1: number): boolean =>
    solids.some((b) => x > b[0] - 0.6 && x < b[3] + 0.6 && z > b[2] - 0.6 && z < b[5] + 0.6 && b[4] > y0 && b[1] < y1);
  for (const w of WALLS) {
    const alongX = w.w > w.d;
    const width = alongX ? w.w : w.d;
    for (const n of NORMALS) {
      if ((n.x !== 0) === alongX) continue;
      const climb = w.climbable.some((c) => c.x === n.x && c.z === n.z);
      dressFace(kit, w, n, width, alongX, climb, taken);
    }
  }
}

function dressFace(
  kit: Kit, w: WallSpec, n: { x: number; z: number }, width: number, alongX: boolean, climb: boolean,
  taken: (x: number, z: number, y0: number, y1: number) => boolean,
): void {
  const face = faceOf(w, n.x, n.z, width);
  const at = (u: number, out: number): [number, number] => [face.origin.x + face.along.x * u + n.x * out, face.origin.z + face.along.z * u + n.z * out];
  const centre = alongX ? w.x : w.z;
  const sign = alongX ? face.along.x : face.along.z;
  const gapU = w.gaps.map((g) => [(g.from - centre) * sign, (g.to - centre) * sign].sort((a, b) => a - b));
  const free = (u: number, y0: number, y1: number): boolean => {
    if (gapU.some(([a, b]) => u > a - 1.8 && u < b + 1.8)) return false;
    const [x, z] = at(u, 0.7);
    return !taken(x, z, y0, y1);
  };
  const runs: Array<[number, number]> = [];
  let start: number | null = null;
  for (let u = -width / 2 + 1.5; u <= width / 2 - 1.5; u += 0.4) {
    const ok = free(u, 0, 3.2);
    if (ok && start === null) start = u;
    if ((!ok || u > width / 2 - 1.9) && start !== null) {
      runs.push([start, u]);
      start = null;
    }
  }
  const niches: number[] = [];
  for (const [a, b] of runs) {
    const count = Math.floor((b - a + 1.2) / NICHE.pitch);
    for (let i = 0; i < count; i++) niches.push((a + b) / 2 + (i - (count - 1) / 2) * NICHE.pitch);
  }
  kit.deco((batch) => {
    const p = new FacePainter(batch, face);
    for (const u of niches) {
      p.add('dark', NICHE_HOLE, { u, y: 0.52, out: 0.01 }, NICHE_DARK);
      p.add('sandstone', NICHE_FRAME, { u, y: 0.5, out: 0 }, BUFF, true);
      p.box('sandstone', u, 0.5, 0, [NICHE.w + 0.6, 0.12, 0.3], BUFF); // sill
    }
  });
  for (const u of niches) lampBetween(kit, at, u + NICHE.pitch / 2, niches);
  if (climb) return;
  niches.forEach((u, i) => {
    const mid = u + NICHE.pitch / 2;
    if (niches.includes(u + NICHE.pitch) && free(mid, 0, RAMPART)) buttress(kit, at, face, mid);
    if (i % 2 === 0 && free(u, 6, 12)) {
      const [x, z] = at(u, 0);
      banner(kit, x, 7.4, z, n.x, n.z, 1.2, 3.6, i % 4 ? '#a3302a' : '#2c4a7a');
    }
  });
  loops(kit, at, n, width, free);
}

/** A torch on a bracket between two niches. */
function lampBetween(kit: Kit, at: (u: number, out: number) => [number, number], u: number, niches: number[]): void {
  if (!niches.some((m) => Math.abs(m - (u + NICHE.pitch / 2)) < 0.01)) return;
  const [x, z] = at(u, 0.2);
  kit.skin(cs(x, 2.3, z, 0.12, 0.06, 0.12), 'brass', GLOW);
  kit.skin(cs(x, 2.36, z, 0.1, 0.03, 0.1), 'glow', GLOW);
  kit.flame(x, 2.37, z, 0.38);
}

/** A squat buttress rising the full height of a face that nobody climbs. */
function buttress(kit: Kit, at: (u: number, out: number) => [number, number], face: Face, u: number): void {
  const [x, z] = at(u, 0.3);
  const n = face.normal;
  kit.solid(cs(x, 0, z, n.x ? 0.6 : 0.9, RAMPART - 0.8, n.x ? 0.9 : 0.6), 'sandstone', '#b05a3c', { tag: 'fort-buttress', grime: 0.8 });
  kit.skin(cs(x, RAMPART - 0.8, z, n.x ? 0.75 : 1.05, 0.2, n.x ? 1.05 : 0.75), 'sandstone', BUFF);
}

/** Slit loops high on the face, one above every niche pitch. */
function loops(
  kit: Kit, at: (u: number, out: number) => [number, number], n: { x: number; z: number }, width: number,
  free: (u: number, y0: number, y1: number) => boolean,
): void {
  for (let u = -width / 2 + 2; u < width / 2 - 1.5; u += 3.6) {
    if (!free(u, 8, 11)) continue;
    const [x, z] = at(u, 0.0);
    kit.skin(cs(x, 8.6, z, n.x ? 0.03 : 0.14, 0.9, n.x ? 0.14 : 0.03), 'dark', '#ffffff');
  }
}
