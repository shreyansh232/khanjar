// Dresses a block's masonry: door frames and open leaves, windows with jali screens, string courses where a
// side can be climbed, plaster lining with a dado and frieze inside, lamps, a parapet and drain spouts on
// the roof. Everything here is ornament (no colliders); the walls themselves come from fortBuild.ts.
import { Color, Vector3 } from 'three';
import { jaliWindow, jharokha, type FacadePalette } from './facade';
import { FacePainter, type Face } from './faces';
import {
  DOOR, NORMALS, SIDES, STOREY, UPPER_FLOOR, ceilingOf, interiorOf, sideSpec, thickOf, wallRun,
  type Block, type SideKey,
} from './fortBuild';
import type { Kit } from './fortKit';
import { BAND_DEPTH } from './ledgeRows';
import { SILL_Y, bayCentres, ledgeFace, type LedgeFace } from './ledges';
import type { Batcher } from './batch';
import { UNIT_BOX, archPanel, merlonGeometry } from './shapes';
import { place } from './batch';

const MERLON = merlonGeometry();
const GLOW = new Color(1, 1, 1);
const WOOD = new Color('#6f5a48');
const SHADE = new Color('#2a2420');

/** A block side as a facade frame (u along it, out away from it); `inward` frames the room-side surface. */
export function faceOf(b: Block, side: SideKey, inward = false): Face {
  const n = NORMALS[side];
  const sign = inward ? -1 : 1;
  const t = inward ? thickOf(b) : 0;
  const room = interiorOf(b);
  const cx = (b.x0 + b.x1) / 2;
  const cz = (b.z0 + b.z1) / 2;
  const origin = new Vector3(
    n.x === 0 ? cx : (n.x > 0 ? b.x1 - t : b.x0 + t),
    0,
    n.z === 0 ? cz : (n.z > 0 ? b.z1 - t : b.z0 + t),
  );
  const normal = new Vector3(n.x * sign, 0, n.z * sign);
  const width = n.x === 0 ? (inward ? room.x1 - room.x0 : b.x1 - b.x0) : (inward ? room.z1 - room.z0 : b.z1 - b.z0);
  if (inward) {
    if (n.x === 0) origin.x = (room.x0 + room.x1) / 2;
    else origin.z = (room.z0 + room.z1) / 2;
  }
  return {
    building: sideSpec(b, side), origin, normal, along: new Vector3(normal.z, 0, -normal.x), width, kind: 'lane',
  };
}

/** Position of world coordinate `at` (x for n/s sides, z for e/w) along a face. */
function uOfDoor(face: Face, at: number): number {
  const centre = face.normal.x === 0 ? face.origin.x : face.origin.z;
  const sign = face.normal.x === 0 ? face.along.x : face.along.z;
  return (at - centre) * sign;
}

export function palette(b: Block): FacadePalette {
  return { bodyKey: b.mat, body: new Color(b.body), trim: new Color(b.trim), wood: WOOD };
}

export function dressBlock(kit: Kit, b: Block): void {
  kit.deco((batch) => {
    const pal = palette(b);
    for (const side of SIDES) {
      if (!b[side].wall) continue;
      dressOutside(batch, b, side, pal);
      dressInside(batch, b, side, pal);
    }
    addParapet(batch, b, pal.trim);
  });
  for (const side of SIDES) if (b[side].wall || b[side].lined) addLining(kit, b, side);
}

/** Stone courses at the ledge rows of a climbable face: a deep drip course, then thin string courses. */
export function climbCourses(p: FacePainter, face: LedgeFace, trim: Color): void {
  for (const row of face.rows) {
    if (row.y >= face.top - 0.2) continue;
    for (const [from, to] of row.spans) {
      const u = (from + to) / 2;
      if (row.shelf) {
        p.box('sandstone', u, row.y - 0.16, 0, [to - from, 0.16, row.out], trim);
        for (let c = from + 0.6; c < to; c += 1.8) p.box('sandstone', c, row.y - 0.46, 0, [0.14, 0.3, row.out * 0.6], trim);
      } else {
        p.box('sandstone', u, row.y - 0.1, 0, [to - from, 0.1, BAND_DEPTH], trim);
      }
    }
  }
}

function dressOutside(batch: Batcher, b: Block, side: SideKey, pal: FacadePalette): void {
  const face = faceOf(b, side);
  const p = new FacePainter(batch, face);
  const { width } = face;
  const doors = (b[side].doors ?? []).map((d) => ({ ...d, u: uOfDoor(face, d.at) }));
  const groundDoors = doors.filter((d) => !d.y0);
  const plinth = pal.trim.clone().multiplyScalar(0.78);
  const openings = groundDoors.map((d): [number, number] => [d.u - (d.w ?? DOOR.w) / 2 - 0.15, d.u + (d.w ?? DOOR.w) / 2 + 0.15]);
  for (const [from, to] of spansAround(width, openings)) p.box('sandstone', (from + to) / 2, 0, 0, [to - from, 0.4, 0.08], plinth);
  p.box('sandstone', 0, b.h - 0.42, 0, [width + 0.12, 0.3, 0.1], pal.trim);
  if (b.mat === 'plaster') palaceRelief(p, b, width, doors.map((d) => d.u), openings);
  const climb = b[side].climb;
  const ledges = climb ? ledgeFace(sideSpec(b, side), NORMALS[side], width, climb) : null;
  if (ledges) climbCourses(p, ledges, pal.trim);
  for (const d of doors) doorFrame(p, d.u, d.w ?? DOOR.w, d.y0 ?? 0, pal.trim, true, thickOf(b));
  const taken = doors.map((d) => d.u);
  for (const u of bayCentres(width)) {
    if (taken.some((t) => Math.abs(t - u) < 1.7)) continue;
    if (ledges?.balconyU === u) jharokha(p, u, 3.85, pal);
    else if (b.h >= 6) {
      jaliWindow(p, u, SILL_Y, pal);
      jaliWindow(p, u, 1.25, pal);
    }
  }
  if (!climb) {
    for (let u = -width / 2 + 2.2; u < width / 2 - 1; u += 4.8) spout(p, u, b.h - 0.95, pal.trim);
  }
}

const WINDOW_GLASS = archPanel(0.75, 0.65);

/** A jali window seen from inside, with daylight behind the screen. */
function lightWindow(p: FacePainter, u: number, y: number, pal: FacadePalette): void {
  p.add('glow', WINDOW_GLASS, { u, y, out: 0.012 }, new Color('#cfe0ff'));
  jaliWindow(p, u, y, pal);
}

/** Marble-white pilasters between the bays, a red dado stripe and a lotus-bud frieze under the cornice. */
function palaceRelief(p: FacePainter, b: Block, width: number, doorsU: number[], openings: [number, number][]): void {
  const bays = bayCentres(width);
  const bay = width / bays.length;
  const white = new Color('#fbf6ea');
  for (let i = 0; i <= bays.length; i++) {
    const u = -width / 2 + bay * i;
    if (doorsU.some((t) => Math.abs(t - u) < 1.2)) continue;
    p.box('marble', u, 0.4, 0, [0.28, b.h - 0.9, 0.09], white);
  }
  // The stripe stops at the doorways, and 5 mm short of each end, which would share the corners' own faces.
  for (const [from, to] of spansAround(width, openings)) p.box('sandstone', (from + to) / 2, 1.0, 0, [to - from - 0.01, 0.1, 0.05], new Color('#a9553a'));
  for (let u = -width / 2 + 0.4; u < width / 2 - 0.2; u += 0.8) p.box('sandstone', u, b.h - 0.75, 0, [0.14, 0.28, 0.05], new Color('#a9553a'));
}

function dressInside(batch: Batcher, b: Block, side: SideKey, pal: FacadePalette): void {
  const face = faceOf(b, side, true);
  const p = new FacePainter(batch, face);
  const doors = (b[side].doors ?? []).map((d) => ({ ...d, u: uOfDoor(face, d.at) }));
  for (const d of doors) doorFrame(p, d.u, d.w ?? DOOR.w, d.y0 ?? 0, pal.trim, false, thickOf(b));
  const taken = doors.map((d) => d.u);
  const levels = b.storeys === 2 ? [1.3, UPPER_FLOOR + 1.0] : [1.3];
  if (b.unlit) return;
  for (const u of bayCentres(face.width)) {
    if (taken.some((t) => Math.abs(t - u) < 1.6)) continue;
    for (const y of levels) lightWindow(p, u, y, pal);
  }
  for (const d of doors) lamp(p, d.u + (d.w ?? DOOR.w) / 2 + 0.5, (d.y0 ?? 0) + 1.9);
}

/** Intervals of [-width/2, width/2] left after removing `cuts`. */
export function spansAround(width: number, cuts: Array<[number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let cursor = -width / 2;
  for (const [a, c] of [...cuts].sort((x, y) => x[0] - y[0])) {
    if (a > cursor) out.push([cursor, a]);
    cursor = Math.max(cursor, c);
  }
  if (cursor < width / 2) out.push([cursor, width / 2]);
  return out;
}

/** Stone jambs and lintel round a door; on the outside, a plank leaf swung back into the reveal. */
function doorFrame(p: FacePainter, u: number, w: number, y0: number, trim: Color, outside: boolean, thick: number): void {
  for (const side of [-1, 1]) p.box('sandstone', u + side * (w / 2 + 0.08), y0, 0, [0.18, DOOR.h, 0.12], trim);
  p.box('sandstone', u, y0 + DOOR.h, 0, [w + 0.5, 0.28, 0.16], trim);
  if (!outside) return;
  p.box('wood', u - w / 2 + 0.035, y0, -thick + 0.05, [0.07, DOOR.h - 0.1, thick - 0.2], WOOD);
  p.box('brass', u - w / 2 + 0.035, y0 + 1.2, -thick + 0.05, [0.075, 0.08, thick - 0.25], GLOW);
}

function lamp(p: FacePainter, u: number, y: number): void {
  p.box('brass', u, y, 0, [0.06, 0.06, 0.3], GLOW);
  p.box('brass', u, y - 0.18, 0.2, [0.16, 0.04, 0.16], GLOW);
  p.box('glow', u, y - 0.14, 0.22, [0.1, 0.16, 0.1], GLOW);
}

/** A stone gargoyle spout through the parapet, throwing roof water clear of the wall. */
function spout(p: FacePainter, u: number, y: number, trim: Color): void {
  p.box('sandstone', u, y, 0, [0.22, 0.2, 0.75], trim);
  p.box('dark', u, y - 0.01, 0.74, [0.1, 0.04, 0.02], SHADE);
}

/** Plaster over the room side of a wall, a darker dado below and a red frieze under the ceiling. */
function addLining(kit: Kit, b: Block, side: SideKey): void {
  const t = b[side].wall ? thickOf(b) : 0;
  const r = interiorOf(b);
  const n = NORMALS[side];
  const [c0, c1] = n.z > 0 ? [b.z1 - t - 0.03, b.z1 - t] : n.z < 0 ? [b.z0 + t, b.z0 + t + 0.03]
    : n.x > 0 ? [b.x1 - t - 0.03, b.x1 - t] : [b.x0 + t, b.x0 + t + 0.03];
  const axis = n.z !== 0 ? 'x' : 'z';
  const [u0, u1] = axis === 'x' ? [r.x0, r.x1] : [r.z0, r.z1];
  const top = ceilingOf(b, 1);
  const grow = n.z > 0 || n.x > 0 ? -0.015 : 0.015;
  const bands: Array<[number, number, string, number]> = [
    [0, top, b.lining, 0], [0, 0.9, '#9c7a56', grow], [top - 0.35, top, '#a9553a', grow],
    [1.2, 1.27, '#a9553a', grow], [1.4, 1.46, '#c9954a', grow],
  ];
  if (b.storeys === 2) bands.push([UPPER_FLOOR, UPPER_FLOOR + 0.9, '#9c7a56', grow], [STOREY.ground - 0.35, STOREY.ground, '#a9553a', grow], [UPPER_FLOOR + 1.2, UPPER_FLOOR + 1.27, '#a9553a', grow], [UPPER_FLOOR + 1.4, UPPER_FLOOR + 1.46, '#c9954a', grow]);
  for (const [y0, y1, color, push] of bands) {
    // A band stops 5 mm short of the lining's ends and of its doorways, which would otherwise share its end faces.
    const inset = push ? 0.005 : 0;
    const doors = b[side].doors?.map((door) => ({ ...door, w: (door.w ?? DOOR.w) + 2 * inset }));
    for (const box of wallRun(axis, u0 + inset, u1 - inset, c0 + (push < 0 ? push : 0), c1 + (push > 0 ? push : 0), y0, y1, doors)) {
      kit.skin(box, 'plaster', color);
    }
  }
}

/** Low crenellated parapet along every wall edge of the roof. */
function addParapet(batch: Batcher, b: Block, trim: Color): void {
  const edges: Array<[x: number, z: number, along: 'x' | 'z', length: number, side: SideKey]> = [
    [(b.x0 + b.x1) / 2, b.z1 - 0.1, 'x', b.x1 - b.x0, 'n'], [(b.x0 + b.x1) / 2, b.z0 + 0.1, 'x', b.x1 - b.x0, 's'],
    [b.x1 - 0.1, (b.z0 + b.z1) / 2, 'z', b.z1 - b.z0, 'e'], [b.x0 + 0.1, (b.z0 + b.z1) / 2, 'z', b.z1 - b.z0, 'w'],
  ];
  for (const [x, z, along, length, side] of edges) {
    if (!b[side].wall) continue;
    const [sx, sz] = along === 'x' ? [length, 0.2] : [0.2, length];
    batch.add('sandstone', UNIT_BOX, place(x, b.h, z, 0, sx, 0.2, sz), { color: trim, worldUV: true });
    for (let t = -length / 2 + 0.3; t < length / 2; t += 0.6) {
      const [mx, mz] = along === 'x' ? [x + t, z - 0.1] : [x - 0.1, z + t];
      batch.add('sandstone', MERLON, place(mx, b.h + 0.2, mz, along === 'x' ? 0 : Math.PI / 2, 0.26, 0.38, 0.2), { color: trim, worldUV: true });
    }
  }
}
