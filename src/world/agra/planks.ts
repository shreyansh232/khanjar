// Boards laid from roof to roof where a street is too wide to jump: with them a runner can go from the bazaar over any
// of the new quarters without coming down. Each rests on two terraces of nearly one height.
import type { Vec2 } from '../layout';
import type { CityKit } from './cityKit';
import { plank } from './parts';

export const PLANKS: readonly (readonly [from: Vec2, to: Vec2, y: number])[] = [
  // The bazaar to the mohalla, over the lane's first stretch, and on to the courtyard houses.
  [[8, -40], [8, -46.2], 6.6], [[6, -58.4], [6, -65], 6.75], [[6, -84.5], [6, -90], 6.75], [[-7.5, -82], [-13, -82], 7.2],
  // The bazaar to the streets round the mosque.
  [[-22, 40], [-22, 44], 7.15], [[22, 40], [22, 44.4], 7.3], [[22, 55.4], [22, 61.4], 7.15], [[19, 117.4], [19, 122.8], 6.7],
  // Along the north row, over the city road and the head of the ghat street.
  [[-54, 129], [-62, 129], 7.1], [[-108.4, 127], [-112.2, 127], 7.05],
  // Over the way to the sarai's gate.
  [[36, -4.4], [36, 4.6], 7], [[28, 9.5], [31.5, 9.5], 7], [[28, -9.5], [30.8, -9.5], 7.05],
  // Over the cloth market's lanes.
  [[52, 60.2], [52, 64.4], 7.15], [[76.4, 64.8], [76.4, 69], 7.05], [[57.5, 73.8], [60, 77.5], 7.02],
];

export function addPlanks(kit: CityKit): void {
  for (const [from, to, y] of PLANKS) plank(kit, from, to, y);
}
