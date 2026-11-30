// Small things that make a fortress read as lived-in: chhatri pavilions, wall torches, banners, flag poles
// and cannons. Solid ones are colliders (fortKit.ts); cloth and flame are ornament.
import { Color } from 'three';
import { place } from './batch';
import { cs, type Kit } from './fortKit';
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
  kit.skin(cs(px, y + 0.02, pz, 0.1, 0.3, 0.1), 'glow', FLAME);
}

/** A hanging banner on a cross-pole, in the plane facing (nx, nz). */
export function banner(kit: Kit, x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, color: string): void {
  const [sx, sz] = nx ? [0.04, w] : [w, 0.04];
  kit.skin(cs(x + nx * 0.06, y + h, z + nz * 0.06, nx ? 0.08 : w + 0.3, 0.07, nx ? w + 0.3 : 0.08), 'wood', '#c8a47c');
  kit.skin(cs(x + nx * 0.06, y, z + nz * 0.06, sx, h, sz), 'cloth', color);
  kit.skin(cs(x + nx * 0.07, y + h * 0.5 - 0.15, z + nz * 0.07, nx ? 0.05 : w * 0.4, 0.3, nx ? w * 0.4 : 0.05), 'brass', '#ffffff');
}

/** A tall flagstaff with a pennant streaming along +x. */
export function flagpole(kit: Kit, x: number, y: number, z: number, height: number, color: string): void {
  kit.skin(cs(x, y, z, 0.08, height, 0.08), 'wood', '#c8a47c');
  kit.skin(cs(x + 0.6, y + height - 0.8, z, 1.2, 0.7, 0.02), 'cloth', color);
  kit.skin(cs(x, y + height, z, 0.14, 0.14, 0.14), 'brass', '#ffffff');
}

/** A bronze cannon on a timber carriage, its barrel running along ±x or ±z (`alongX`). */
export function cannon(kit: Kit, x: number, y: number, z: number, alongX: boolean): void {
  const [w, d] = alongX ? [2.2, 0.9] : [0.9, 2.2];
  kit.solid(cs(x, y, z, w * 0.8, 0.55, d * 0.8), 'wood', '#c8a47c', { tag: 'fort-cannon' });
  kit.solid(cs(x, y + 0.55, z, alongX ? 2.6 : 0.5, 0.5, alongX ? 0.5 : 2.6), 'brass', '#6a5a3a', { tag: 'fort-cannon' });
  kit.skin(cs(x, y + 0.5, z, alongX ? 0.3 : 0.62, 0.07, alongX ? 0.62 : 0.3), 'brass', '#8a7a4a');
  for (const s of [-1, 1]) kit.skin(cs(x + (alongX ? 0 : s * 0.5), y, z + (alongX ? s * 0.5 : 0), alongX ? 0.9 : 0.1, 0.9, alongX ? 0.1 : 0.9), 'wood', '#a07c58');
}
