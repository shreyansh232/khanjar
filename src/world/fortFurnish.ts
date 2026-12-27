// Furniture and fittings, built from boxes: every solid one is a collider as well as a visual (fortKit.ts).
// Positions are centres on the floor; `rot` 1 turns an item a quarter so its long side runs along z.
import { ConeGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { type Batcher, place } from './batch';
import { NORMALS, type SideKey } from './fortBuild';
import { colour, cs, type Kit } from './fortKit';

const WOODS = ['#d4b088', '#dcbc94', '#c8a47c'];
const JUTE = '#c2a77a';
const CLOTHS = ['#a3302a', '#2c4a7a', '#d08a2a', '#2f7048', '#7a2f5c', '#d8c9a8'];
export const cloth = (i: number): string => CLOTHS[((i % CLOTHS.length) + CLOTHS.length) % CLOTHS.length];

const swap = (rot: number, a: number, b: number): [number, number] => (rot ? [b, a] : [a, b]);

const ROLL = new CylinderGeometry(0.5, 0.5, 1, 12).rotateZ(Math.PI / 2);
const DISC = new CylinderGeometry(0.5, 0.5, 1, 14).rotateX(Math.PI / 2);
const TIP = new ConeGeometry(0.5, 1, 6);
const LID = new CylinderGeometry(0.5, 0.5, 1, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2);

/** Rope bed: a low solid (steppable) with turned legs, a frame, woven rope and a folded quilt. */
export function charpai(kit: Kit, x: number, z: number, rot: number, quilt = 0): void {
  const [w, d] = swap(rot, 1.0, 2.0);
  kit.solid(cs(x, 0.14, z, w, 0.28, d), 'wood', WOODS[0], { tag: 'fort-bed' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.skin(cs(x + sx * (w / 2 - 0.05), 0, z + sz * (d / 2 - 0.05), 0.09, 0.42, 0.09), 'wood', WOODS[2]);
  kit.skin(cs(x, 0.4, z, w - 0.1, 0.03, d - 0.1), 'cloth', '#b8a074');
  const long = 2.0;
  for (let i = 0; i < 9; i++) {
    const t = -long / 2 + 0.2 + (i * (long - 0.4)) / 8;
    kit.skin(cs(x + (rot ? t : 0), 0.425, z + (rot ? 0 : t), rot ? 0.03 : 0.9, 0.012, rot ? 0.9 : 0.03), 'cloth', '#6f5a3a');
  }
  const [qw, qd] = swap(rot, 0.86, 0.7);
  const [ox, oz] = swap(rot, 0, 0.55);
  kit.skin(cs(x + ox, 0.44, z + oz, qw, 0.08, qd), 'cloth', cloth(quilt));
  kit.skin(cs(x + ox, 0.52, z + oz, qw - 0.1, 0.01, qd - 0.1), 'brass', cloth(quilt + 2));
  const [bw, bd] = swap(rot, 0.5, 0.2);
  kit.skin(cs(x - ox, 0.44, z - oz * 1.5, bw, 0.12, bd), 'cloth', '#efe4cc');
}

/** A round bolster cushion lying on the floor or a carpet, with brass-braided ends. */
export function bolster(kit: Kit, x: number, z: number, rot: number, color: string, y = 0.02): void {
  const len = 0.8;
  kit.deco((batch) => {
    batch.add('cloth', ROLL, place(x, y + 0.13, z, rot ? Math.PI / 2 : 0, len, 0.26, 0.26), { color: colour(color) });
    for (const s of [-1, 1]) {
      const [dx, dz] = rot ? [0, s * (len / 2 - 0.02)] : [s * (len / 2 - 0.02), 0];
      batch.add('brass', ROLL, place(x + dx, y + 0.13, z + dz, rot ? Math.PI / 2 : 0, 0.05, 0.28, 0.28), { color: colour('#ffffff') });
    }
  });
}

/** A flat woven rug on the floor. */
export function rug(kit: Kit, x: number, z: number, w: number, d: number, color: string, y = 0.02): void {
  kit.skin(cs(x, y, z, w, 0.015, d), 'carpet', color);
}

export function table(kit: Kit, x: number, z: number, w: number, d: number, h = 0.8, mat: 'wood' | 'marble' = 'wood'): void {
  kit.solid(cs(x, h - 0.08, z, w, 0.08, d), mat, mat === 'wood' ? WOODS[1] : '#efe6d4', { tag: 'fort-furniture' });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) kit.solid(cs(x + sx * (w / 2 - 0.08), 0, z + sz * (d / 2 - 0.08), 0.09, h - 0.08, 0.09), 'wood', WOODS[2], { tag: 'fort-furniture' });
  }
}

export function bench(kit: Kit, x: number, z: number, rot: number): void {
  const [w, d] = swap(rot, 1.8, 0.4);
  kit.solid(cs(x, 0, z, w, 0.42, d), 'wood', WOODS[1], { tag: 'fort-furniture' });
}

/** Low writing desk (daftari) with an open ledger, an inkpot and a pen box. */
export function desk(kit: Kit, x: number, y: number, z: number, rot: number): void {
  const [w, d] = swap(rot, 1.3, 0.7);
  kit.solid(cs(x, y, z, w, 0.34, d), 'wood', WOODS[2], { tag: 'fort-desk' });
  kit.skin(cs(x, y + 0.34, z, w - 0.5, 0.04, d - 0.3), 'plaster', '#efe4cc');
  kit.skin(cs(x + (rot ? 0 : 0.45), y + 0.34, z + (rot ? 0.45 : 0), 0.14, 0.1, 0.14), 'dark', '#ffffff');
  const [pw, pd] = swap(rot, 0.4, 0.1);
  kit.skin(cs(x - (rot ? 0 : 0.4), y + 0.34, z - (rot ? 0.4 : 0), pw, 0.06, pd), 'brass', '#ffffff');
}

/** A chest with a barrel lid, iron bands and a brass lock. */
export function chest(kit: Kit, x: number, z: number, rot: number, tag = 'fort-chest', size = 1): void {
  const [w, d] = swap(rot, 1.0 * size, 0.6 * size);
  kit.solid(cs(x, 0, z, w, 0.62, d), 'wood', '#b98f66', { tag });
  kit.deco((batch) => batch.add('wood', LID, place(x, 0.62, z, rot ? Math.PI / 2 : 0, 1.0 * size, 0.2, 0.6 * size), { color: colour('#a8805a'), worldUV: true }));
  for (const t of [-0.32, 0.32]) {
    const [bw, bd] = swap(rot, 0.07, 0.64 * size);
    kit.skin(cs(x + (rot ? 0 : t * size), 0.0, z + (rot ? t * size : 0), bw, 0.7, bd), 'dark', '#9a9a9a');
  }
  const [lx, lz] = rot ? [x + 0.31 * size, z] : [x, z + 0.31 * size];
  kit.skin(cs(lx, 0.4, lz, rot ? 0.04 : 0.12, 0.14, rot ? 0.12 : 0.04), 'brass', '#ffffff');
}

/** Position `u` along a wall unit whose front faces `face`, and `out` metres in front of its centre. */
function onFront(x: number, z: number, face: SideKey, u: number, out: number): [number, number] {
  const n = NORMALS[face];
  return [x + n.z * u + n.x * out, z - n.x * u + n.z * out];
}

/** A cubby-shelf cabinet against a wall, its front facing `face`: rolled scrolls in pigeonholes and bound books. */
export function scrollShelf(kit: Kit, x: number, z: number, face: SideKey, length: number, seed = 0): void {
  const depth = 0.45;
  const alongX = face === 'n' || face === 's';
  kit.solid(cs(x, 0, z, alongX ? length : depth, 2.4, alongX ? depth : length), 'wood', WOODS[0], { tag: 'fort-shelf' });
  const tints = ['#efe4cc', '#d8c298', '#a9553a', '#c9ab70', '#2c4a7a', '#2f7048'];
  const yaw = Math.atan2(NORMALS[face].x, NORMALS[face].z);
  for (let r = 0; r < 4; r++) {
    const y = 0.3 + r * 0.55;
    const [sx, sz] = onFront(x, z, face, 0, depth / 2 + 0.02);
    kit.skin(cs(sx, y - 0.08, sz, alongX ? length : 0.05, 0.04, alongX ? 0.05 : length), 'wood', WOODS[2]);
    const n = Math.floor(length / 0.3);
    for (let i = 0; i < n; i++) {
      const u = -length / 2 + 0.2 + i * 0.3;
      const [px, pz] = onFront(x, z, face, u, depth / 2 + 0.01);
      const tint = tints[(i * 7 + r * 3 + seed) % tints.length];
      if ((i + r + seed) % 3 === 0) {
        const h = 0.28 + ((i * 5 + r) % 3) * 0.05;
        kit.skin(cs(px, y - 0.06, pz, alongX ? 0.12 : 0.1, h, alongX ? 0.1 : 0.12), 'plain', tint);
      } else {
        kit.deco((batch) => batch.add('plain', ROLL, place(px, y + 0.1, pz, yaw + Math.PI / 2, 0.38, 0.11, 0.11), { color: colour(tint) }));
      }
    }
  }
}

/** A rack of spears and round shields standing against a wall, front facing `face`. */
export function weaponRack(kit: Kit, x: number, z: number, face: SideKey, length = 1.8): void {
  const alongX = face === 'n' || face === 's';
  const yaw = Math.atan2(NORMALS[face].x, NORMALS[face].z);
  kit.solid(cs(x, 0, z, alongX ? length : 0.4, 0.9, alongX ? 0.4 : length), 'wood', WOODS[2], { tag: 'fort-rack' });
  for (let i = 0; i < 5; i++) {
    const [px, pz] = onFront(x, z, face, -length / 2 + 0.2 + (i * (length - 0.4)) / 4, 0.1);
    kit.skin(cs(px, 0.9, pz, 0.04, 1.2, 0.04), 'wood', '#8a6a4c');
    kit.deco((batch) => batch.add('brass', TIP, place(px, 2.1, pz, 0, 0.1, 0.3, 0.1), { color: colour('#cfd2d4') }));
  }
  for (const u of [-length * 0.28, length * 0.28]) {
    const [sx, sz] = onFront(x, z, face, u, 0.22);
    kit.deco((batch) => {
      batch.add('brass', DISC, place(sx, 1.2, sz, yaw, 0.62, 0.62, 0.05), { color: colour('#7a5a38') });
      batch.add('brass', DISC, place(sx, 1.2, sz, yaw, 0.14, 0.14, 0.09), { color: colour('#ffffff') });
    });
  }
}

/** Powder keg: a banded cylinder. */
export function keg(kit: Kit, x: number, y: number, z: number, r = 0.55): void {
  kit.add(cs(x, y, z, r, 0.8, r), 'wood', '#c49a6c', { hit: 'prop', tag: 'fort-keg', round: true });
  for (const h of [0.15, 0.6]) kit.add(cs(x, y + h, z, r + 0.03, 0.05, r + 0.03), 'dark', '#ffffff', { round: true });
}

export function crate(kit: Kit, x: number, y: number, z: number, s = 0.8, h = s): void {
  kit.solid(cs(x, y, z, s, h, s), 'wood', '#c8a886', { tag: 'fort-crate' });
}

export function sacks(kit: Kit, x: number, z: number, w: number, d: number): void {
  kit.solid(cs(x, 0, z, w, 0.8, d), 'plain', JUTE, { tag: 'fort-sacks' });
  kit.skin(cs(x, 0.8, z, w * 0.8, 0.12, d * 0.8), 'plain', '#b89462');
}

/** An iron brazier on three legs, its bowl heaped with glowing coals. */
export function brazier(kit: Kit, x: number, z: number, y = 0): void {
  for (const [dx, dz] of [[-0.22, -0.22], [0.22, -0.22], [0, 0.26]]) kit.skin(cs(x + dx, y, z + dz, 0.07, 0.5, 0.07), 'dark', '#8a8a8a');
  kit.add(cs(x, y + 0.3, z, 0.72, 0.1, 0.72), 'brass', '#5a4a30', { hit: 'prop', tag: 'fort-brazier', round: true });
  kit.add(cs(x, y + 0.5, z, 0.78, 0.2, 0.78), 'brass', '#7a6038', { hit: 'prop', tag: 'fort-brazier', round: true });
  kit.add(cs(x, y + 0.66, z, 0.5, 0.05, 0.5), 'glow', '#ff7a2a', { round: true });
  kit.flame(x, y + 0.68, z, 0.4);
}

/** A raised platform (dais, farsh) with a rim. */
export function dais(kit: Kit, x: number, z: number, w: number, d: number, h: number, mat: 'marble' | 'wood' | 'plaster', color: string): void {
  kit.solid(cs(x, 0, z, w, h, d), mat, color, { tag: 'fort-dais' });
}

export function jar(kit: Kit, x: number, z: number, r = 0.5, h = 0.9): void {
  kit.add(cs(x, 0, z, r, h, r), 'plain', '#9c4f30', { hit: 'prop', tag: 'fort-jar', round: true });
  kit.add(cs(x, h, z, r * 0.6, 0.12, r * 0.6), 'plain', '#7a3e1a', { round: true });
}

/** A mound with a ragged skin: a ball with every corner pushed out or in. */
const HEAP = ragged(new IcosahedronGeometry(0.5, 2), 0.16);
/** One stalk, a metre from its foot to its point. */
const STALK = new ConeGeometry(0.5, 1, 3).translate(0, 0.5, 0);
const UP = new Vector3(0, 1, 0);
/** The mound is a little darker than the stalks on it, so that they show against it. */
const STRAW = ['#f2c860', '#e6b84e', '#f8d474'];
const STALKS = ['#ffe9a8', '#f6d77c', '#fff3c4'];
/** How many stalks bristle from a heap, and how many lie about its foot. */
const BRISTLING = 90;
const STREWN = 40;
/** Turning by this each time, and taking this much more of a share, spreads things evenly and the same on every load. */
const TURN = 2.39996;
const SHARE = 0.61803;

function ragged(ball: IcosahedronGeometry, by: number): IcosahedronGeometry {
  const corners = ball.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < corners.count; i++) {
    v.fromBufferAttribute(corners, i);
    // By where the corner is, so that the faces that share it still meet.
    v.multiplyScalar(1 + by * Math.sin(v.x * 37 + v.y * 53 + v.z * 71));
    corners.setXYZ(i, v.x, v.y, v.z);
  }
  ball.computeVertexNormals();
  return ball;
}

function stalk(batch: Batcher, i: number, from: Vector3, way: Vector3, long: number, thick: number): void {
  const matrix = new Matrix4().compose(from, new Quaternion().setFromUnitVectors(UP, way.normalize()), new Vector3(thick, long, thick));
  batch.add('straw', STALK, matrix, { color: colour(STALKS[i % STALKS.length]) });
}

/**
 * A heap of straw over a box collider that holds it (`w` x `d`, `h` high): a mound with stalks bristling out of it and
 * more strewn about its foot, so that its outline is straw's and nobody takes it for a rock.
 */
export function hayHeap(kit: Kit, x: number, z: number, w: number, d: number, h = 0.9): void {
  kit.collide(cs(x, 0, z, w, h, d), 'fort-hay');
  kit.deco((batch) => {
    for (let i = 0; i < 3; i++) {
      const k = 1 - i * 0.22;
      batch.add('straw', HEAP, place(x + (i - 1) * w * 0.12, h * 0.3 + i * h * 0.22, z - (i - 1) * d * 0.1, i, w * k, h * 1.5 * k, d * k), { color: colour(STRAW[i]) });
    }
    for (let i = 0; i < BRISTLING; i++) {
      const [round, rise] = [i * TURN, 0.1 + 1.25 * ((i * SHARE) % 1)];
      const way = new Vector3(Math.cos(round) * Math.cos(rise), Math.sin(rise), Math.sin(round) * Math.cos(rise));
      const from = new Vector3(x + way.x * w * 0.43, h * 0.3 + way.y * h * 0.66, z + way.z * d * 0.43);
      stalk(batch, i, from, way.setY(way.y + 0.3 * ((i % 3) - 1)), 0.34 + 0.08 * (i % 4), 0.042);
    }
    for (let i = 0; i < STREWN; i++) {
      const [round, out] = [i * TURN, 0.45 * ((i * SHARE) % 1)];
      const from = new Vector3(x + Math.cos(round) * (w / 2 + out), 0.045 + 0.004 * (i % 4), z + Math.sin(round) * (d / 2 + out));
      stalk(batch, i, from, new Vector3(Math.cos(round * 3), 0, Math.sin(round * 3)), 0.36, 0.034);
    }
  });
}
