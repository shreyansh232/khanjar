// Life on the roofs: chhatri pavilions, rope beds and water jars on the terraces, and the jali skylight over
// the daftar. Roofs link into a route (fortBlocks.ts STAIRS), so what stands up here collides like anything else.
import { cs, type Kit } from './fortKit';
import { pavilion } from './fortDetail';
import { charpai, jar, rug } from './fortFurnish';
import { brokenLattice } from './fortDarkHall';
import { DAFTAR } from './fortPalaceRooms';

const BUFF = '#d9b48a';

export function addRoofLife(kit: Kit): void {
  const pavilions: Array<[number, number, number]> = [
    [-161, 7.7, 22.5], [-135, 7.7, 22], [-159, 6, 8], [-160, 6, -20], [-146, 6, -18], [-84.2, 6, 17.5], [-113.5, 7.7, -20], [-113, 6, 19],
  ];
  for (const [x, y, z] of pavilions) pavilion(kit, x, y, z, 1.3, y < 7);
  kit.lift(7.7, () => {
    charpai(kit, -138, 17.5, 1, 2);
    jar(kit, -134.5, 18.2, 0.5, 0.8);
    jar(kit, -134.5, 19.2, 0.4, 0.7);
    rug(kit, -138, 17.5, 1.6, 2.6, '#d8c9a8', 0.46);
  });
  kit.lift(6, () => {
    charpai(kit, -141, -19, 0, 1);
    jar(kit, -156, 3, 0.5, 0.8);
    jar(kit, -156.9, 3.9, 0.4, 0.7);
    charpai(kit, -89, -23, 0, 3);
    jar(kit, -86, -22.4, 0.5, 0.8);
    jar(kit, -116, 17, 0.5, 0.8);
    charpai(kit, -85, 14, 1, 5);
  });
  roofGear(kit);
  skylight(kit);
  brokenLattice(kit, 6);
}

/** Palace roof: a water tank on a brick stand, a pigeon cote and carpets airing on racks. */
function roofGear(kit: Kit): void {
  const y = 7.7;
  kit.add(cs(-150.5, y, 16.8, 1.5, 0.7, 1.5), 'brick', '#b05a3c', { hit: 'prop', tag: 'fort-tank', round: true });
  kit.add(cs(-150.5, y + 0.7, 16.8, 1.7, 1.0, 1.7), 'plain', '#7a8a8e', { hit: 'prop', tag: 'fort-tank', round: true });
  kit.skin(cs(-150.5, y + 1.7, 16.8, 1.8, 0.1, 1.8), 'wood', '#a07c58', { round: true });
  kit.solid(cs(-161.8, y, 16.8, 1.2, 1.8, 1.2), 'plaster', '#efe4cc', { tag: 'fort-cote' });
  kit.skin(cs(-161.8, y + 1.8, 16.8, 1.5, 0.12, 1.5), 'sandstone', '#d9b48a');
  kit.skin(cs(-161.8, y + 1.92, 16.8, 0.9, 0.5, 0.9), 'sandstone', '#d9b48a');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (const [dx, dz] of [[0.61, 0], [-0.61, 0], [0, 0.61], [0, -0.61]]) {
    kit.skin(cs(-161.8 + dx + (dz ? (c - 1) * 0.3 : 0), y + 0.35 + r * 0.5, 16.8 + dz + (dx ? (c - 1) * 0.3 : 0), dx ? 0.03 : 0.16, 0.18, dx ? 0.16 : 0.03), 'dark', '#ffffff');
  }
  for (const x of [-147.5, -143.2]) {
    for (const s of [-1, 1]) kit.solid(cs(x + s * 1.2, y, 21.5, 0.12, 1.9, 0.12), 'wood', '#a07c58', { tag: 'fort-rack' });
    kit.skin(cs(x, y + 1.85, 21.5, 2.5, 0.08, 0.1), 'wood', '#a07c58');
    kit.skin(cs(x, y + 0.7, 21.5, 2.2, 1.15, 0.06), 'carpet', x < -145 ? '#a3302a' : '#2c4a7a');
    kit.skin(cs(x, y + 0.2, 21.9, 1.6, 0.3, 0.3), 'carpet', '#d08a2a');
  }
}

/** A stone kerb round the hole in the daftar's roof, jali screens on three sides and a propped shutter on the fourth. */
function skylight(kit: Kit): void {
  const [cx, y, cz] = DAFTAR.skylight;
  const h = 1.2 + 0.05;
  const [x0, x1, z0, z1] = [cx - h, cx + h, cz - h, cz + h];
  kit.solid([x0 - 0.3, y, z0 - 0.3, x1 + 0.3, y + 0.3, z0], 'sandstone', BUFF, { tag: 'fort-skylight' });
  kit.solid([x0 - 0.3, y, z1, x1 + 0.3, y + 0.3, z1 + 0.3], 'sandstone', BUFF, { tag: 'fort-skylight' });
  kit.solid([x0 - 0.3, y, z0, x0, y + 0.3, z1], 'sandstone', BUFF, { tag: 'fort-skylight' });
  kit.solid([x1, y, z0, x1 + 0.3, y + 0.3, z1], 'sandstone', BUFF, { tag: 'fort-skylight' });
  for (const [a, b, c, d] of [[x0 - 0.3, z1, x1 + 0.3, z1 + 0.3], [x0 - 0.3, z0, x0, z1], [x1, z0, x1 + 0.3, z1]]) {
    kit.solid([a, y + 0.3, b, c, y + 1.4, d], 'jali', BUFF, { tag: 'fort-skylight' });
  }
  kit.skin(cs(cx, y + 1.4, z1 + 0.15, 2.9, 0.1, 0.5), 'sandstone', BUFF);
  kit.skin([x0, y + 0.3, z0 - 0.6, x1, y + 0.36, z0 - 0.05], 'wood', '#c8a47c');
}
