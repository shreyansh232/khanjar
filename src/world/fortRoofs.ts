// Life on the roofs: chhatri pavilions, rope beds and water jars on the terraces, and the jali skylight over
// the daftar. Roofs link into a route (fortBlocks.ts STAIRS), so what stands up here collides like anything else.
import { cs, type Kit } from './fortKit';
import { pavilion } from './fortDetail';
import { charpai, jar, rug } from './fortFurnish';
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
  skylight(kit);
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
