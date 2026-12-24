// Houses north and north-west of the bazaar: the street from the old gate past the mosque, the lanes behind the cloth
// market, and the row that closes the square on the north. Compass: see types.ts.
import type { Vec2 } from '../layout';
import { house, type Gathering, type House } from './types';

export const NORTHSIDE_HOUSES: readonly House[] = [
  // Between the bazaar, the old gate and the mosque.
  house('ns-gate-e1', [-27.5, 44, -17, 54.6], 7.2, 'plaster', { shops: 'n', topping: 'kiosk' }),
  house('ns-gate-e2', [-38, 46.2, -27.5, 56.6], 6.4, 'brick', { shops: 'n', topping: 'storey' }),
  house('ns-gate-e3', [-51, 44.4, -40.2, 55], 7, 'sandstone', { shops: 'n', topping: 'room' }),
  house('ns-gate-e4', [-57.2, 47.6, -51, 56.4], 6.1, 'plaster', { shops: 'n' }),
  house('ns-gate-w1', [15.2, 44.4, 25.8, 55.4], 7.4, 'plaster', { shops: 'n', topping: 'awning' }),
  // Behind the prayer hall: two pairs that share a wall, and a corner house.
  house('ns-hall1', [17, 61.4, 27, 71.6], 6.8, 'brick', { shops: 's', topping: 'loft' }),
  house('ns-hall2', [18.8, 71.6, 28.4, 82.4], 7.3, 'plaster', { topping: 'kiosk' }),
  house('ns-hall3', [16.8, 84.6, 26.2, 94.2], 6.2, 'plaster', { topping: 'awning' }),
  house('ns-hall4', [19.8, 94.2, 28.4, 105], 7, 'brick', { topping: 'storey' }),
  house('ns-hall5', [17, 107.4, 26.6, 117.4], 6.7, 'sandstone', { shops: 'n', topping: 'bare' }),
  // The north row, behind the mosque and the square: built in twos and threes, with a covered way to a yard between.
  house('ns-row1', [12.6, 122.8, 21.4, 133], 6.6, 'plaster', { topping: 'room' }),
  house('ns-row2', [21.4, 124.6, 28.4, 136], 7.3, 'brick'),
  house('ns-row3', [0, 125, 10.4, 136], 7.4, 'brick', { shops: 's', topping: 'storey' }),
  house('ns-row4', [-10.5, 122.6, 0, 132.4], 6.7, 'plaster', { shops: 's', topping: 'awning' }),
  house('ns-row5', [-24, 125.8, -12.8, 136.6], 7.5, 'sandstone', { shops: 's', topping: 'kiosk' }),
  house('ns-row6', [-34, 122.8, -24, 133.4], 6.6, 'plaster', { shops: 's', topping: 'loft' }),
  house('ns-row7', [-43.4, 124.8, -34, 135.4], 7.1, 'plaster', { shops: 's', topping: 'storey' }),
  house('ns-row8', [-54, 123, -45.6, 134.4], 7.3, 'brick', { shops: 's', topping: 'room' }),
  house('ns-row9', [-72.5, 124.4, -62, 135.4], 6.8, 'plaster', { shops: 's', topping: 'kiosk' }),
  house('ns-row10', [-83, 122.8, -72.5, 133], 7.4, 'sandstone', { shops: 's' }),
  house('ns-row11', [-97, 125.4, -85.4, 136.4], 6.5, 'plaster', { shops: 's', topping: 'storey' }),
  house('ns-row12', [-108.4, 123, -97, 133.6], 7.2, 'brick', { shops: 's', topping: 'room' }),
  // The ghat street, between the mansion and the river steps.
  house('ns-ghat1', [-123.4, 121, -112.2, 132], 6.8, 'plaster', { shops: 's', topping: 'awning' }),
  house('ns-ghat2', [-135, 123.2, -123.4, 134.8], 7.4, 'sandstone', { shops: 's', topping: 'kiosk' }),
  house('ns-ghat3', [-148, 120.6, -137.4, 131.4], 6.5, 'plaster', { shops: 's' }),
  house('ns-ghat4', [-155.6, 122.6, -148, 133], 7, 'brick', { shops: 's' }),
];

export const NORTHSIDE_PATHS: readonly (readonly Vec2[])[] = [
  [[0, 44], [0, 59], [-57, 58.5], [-62, 70]],
  [[0, 59], [15.8, 58.8], [15.5, 66], [14.4, 88], [15.4, 121], [-8, 121.2], [-29, 120.5], [-58, 121.2]],
  [[-60, 120.5], [-110, 119.5], [-117, 113], [-158, 113]],
];

export const NORTHSIDE_GATHERINGS: readonly Gathering[] = [
  { at: [5.5, 59.5], count: 3, radius: 0.75 },
  { at: [-39, 121], count: 3, radius: 0.75 },
  { at: [-124, 117], count: 4, radius: 0.85 },
];
