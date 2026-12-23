// Houses west of the bazaar: the sarai with the shops and dwellings that lean on it, and the blocks that make the cloth
// market's two lanes. What stands in their courts: sarai.ts and katra.ts. Compass: see types.ts.
import type { Vec2 } from '../layout';
import { house, type Gathering, type House, type Rect } from './types';

/** Roof height of the sarai's ranges. */
export const RANGE = 5.6;
/** Cells and the walks before them face the court; each range names the sides that do. */
const rangeOf = (id: string, rect: Rect, court: string): House => house(id, rect, RANGE, 'brick', { own: court });

export const RANGES: readonly House[] = [
  rangeOf('sr-east-n', [46, 6, 51, 27], 'w'),
  rangeOf('sr-east-s', [46, -20, 51, -6], 'w'),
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
  house('sr-lean2', [32, -26.5, 46, -16.4], 6.3, 'plaster', { topping: 'room' }),
  house('sr-lean3', [55, 26.5, 66, 34.5], 6.2, 'plaster', { shops: 'n', topping: 'awning' }),
];

export const SARAI_HOUSES: readonly House[] = [...RANGES, ...LEANERS];

export const SARAI_PATHS: readonly (readonly Vec2[])[] = [
  [[27, 1], [44, 0.6], [54, 0], [66, 3], [78, 12]],
  [[30, 38], [29.6, 15], [29.4, -16], [30, -40]],
  [[58, -14], [72, -19], [77, -8], [92, -2], [95, 18]],
];
export const SARAI_GATHERINGS: readonly Gathering[] = [
  { at: [43.8, 3.2], count: 3, radius: 0.75 }, { at: [57, 14], count: 4, radius: 0.85 }, { at: [70, -14.5], count: 3, radius: 0.8 }, { at: [79, 17.5], count: 3, radius: 0.75 },
];

export const KATRA_HOUSES: readonly House[] = [
  // The east lane.
  house('kt-n1', [37.2, 65, 48, 76], 6.4, 'plaster', { shops: 's', topping: 'awning' }),
  house('kt-n2', [48, 64.4, 57.5, 75], 7, 'brick', { shops: 'sw', topping: 'kiosk' }),
  house('kt-s1', [37.2, 50, 47, 61], 6.6, 'sandstone', { shops: 'n', topping: 'room' }),
  house('kt-s2', [47, 48.5, 56.5, 60.2], 7.2, 'plaster', { shops: 'n', topping: 'loft' }),
  house('kt-s3', [56.5, 50.5, 68, 59], 6.3, 'brick', { shops: 'n', topping: 'awning' }),
  // Round the dyers' court.
  house('kt-c1', [58.5, 77.5, 69, 88], 6.9, 'plaster', { shops: 's', topping: 'room' }),
  house('kt-c2', [69.5, 49, 80.5, 64.8], 7.3, 'sandstone', { shops: 'ne', topping: 'kiosk' }),
  // The west lane.
  house('kt-n3', [71, 69, 81, 80], 6.7, 'plaster', { shops: 'se', topping: 'awning' }),
  house('kt-n4', [81, 68.2, 90, 79], 6.1, 'brick', { shops: 's', topping: 'loft' }),
  house('kt-s4', [80.5, 53, 90, 65.4], 6.5, 'plaster', { shops: 'n', topping: 'bare' }),
];

export const KATRA_PATHS: readonly (readonly Vec2[])[] = [
  [[30.5, 60], [31, 63], [58, 62.3], [63.5, 66], [70, 66.8], [96, 66.8]],
  [[62, 74.5], [66, 70], [57, 62.6]],
];
export const KATRA_GATHERINGS: readonly Gathering[] = [
  { at: [61, 63], count: 4, radius: 0.85 }, { at: [44, 63], count: 3, radius: 0.7 }, { at: [79, 66.7], count: 3, radius: 0.7 },
];
