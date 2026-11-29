// The fort's masonry: red sandstone curtain walls with buff string courses on the climbable outer faces,
// round bastions, kangura battlements, and the arched gatehouse. Shapes match fortColliders.ts exactly.
import { Color, CylinderGeometry, Vector3 } from 'three';
import { place, type Batcher } from './batch';
import { FacePainter, type Face } from './faces';
import { PAVILION } from './fortColliders';
import { FORT_BOUNDS, GATE, GATE_LEAVES, GATE_SIDES, GATEHOUSE, RAMPART, TOWERS, WALLS, type TowerSpec, type WallSpec } from './fortLayout';
import { BAND_DEPTH } from './ledgeRows';
import { ledgeFaceOf } from './ledges';
import { chhatri } from './roofs';
import { UNIT_BOX, UNIT_GROUND, archHeight, pishtaq } from './shapes';

const RED = new Color('#a9553a');
const BUFF = new Color('#d9b48a');
const WALK = new Color('#c4936c');
/** White leaves a flat material its own colour (slits are 'dark', studs 'brass'). */
const UNTINTED = new Color(1, 1, 1);
const TIMBER = new Color('#5e4130');
const TOWER = new CylinderGeometry(1, 1, 1, 28).translate(0, 0.5, 0);
const DISC = new CylinderGeometry(1, 1, 1, 28);
/** Kangura battlements: merlons this size, this far apart, on a parapet band. */
const KANGURA = { band: 0.3, thick: 0.6, merlon: [0.45, 0.55, 0.3] as const, spacing: 1.2 };
const GATE_ARCH = { border: 1.1, depth: 0.5 };

export function addFort(batch: Batcher): void {
  for (const w of WALLS) addWall(batch, w);
  for (const t of TOWERS) addTower(batch, t);
  addGatehouse(batch);
}

function addWall(batch: Batcher, w: WallSpec): void {
  batch.add('sandstone', UNIT_BOX, place(w.x, 0, w.z, 0, w.w, w.h - 0.02, w.d), { color: RED, worldUV: true, grime: 0.9 });
  batch.add('plaster', UNIT_GROUND, place(w.x, w.h, w.z, 0, w.w, 1, w.d), { color: WALK, worldUV: true });
  const n = w.climbable;
  const width = n.x !== 0 ? w.d : w.w;
  const painter = new FacePainter(batch, faceOf(w, n.x, n.z, width));
  addCourses(painter, w);
  painter.box('sandstone', 0, w.h - 0.42, 0, [width, 0.3, 0.1], BUFF); // cornice under the battlement
  addSlits(painter, width);
  painter.box('sandstone', 0, 0, 0, [width, 0.8, 0.22], BUFF.clone().multiplyScalar(0.8)); // plinth
  addBattlement(batch, w, n.x, n.z, width);
  // The inner edge gets a low kerb only, so the walk reads as open to the courtyard.
  const inner = faceOf(w, -n.x, -n.z, width);
  new FacePainter(batch, inner).box('sandstone', 0, w.h, -0.3, [width, 0.22, 0.3], BUFF);
}

/** A wall face in the facade frame (u along it, out away from it). */
function faceOf(w: WallSpec, nx: number, nz: number, width: number): Face {
  return {
    building: w,
    origin: new Vector3(w.x + (nx * w.w) / 2, 0, w.z + (nz * w.d) / 2),
    normal: new Vector3(nx, 0, nz),
    along: new Vector3(nz, 0, -nx),
    width,
    kind: 'lane',
  };
}

/** The drip course (the first hold, deep enough to stand on) and string courses exactly where ledges.ts puts them. */
function addCourses(p: FacePainter, w: WallSpec): void {
  const face = ledgeFaceOf(w.id, w.climbable);
  if (!face) return;
  for (const row of face.rows) {
    if (row.y >= face.top - 0.2) continue;
    for (const [from, to] of row.spans) {
      const u = (from + to) / 2;
      if (row.shelf) {
        p.box('sandstone', u, row.y - 0.16, 0, [to - from, 0.16, row.out], BUFF);
        for (let c = from + 0.6; c < to; c += 1.8) p.box('sandstone', c, row.y - 0.46, 0, [0.14, 0.3, row.out * 0.6], BUFF);
      } else {
        p.box('sandstone', u, row.y - 0.1, 0, [to - from, 0.1, BAND_DEPTH], BUFF);
      }
    }
  }
}

/** Arrow slits in the upper wall, between the courses. */
function addSlits(p: FacePainter, width: number): void {
  for (let u = -width / 2 + 2; u < width / 2 - 1.5; u += 4) {
    p.box('dark', u, RAMPART - 2.2, 0, [0.14, 0.75, 0.02], UNTINTED);
  }
}

/** Kangura merlons along the outer edge of the wall walk. */
function addBattlement(batch: Batcher, w: WallSpec, nx: number, nz: number, width: number): void {
  const p = new FacePainter(batch, faceOf(w, nx, nz, width));
  const { band, thick, merlon, spacing } = KANGURA;
  p.box('sandstone', 0, w.h, -thick, [width, band, thick + 0.06], BUFF);
  for (let u = -width / 2 + spacing / 2; u < width / 2; u += spacing) {
    p.box('sandstone', u, w.h + band, -merlon[2] - 0.05, [merlon[0], merlon[1], merlon[2]], RED);
  }
}

/** A round bastion: shaft, buff bands at the drip course and under the walk, battlements and (corners) a chhatri. */
function addTower(batch: Batcher, t: TowerSpec): void {
  const { x, z, r } = t;
  batch.add('sandstone', TOWER, place(x, 0, z, 0, r, RAMPART - 0.02, r), { color: RED, worldUV: true, grime: 0.9 });
  batch.add('plaster', DISC, place(x, RAMPART - 0.005, z, 0, r - 0.05, 0.02, r - 0.05), { color: WALK });
  for (const y of [3.14, RAMPART - 0.45]) {
    batch.add('sandstone', TOWER, place(x, y, z, 0, r + 0.1, 0.2, r + 0.1), { color: BUFF, worldUV: true });
  }
  batch.add('sandstone', TOWER, place(x, 0, z, 0, r + 0.25, 0.8, r + 0.25), { color: BUFF.clone().multiplyScalar(0.8), worldUV: true });
  const ring = r - 0.2;
  const count = Math.floor((Math.PI * 2 * ring) / KANGURA.spacing);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const mx = x + Math.sin(a) * ring;
    const mz = z + Math.cos(a) * ring;
    if (!outsideCurtain(mx, mz)) continue; // over the wall walk or the courtyard: keep the way clear
    const [mw, mh, md] = KANGURA.merlon;
    batch.add('sandstone', UNIT_BOX, place(mx, RAMPART, mz, a, mw + 0.3, KANGURA.band, md + 0.1), { color: BUFF, worldUV: true });
    batch.add('sandstone', UNIT_BOX, place(mx, RAMPART + KANGURA.band, mz, a, mw, mh, md), { color: RED, worldUV: true });
  }
  if (t.pavilion) chhatri(batch, place(x, RAMPART, z, 0, PAVILION.scale, PAVILION.scale, PAVILION.scale), false);
}

/** True beyond the curtain walls' outer faces: where a bastion's battlements face the enemy. */
function outsideCurtain(x: number, z: number): boolean {
  const { east, west, north, south } = FORT_BOUNDS;
  return x > east || x < west || z > north || z < south;
}

/** The gatehouse block above the passage, a pishtaq arch on each side, side walls and the open gate leaves. */
function addGatehouse(batch: Batcher): void {
  const [x0, y0, z0, x1, y1, z1] = GATEHOUSE;
  const cx = (x0 + x1) / 2;
  batch.add('sandstone', UNIT_BOX, place(cx, y0, 0, 0, x1 - x0, y1 - y0 - 0.02, z1 - z0), { color: RED, worldUV: true });
  batch.add('plaster', UNIT_GROUND, place(cx, y1, 0, 0, x1 - x0, 1, z1 - z0), { color: WALK, worldUV: true });
  batch.add('sandstone', UNIT_BOX, place(cx, y0 - 0.02, 0, 0, x1 - x0, 0.04, z1 - z0), { color: BUFF.clone().multiplyScalar(0.7) });
  const opening = GATE.half * 2;
  const spring = GATE.soffit - 0.1 - archHeight(opening, 0);
  const arch = pishtaq(opening, spring, GATE_ARCH.border, GATE_ARCH.depth);
  for (const [x, ry] of [[x1, Math.PI / 2], [x0, -Math.PI / 2]] as const) {
    batch.add('sandstone', arch, place(x, 0, 0, ry), { color: BUFF, worldUV: true });
  }
  for (const [sx0, , sz0, sx1, sy1, sz1] of GATE_SIDES) {
    batch.add('sandstone', UNIT_BOX, place((sx0 + sx1) / 2, 0, (sz0 + sz1) / 2, 0, sx1 - sx0, sy1 - 0.02, sz1 - sz0), {
      color: RED, worldUV: true, grime: 0.9,
    });
  }
  for (const [lx0, , lz0, lx1, ly1, lz1] of GATE_LEAVES) {
    batch.add('wood', UNIT_BOX, place((lx0 + lx1) / 2, 0, (lz0 + lz1) / 2, 0, lx1 - lx0, ly1, lz1 - lz0), { color: TIMBER, worldUV: true });
    for (let x = lx0 + 0.4; x < lx1; x += 0.7) {
      for (let y = 0.6; y < ly1; y += 0.9) {
        const z = lz0 + lz1 > 0 ? lz0 - 0.03 : lz1 + 0.03;
        batch.add('brass', UNIT_BOX, place(x, y, z, 0, 0.09, 0.09, 0.06), { color: UNTINTED });
      }
    }
  }
}
