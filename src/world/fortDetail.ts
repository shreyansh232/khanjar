// Small things that make a fortress read as lived-in: chhatri pavilions, wall torches, banners, flag poles
// and cannons. Solid ones are colliders (fortKit.ts); cloth and flame are ornament.
import { BoxGeometry, Color, CylinderGeometry, IcosahedronGeometry, Matrix4, type BufferGeometry } from 'three';
import { place } from './batch';
import { colour, cs, type Kit } from './fortKit';
import { chhatri } from './roofs';

/** The chhatri pavilion at scale 1: deck 1.7 wide and 0.18 thick, pillars 0.65 out, 0.14 wide and 1.35 tall (roofs.ts). */
const PAV = { pillar: 0.65, size: 0.14, height: 1.35, deck: 1.7, deckThick: 0.18 };

/** A chhatri whose deck and pillars collide; the canopy above head height is ornament. */
export function pavilion(kit: Kit, x: number, y: number, z: number, scale: number, marbleDome: boolean): void {
  const deck = (PAV.deck * scale) / 2;
  kit.collide([x - deck, y, z - deck, x + deck, y + PAV.deckThick * scale, z + deck], 'fort-pavilion');
  const half = (PAV.size * scale) / 2;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = x + sx * PAV.pillar * scale;
      const pz = z + sz * PAV.pillar * scale;
      kit.collide([px - half, y, pz - half, px + half, y + PAV.height * scale + PAV.deckThick * scale, pz + half], 'fort-pavilion');
    }
  }
  kit.deco((batch) => chhatri(batch, place(x, y, z, 0, scale, scale, scale), marbleDome));
}

const FLAME = new Color('#ffffff');

/** A wall torch (brass cresset with a flame) at height `y`, projecting `dx`,`dz` (unit) from the wall point (x, z). */
export function torch(kit: Kit, x: number, y: number, z: number, nx: number, nz: number): void {
  const px = x + nx * 0.2;
  const pz = z + nz * 0.2;
  kit.skin(cs(x + nx * 0.1, y, z + nz * 0.1, nz ? 0.06 : 0.22, 0.06, nx ? 0.06 : 0.22), 'brass', FLAME);
  kit.skin(cs(px, y - 0.2, pz, 0.16, 0.22, 0.16), 'brass', FLAME);
  kit.skin(cs(px, y + 0.01, pz, 0.12, 0.03, 0.12), 'glow', FLAME);
  kit.flame(px, y + 0.02, pz, 0.42);
}

/** Cloth a metre each way hanging from a pole in soft folds, across x or, `turned`, across z. */
function foldedCloth(turned: boolean): BufferGeometry {
  const cloth = new BoxGeometry(1, 1, 1, 24, 1, 1).translate(0, 0.5, 0);
  const at = cloth.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setZ(i, at.getZ(i) * 0.25 + 0.375 * Math.sin(at.getX(i) * 23 + Math.sin(at.getX(i) * 9)));
  cloth.computeVertexNormals();
  return turned ? cloth.rotateY(Math.PI / 2) : cloth;
}
const FACING_Z = foldedCloth(false);
const FACING_X = foldedCloth(true);
const GILT = '#d39a3c';

/** A banner with gilt borders on a cross-pole, in the plane facing (nx, nz). */
export function banner(kit: Kit, x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, color: string): void {
  const shape = nx ? FACING_X : FACING_Z;
  const strip = (from: number, height: number, thick: number, dye: string): void =>
    kit.skin(cs(x + nx * 0.09, y + from, z + nz * 0.09, nx ? thick : w, height, nx ? w : thick), 'cloth', dye, { shape });
  kit.skin(cs(x + nx * 0.06, y + h, z + nz * 0.06, nx ? 0.08 : w + 0.3, 0.07, nx ? w + 0.3 : 0.08), 'wood', '#c8a47c');
  strip(0, h, 0.1, color);
  strip(0.06, 0.16, 0.112, GILT);
  strip(h - 0.3, 0.1, 0.112, GILT);
}

/** A tall flagstaff with a pennant streaming along +x. */
export function flagpole(kit: Kit, x: number, y: number, z: number, height: number, color: string): void {
  kit.skin(cs(x, y, z, 0.08, height, 0.08), 'wood', '#c8a47c');
  kit.skin(cs(x + 0.6, y + height - 0.8, z, 1.2, 0.7, 0.02), 'cloth', color);
  kit.skin(cs(x, y + height, z, 0.14, 0.14, 0.14), 'brass', '#ffffff');
}

const BALLS = new IcosahedronGeometry(0.5, 1);
const BARREL = new CylinderGeometry(0.5, 0.5, 1, 14);
const WHEEL = new CylinderGeometry(0.5, 0.5, 1, 14);

/** A bronze cannon on a timber carriage with spoked wheels, its barrel running along ±x or ±z (`alongX`). */
export function cannon(kit: Kit, x: number, y: number, z: number, alongX: boolean): void {
  const [w, d] = alongX ? [2.2, 0.9] : [0.9, 2.2];
  kit.solid(cs(x, y + 0.25, z, w * 0.8, 0.3, d * 0.8), 'wood', '#c8a47c', { tag: 'fort-cannon' });
  kit.collide(cs(x, y + 0.55, z, alongX ? 2.6 : 0.5, 0.5, alongX ? 0.5 : 2.6), 'fort-cannon');
  const yaw = alongX ? Math.PI / 2 : 0;
  kit.deco((batch) => {
    const barrel = place(x, y + 0.8, z, yaw).multiply(place(0, 0, 0, 0));
    for (const [dz, r, len] of [[0, 0.24, 1.9], [-1.0, 0.3, 0.3], [0.95, 0.3, 0.14], [0.0, 0.31, 0.12]] as const) {
      batch.add('brass', BARREL, barrel.clone().multiply(place(0, 0, dz, 0).multiply(new Matrix4().makeRotationX(Math.PI / 2)).multiply(place(0, 0, 0, 0, r * 2, len, r * 2))), { color: colour('#7a6a3e') });
    }
    for (const s of [-1, 1]) {
      const [wx, wz] = alongX ? [x, z + s * 0.5] : [x + s * 0.5, z];
      batch.add('wood', WHEEL, place(wx, y + 0.45, wz, yaw).multiply(new Matrix4().makeRotationZ(Math.PI / 2)).multiply(place(0, -0.0, 0, 0, 0.9, 0.12, 0.9)), { color: colour('#a07c58') });
      batch.add('dark', WHEEL, place(wx, y + 0.45, wz, yaw).multiply(new Matrix4().makeRotationZ(Math.PI / 2)).multiply(place(0, 0, 0, 0, 0.18, 0.16, 0.18)), { color: colour('#8a8a8a') });
    }
    for (let i = 0; i < 4; i++) {
      const [bx, bz] = alongX ? [x - 0.9 + (i % 2) * 0.2, z + 0.62 + Math.floor(i / 2) * 0.22] : [x + 0.62 + Math.floor(i / 2) * 0.22, z - 0.9 + (i % 2) * 0.2];
      batch.add('plain', BALLS, place(bx, y + 0.1, bz, 0, 0.2, 0.2, 0.2), { color: colour('#4a4a50') });
    }
  });
  kit.skin(cs(x + (alongX ? -1.0 : 0), y, z + (alongX ? 0 : -1.0), alongX ? 0.8 : 0.2, 0.18, alongX ? 0.2 : 0.8), 'wood', '#a07c58');
}
