// Small lived-in things for the rooms: food, ledgers, maps, dice, cannonballs, bedding rolls, a hookah, wall
// hangings, sword pegs and lamp niches. Mostly ornament on tables and walls; the few that stand on the floor collide.
import { CylinderGeometry, IcosahedronGeometry, SphereGeometry } from 'three';
import { place } from './batch';
import { NORMALS, type SideKey } from './fortBuild';
import { colour, cs, type Kit } from './fortKit';

const ROLL = new CylinderGeometry(0.5, 0.5, 1, 12).rotateZ(Math.PI / 2);
const DISC = new CylinderGeometry(0.5, 0.5, 1, 14);
const BALL = new IcosahedronGeometry(0.5, 1);
const VASE = new SphereGeometry(0.5, 10, 8);

/** Position `u` along a wall unit whose front faces `face`, and `out` metres in front of it. */
export function front(x: number, z: number, face: SideKey, u: number, out: number): [number, number] {
  const n = NORMALS[face];
  return [x + n.z * u + n.x * out, z - n.x * u + n.z * out];
}

const yawOf = (face: SideKey): number => Math.atan2(NORMALS[face].x, NORMALS[face].z);
const alongXOf = (face: SideKey): boolean => face === 'n' || face === 's';

/** An open ledger with a pen and a candle, standing on a surface at height `y`. */
export function ledger(kit: Kit, x: number, y: number, z: number): void {
  kit.skin(cs(x, y, z, 0.5, 0.04, 0.36), 'wood', '#6a4c34');
  kit.skin(cs(x - 0.12, y + 0.04, z, 0.22, 0.02, 0.32), 'plaster', '#efe4cc');
  kit.skin(cs(x + 0.12, y + 0.04, z, 0.22, 0.02, 0.32), 'plaster', '#e6d8b8');
  kit.skin(cs(x + 0.42, y, z + 0.05, 0.08, 0.1, 0.08), 'brass', '#ffffff');
  kit.skin(cs(x + 0.42, y + 0.1, z + 0.05, 0.04, 0.07, 0.04), 'glow', '#ffffff');
}

/** A brass plate with bread and fruit. */
export function plate(kit: Kit, x: number, y: number, z: number): void {
  kit.deco((batch) => {
    batch.add('brass', DISC, place(x, y, z, 0, 0.34, 0.03, 0.34), { color: colour('#ffffff') });
    batch.add('plain', BALL, place(x - 0.06, y + 0.05, z, 0, 0.16, 0.08, 0.12), { color: colour('#d8a860') });
    batch.add('plain', BALL, place(x + 0.07, y + 0.07, z + 0.05, 0, 0.1, 0.1, 0.1), { color: colour('#c8402a') });
    batch.add('plain', BALL, place(x + 0.05, y + 0.06, z - 0.07, 0, 0.09, 0.09, 0.09), { color: colour('#e8b030') });
  });
}

/** Two dice and a scatter of coins on a mat: a guard's game. */
export function diceGame(kit: Kit, x: number, y: number, z: number): void {
  kit.skin(cs(x, y, z, 1.1, 0.012, 0.9), 'carpet', '#a3302a');
  kit.skin(cs(x - 0.1, y + 0.012, z + 0.05, 0.07, 0.07, 0.07), 'plaster', '#fbf6ea');
  kit.skin(cs(x + 0.08, y + 0.012, z - 0.04, 0.07, 0.07, 0.07), 'plaster', '#fbf6ea');
  kit.deco((batch) => {
    for (const [dx, dz] of [[-0.35, 0.2], [-0.3, 0.28], [0.3, -0.25], [0.38, -0.18], [0, 0.32]]) {
      batch.add('brass', DISC, place(x + dx, y + 0.012, z + dz, 0, 0.09, 0.012, 0.09), { color: colour('#ffffff') });
    }
  });
}

/** A parchment map with a route inked on it and red pins, flat on a table. */
export function mapSheet(kit: Kit, x: number, y: number, z: number, w = 0.9, d = 0.6): void {
  kit.skin(cs(x, y, z, w, 0.012, d), 'plaster', '#e6d4a8');
  kit.skin(cs(x - 0.05, y + 0.012, z, w * 0.6, 0.006, 0.02), 'dark', '#6a4c34');
  kit.skin(cs(x + 0.15, y + 0.012, z + 0.1, 0.02, 0.006, d * 0.5), 'dark', '#6a4c34');
  for (const [dx, dz] of [[-0.25, 0.04], [0.15, 0.2]]) kit.skin(cs(x + dx, y + 0.012, z + dz, 0.04, 0.05, 0.04), 'plain', '#c0392b');
}

/** A pyramid of iron shot on a wooden rack (solid, so it is an obstacle like the kegs). */
export function cannonballs(kit: Kit, x: number, z: number): void {
  kit.solid(cs(x, 0, z, 1.0, 0.22, 1.0), 'wood', '#c8a47c', { tag: 'fort-shot' });
  kit.collide(cs(x, 0.22, z, 0.9, 0.5, 0.9), 'fort-shot');
  kit.deco((batch) => {
    for (let layer = 0; layer < 3; layer++) {
      const n = 3 - layer;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const off = (n - 1) / 2;
        batch.add('plain', BALL, place(x + (i - off) * 0.27, 0.22 + 0.14 + layer * 0.2, z + (j - off) * 0.27, 0, 0.26, 0.26, 0.26), { color: colour('#4a4a50') });
      }
    }
  });
}

/** A coil of rope on the floor. */
export function ropeCoil(kit: Kit, x: number, z: number): void {
  kit.deco((batch) => {
    for (let i = 0; i < 3; i++) batch.add('plain', DISC, place(x, i * 0.07, z, 0, 0.7 - i * 0.1, 0.07, 0.7 - i * 0.1), { color: colour('#c2a77a') });
  });
}

/** A rolled bedding bundle (cylinder) tied with cord, lying along x or z. */
export function bedRoll(kit: Kit, x: number, y: number, z: number, rot: number, color: string): void {
  kit.deco((batch) => {
    batch.add('cloth', ROLL, place(x, y + 0.12, z, rot ? Math.PI / 2 : 0, 0.7, 0.24, 0.24), { color: colour(color) });
    batch.add('plain', ROLL, place(x, y + 0.12, z, rot ? Math.PI / 2 : 0, 0.05, 0.26, 0.26), { color: colour('#6a4c34') });
  });
}

/** A hookah: a brass vase, a tall stem with a bowl, and a coiled pipe, on a surface at height `y`. */
export function hookah(kit: Kit, x: number, y: number, z: number): void {
  kit.deco((batch) => {
    batch.add('brass', VASE, place(x, y + 0.22, z, 0, 0.34, 0.42, 0.34), { color: colour('#9a7a40') });
    batch.add('brass', ROLL, place(x, y + 0.55, z, Math.PI / 2, 0.06, 0.07, 0.07), { color: colour('#9a7a40') });
    batch.add('brass', DISC, place(x, y + 0.62, z, 0, 0.18, 0.1, 0.18), { color: colour('#7a5a30') });
    batch.add('plain', ROLL, place(x + 0.3, y + 0.14, z, 0.4, 0.55, 0.035, 0.035), { color: colour('#a3302a') });
  });
  kit.skin(cs(x, y + 0.68, z, 0.12, 0.03, 0.12), 'glow', '#ff9a40');
}

/** A carpet or cloth hung flat on a wall whose front faces `face`. */
export function wallHanging(kit: Kit, x: number, z: number, face: SideKey, y: number, w: number, h: number, color: string, mat: 'carpet' | 'cloth' = 'carpet'): void {
  const [px, pz] = front(x, z, face, 0, 0.04);
  kit.skin(cs(px, y, pz, alongXOf(face) ? w : 0.04, h, alongXOf(face) ? 0.04 : w), mat, color);
  kit.skin(cs(px, y + h, pz, alongXOf(face) ? w + 0.2 : 0.07, 0.06, alongXOf(face) ? 0.07 : w + 0.2), 'wood', '#a07c58');
}

/** A row of wall pegs holding scabbarded swords, belts and a shield. */
export function swordPegs(kit: Kit, x: number, z: number, face: SideKey, length = 1.6): void {
  const yaw = yawOf(face);
  const [bx, bz] = front(x, z, face, 0, 0.05);
  kit.skin(cs(bx, 1.8, bz, alongXOf(face) ? length : 0.06, 0.07, alongXOf(face) ? 0.06 : length), 'wood', '#a07c58');
  for (let i = 0; i < 4; i++) {
    const [px, pz] = front(x, z, face, -length / 2 + 0.2 + (i * (length - 0.4)) / 3, 0.12);
    kit.skin(cs(px, 1.0, pz, 0.05, 0.8, 0.05), 'dark', '#5a4a3a');
    kit.skin(cs(px, 0.95, pz, 0.07, 0.12, 0.07), 'brass', '#9a7a40');
  }
  const [sx, sz] = front(x, z, face, length / 2 - 0.1, 0.1);
  kit.deco((batch) => batch.add('brass', DISC, place(sx, 1.25, sz, yaw, 0.36, 0.36, 0.04), { color: colour('#7a5a38') }));
}

/** A recessed arched niche holding a lit oil lamp and a small pot. */
export function lampNiche(kit: Kit, x: number, z: number, face: SideKey, y = 1.5): void {
  const [px, pz] = front(x, z, face, 0, 0.03);
  const along = alongXOf(face);
  kit.skin(cs(px, y, pz, along ? 0.5 : 0.05, 0.7, along ? 0.05 : 0.5), 'dark', '#3a2a22');
  kit.skin(cs(px, y - 0.05, pz, along ? 0.6 : 0.12, 0.05, along ? 0.12 : 0.6), 'sandstone', '#e0bd92');
  const [lx, lz] = front(x, z, face, 0, 0.1);
  kit.skin(cs(lx, y, lz, 0.1, 0.06, 0.1), 'brass', '#ffffff');
  kit.skin(cs(lx, y + 0.06, lz, 0.07, 0.12, 0.07), 'glow', '#ffffff');
  const [jx, jz] = front(x, z, face, 0.17, 0.1);
  kit.skin(cs(jx, y, jz, 0.1, 0.14, 0.1), 'plain', '#9c4f30');
}
