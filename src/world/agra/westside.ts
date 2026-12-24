// Houses west of the bazaar: the sarai with the shops and dwellings that lean on it, and the blocks that make the cloth
// market's two lanes. What stands in their courts: sarai.ts and katra.ts. Compass: see types.ts.
import type { Vec2 } from '../layout';
import { house, type Gathering, type House, type Rect, type Round } from './types';

/** Roof height of the sarai's ranges. */
export const RANGE = 5.6;
/** Cells and the walks before them face the court: the first of `own`. Any other side named there is the gate's flank, left plain. */
const rangeOf = (id: string, rect: Rect, own: string): House => house(id, rect, RANGE, 'brick', { own, family: 'sarai' });

export const RANGES: readonly House[] = [
  rangeOf('sr-east-n', [46, 6, 51, 27], 'ws'),
  rangeOf('sr-east-s', [46, -20, 51, -6], 'wn'),
  rangeOf('sr-south-e', [46, -26, 64, -20], 'n'),
  rangeOf('sr-south-w', [64, -30, 80, -24.5], 'n'),
  rangeOf('sr-west-s', [80, -30, 86, -8], 'e'),
  rangeOf('sr-west-n', [84, 6, 89.5, 24], 'e'),
  rangeOf('sr-north-w', [68, 22, 84, 27.5], 's'),
  rangeOf('sr-north-e', [51, 20.5, 68, 26.5], 's'),
];

const LEANERS: readonly House[] = [
  house('sr-shop1', [31.5, 4.6, 42, 14.5], 6.8, 'plaster', { shops: 'se', topping: 'awning' }),
  house('sr-lean1', [33, 16.2, 46, 26], 6.1, 'brick', { shops: 'e', topping: 'loft' }),
  house('sr-shop2', [30.8, -14.5, 41, -4.4], 7.1, 'sandstone', { shops: 'ne', topping: 'kiosk' }),
  house('sr-lean2', [32, -26.5, 46, -16.4], 6.3, 'plaster', { topping: 'storey' }),
  house('sr-lean3', [55, 26.5, 66, 34.5], 6.2, 'plaster', { shops: 'n', topping: 'awning' }),
];

/** The lane between the inn and the cloth market: two houses that make it bend. */
const LANE_HOUSES: readonly House[] = [
  house('sr-lane1', [68.5, 37.6, 79.5, 46.2], 6.6, 'plaster', { shops: 'n', topping: 'storey' }),
  house('sr-lane2', [79.5, 35.8, 90, 45], 6, 'brick', { topping: 'awning' }),
];

export const SARAI_HOUSES: readonly House[] = [...RANGES, ...LEANERS, ...LANE_HOUSES];

export const SARAI_PATHS: readonly (readonly Vec2[])[] = [
  [[27, 1], [44, 0.6], [54, 0], [66, 3], [76.6, 6.4], [79.6, 11]],
  [[30, 38], [29.6, 15], [29.4, -16], [30, -40]],
  [[58, -14], [71.6, -18], [74.9, -14.6], [78, -8], [91.6, -2], [91.6, 6]],
];
export const SARAI_GATHERINGS: readonly Gathering[] = [
  { at: [43.8, 3.2], count: 3, radius: 0.75 },
  // Round the cotton, a camel's load, the saddles and the spices set down in the court (sarai.ts).
  { at: [57.4, 13.2], count: 2, radius: 1.8 }, { at: [79.4, 3.8], count: 2, radius: 1.9 }, { at: [64.6, -12.6], count: 3, radius: 1.8 }, { at: [80, 16.4], count: 3, radius: 1.7 },
];
/** The gatekeeper: arms are taken in at dusk, and he walks between gate and well to see that they are. */
export const SARAI_ROUNDS: readonly Round[] = [{ points: [[29.6, 3], [44, 0.6], [54, 0]], level: 0 }];

export const KATRA_HOUSES: readonly House[] = [
  // The east lane: lime-washed on both sides, for the light.
  house('kt-n1', [37.2, 65, 48, 76], 6.4, 'plaster', { shops: 's', topping: 'awning' }),
  house('kt-n2', [48, 64.4, 57.5, 75], 7, 'plaster', { shops: 'sw', topping: 'kiosk' }),
  house('kt-s1', [37.2, 50, 47, 61], 6.6, 'plaster', { shops: 'n', topping: 'storey' }),
  house('kt-s2', [47, 48.5, 56.5, 60.2], 7.2, 'plaster', { shops: 'n', topping: 'loft' }),
  house('kt-s3', [56.5, 50.5, 68, 59], 6.3, 'brick', { shops: 'n', topping: 'awning' }),
  // Round the dyers' court.
  house('kt-c1', [58.5, 77.5, 69, 88], 6.9, 'plaster', { shops: 's', topping: 'storey' }),
  house('kt-c2', [69.5, 49, 80.5, 64.8], 7.3, 'sandstone', { shops: 'ne', topping: 'kiosk' }),
  // The west lane.
  house('kt-n3', [71, 69, 81, 80], 6.7, 'plaster', { shops: 'se', topping: 'awning' }),
  house('kt-n4', [81, 68.2, 90, 79], 6.1, 'brick', { shops: 's', topping: 'loft' }),
  house('kt-s4', [80.5, 53, 90, 65.4], 6.5, 'plaster', { shops: 'n', topping: 'storey' }),
];

export const KATRA_PATHS: readonly (readonly Vec2[])[] = [
  [[30.5, 60], [31, 63], [58, 62.3], [63.5, 66], [70, 66.8], [96, 66.8]],
  [[63.6, 74.5], [66, 70], [57, 62.6]],
];
export const KATRA_GATHERINGS: readonly Gathering[] = [
  { at: [61, 63], count: 4, radius: 0.85 }, { at: [44, 63], count: 3, radius: 0.7 }, { at: [79, 66.7], count: 3, radius: 0.7 },
];
export const KATRA_ROUNDS: readonly Round[] = [{ points: [[31, 63], [58, 62.3]], level: 0 }];

/** Two houses that lean on the walled garden either side of its gate. */
export const GARDEN_HOUSES: readonly House[] = [
  house('gd-lean1', [31, 97, 38.7, 106.6], 6, 'plaster', { shops: 's', topping: 'awning', own: 'w' }),
  house('gd-lean2', [31.8, 117.6, 38.7, 128], 6.4, 'brick', { topping: 'loft', own: 'w' }),
];
export const GARDEN_PATHS: readonly (readonly Vec2[])[] = [
  [[30, 92], [29.6, 112], [43.5, 112], [43.5, 98.6], [60, 98.4]], [[33, 90], [56, 90], [76, 90.2]], [[29.6, 112], [29.6, 132], [41, 134.6], [58, 134.6]],
];
export const GARDEN_GATHERINGS: readonly Gathering[] = [{ at: [34.6, 109.6], count: 3, radius: 0.75 }];

/** From the mohalla's last lane through the village to the fields; and up to the west road. */
export const FIELD_PATHS: readonly (readonly Vec2[])[] = [
  [[34.8, -61], [46, -61.4], [53.8, -61.6], [54.2, -70], [57, -73.4], [71, -74], [74.6, -82], [75, -90], [84, -97], [90, -118]],
  [[57, -73.4], [67.8, -70.4], [67.8, -58], [69, -45]],
  [[71, -74], [92, -73]],
];
/** The toll clerk's man, up and down before the bar. */
export const TOLL_ROUNDS: readonly Round[] = [{ points: [[91, -44.6], [91, -39.4]], level: 0 }];
