// A nobleman's walled garden north of the cloth market. The wall has been moved out twice as he bought his neighbours'
// ground, so its line steps; two houses lean on it by the gate. Inside, all is in order: four quarters, water, and an
// open pavilion of twelve pillars where the walks cross.
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import type { BoxSpec } from '../fortLayout';
import { UNIT_BOX, archHeight } from '../shapes';
import { charbagh, gardenPlants, type Garden } from './charbagh';
import { STONE, type CityKit } from './cityKit';
import { cuspedScreen } from './forms';
import { gateLeaves, greatGate, octTower, type GateSpec } from './gateworks';
import { archRow, floor, steps } from './parts';
import { roofKiosk } from './toppings';
import type { TreeSpec } from './trees';
import type { Side } from './types';
import { haystack, mudHut } from './yard';

const H = 5.4;
const LAYOUT: Garden = { rect: [46, 100, 90, 125], cx: 68, cz: 112.5, heart: 7.2, seed: 1652 };

const GATE: GateSpec = {
  id: 'garden-gate', x: 39.4, z: 112, through: 'x', width: 8, depth: 3.4, height: 8.4,
  openings: [{ at: 0, half: 1.5, soffit: 4.6 }], kiosks: 2, domes: 'marble', climb: 'e',
};

/** Lengths of wall: footprint and the faces that look out and in; short links between them carry no holds. */
const WALLS: readonly (readonly [id: string, x0: number, z0: number, x1: number, z1: number, faces: string])[] = [
  ['gd-s1', 38.7, 95, 58, 96.3, 'sn'], ['gd-link1', 56.7, 92, 58, 95, ''], ['gd-s2', 58, 92, 80, 93.3, 'sn'], ['gd-link2', 78.7, 93.3, 80, 97.8, ''],
  ['gd-s3', 80, 96.5, 96.3, 97.8, 'sn'], ['gd-w', 95, 97.8, 96.3, 131, 'we'], ['gd-n1', 62, 131, 96.3, 132.3, 'ns'], ['gd-link3', 60.7, 127.5, 62, 132.3, ''],
  ['gd-n2', 38.7, 127.5, 60.7, 128.8, 'ns'], ['gd-e1', 38.7, 96.3, 40, 108, 'ew'], ['gd-e2', 38.7, 116, 40, 127.5, 'ew'],
];

export const gardenTrees = (): TreeSpec[] => [
  ...gardenPlants(LAYOUT), { species: 'neem', x: 86, z: 94.2, h: 9 }, { species: 'palm', x: 52, z: 133, h: 10 }, { species: 'palm', x: 48.5, z: 132, h: 8.4 },
];

export function addGarden(kit: CityKit): void {
  greatGate(kit, GATE);
  gateLeaves(kit, GATE, false);
  for (const [id, x0, z0, x1, z1, faces] of WALLS) wall(kit, id, [x0, 0, z0, x1, H, z1], faces);
  for (const [x, z] of [[95.4, 131.4], [95.4, 97.4], [39.6, 95.8]] as const) octTower(kit, `gd-tower${x}${z}`, x, z, 1.9, 8, STONE.red);
  charbagh(kit, LAYOUT);
  pavilion(kit, LAYOUT.cx, LAYOUT.cz);
  // The gardeners live in the notch outside the wall, with the season's leaves and straw.
  mudHut(kit, 88.5, 93.2, 4.2, 3.4, 's');
  mudHut(kit, 93.4, 91.4, 3.4, 3.6, 'e');
  haystack(kit, 44, 132.2, 1.5, 3);
}

function wall(kit: CityKit, id: string, box: BoxSpec, faces: string): void {
  if (!faces) kit.mass(box, 'plaster', '#dfc79c', id);
  else kit.climbable(id, box, 'plaster', '#dfc79c', faces, STONE.red);
  const along = faces.includes('s');
  for (const side of [...faces] as Side[]) {
    const line = { s: box[2], n: box[5], w: box[3], e: box[0] }[side];
    const [from, to] = along ? [box[0] + 1, box[3] - 1] : [box[2] + 1, box[5] - 1];
    archRow(kit, { side, line, from, to, y: 0.7, bay: 3.2, open: 1.6, spring: 1.1, color: '#dfc79c', trim: STONE.red, shade: 'niche', wall: 'plaster', depth: 0.12 });
  }
  kit.skin([box[0] - 0.12, H, box[2] - 0.12, box[3] + 0.12, H + 0.12, box[5] + 0.12], 'sandstone', STONE.buff);
}

/** Baradari: "twelve doors", three open arches on every side, a deep sunshade and a kiosk at each corner of the roof. */
function pavilion(kit: CityKit, cx: number, cz: number): void {
  const [half, deck, roof] = [4.6, 0.96, 4.7];
  kit.solid(cs(cx, 0, cz, 12.6, 0.48, 12.6), 'sandstone', STONE.red, { tag: 'pavilion' });
  kit.solid(cs(cx, 0.48, cz, 10.8, 0.48, 10.8), 'sandstone', STONE.red, { tag: 'pavilion' });
  floor(kit, [cx - 5.4, cz - 5.4, cx + 5.4, cz + 5.4], deck + 0.012, 'marble', '#efe4cf');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) steps(kit, { up: sx > 0 ? 'e' : 'w', rect: sx > 0 ? [cx + 5.4, cz + sz * 3.4 - 1.2, cx + 7.4, cz + sz * 3.4 + 1.2] : [cx - 7.4, cz + sz * 3.4 - 1.2, cx - 5.4, cz + sz * 3.4 + 1.2], y0: 0, y1: deck });
  const pitch = (half * 2) / 3;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    if (i % 3 && j % 3) continue;
    kit.solid(cs(cx - half + i * pitch, deck, cz - half + j * pitch, 0.42, roof - deck - 0.4, 0.42), 'marble', STONE.cream, { tag: 'pillar' });
  }
  const arch = cuspedScreen(pitch - 0.42, roof - deck - 0.55 - archHeight(pitch - 0.42, 0), 0.21, 0.24);
  kit.deco((batch) => {
    for (const turn of [0, 1, 2, 3]) for (let i = 0; i < 3; i++) {
      const at = place(cx, deck, cz, (turn * Math.PI) / 2).multiply(place(-half + pitch * (i + 0.5), 0, half - 0.12));
      batch.add('marble', arch.frame, at, { color: colour(STONE.cream) });
      batch.add('marble', arch.line, at, { color: colour(STONE.white) });
    }
    batch.add('sandstone', UNIT_BOX, place(cx, roof - 0.42, cz, 0, 11.6, 0.1, 11.6), { color: colour(STONE.buff) });
  });
  kit.mass([cx - 4.9, roof - 0.4, cz - 4.9, cx + 4.9, roof, cz + 4.9], 'sandstone', STONE.red, 'garden-pavilion');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) roofKiosk(kit, cx + sx * 3.7, roof, cz + sz * 3.7, true, 0.85);
  // A narrow stair up the north side, as such pavilions have, for the ladies and the gardener's boy.
  steps(kit, { up: 'e', rect: [cx - 5, cz + 5, cx + 2.4, cz + 6.2], y0: deck, y1: roof - 0.05 });
}
