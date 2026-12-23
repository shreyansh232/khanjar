// Houses north and north-west of the bazaar: the street from the old gate past the mosque, the lanes behind the cloth
// market, and the row that closes the square on the north. Compass: see types.ts.
import type { Vec2 } from '../layout';
import { house, type Gathering, type House } from './types';

export const NORTHSIDE_HOUSES: readonly House[] = [
  // Between the bazaar, the old gate and the mosque.
  house('ns-gate-e1', [-28, 45, -17, 56], 7.2, 'plaster', { shops: 'n', topping: 'kiosk' }),
  house('ns-gate-e2', [-41, 44.5, -30, 55.5], 6.4, 'brick', { shops: 'n', topping: 'awning' }),
  house('ns-gate-e3', [-54, 45.5, -43, 56], 7, 'sandstone', { shops: 'ne', topping: 'room' }),
  house('ns-gate-w1', [16, 45, 27, 57], 7.4, 'plaster', { shops: 'n', topping: 'room' }),
  // Behind the prayer hall.
  house('ns-hall1', [17, 63, 28, 74], 6.8, 'brick', { shops: 's', topping: 'loft' }),
  house('ns-hall2', [18, 76, 28.5, 87.5], 7.3, 'plaster', { topping: 'kiosk' }),
  house('ns-hall3', [17, 90, 27, 102], 6.2, 'plaster', { topping: 'awning' }),
  house('ns-hall4', [18, 104, 28, 117], 7, 'brick', { topping: 'awning' }),
  // The north row: behind the mosque and the square.
  house('ns-row1', [12, 123, 25, 134], 6.6, 'plaster', { topping: 'room' }),
  house('ns-row2', [-1, 124, 10, 135], 7.4, 'brick', { shops: 's' }),
  house('ns-row3', [-14, 123, -3, 134], 6.7, 'plaster', { shops: 's', topping: 'awning' }),
  house('ns-row4', [-28, 124, -16, 135], 7.5, 'sandstone', { shops: 's', topping: 'kiosk' }),
  house('ns-row5', [-41, 123, -30, 134], 6.6, 'plaster', { shops: 's', topping: 'loft' }),
  house('ns-row6', [-54, 124, -43, 135], 7.3, 'brick', { shops: 's', topping: 'room' }),
  house('ns-row7', [-74, 124, -62, 135], 6.8, 'plaster', { shops: 's', topping: 'kiosk' }),
  house('ns-row8', [-87, 123.5, -76, 134], 7.4, 'sandstone', { shops: 's' }),
  house('ns-row9', [-101, 124, -89, 135], 6.5, 'plaster', { shops: 's', topping: 'awning' }),
  house('ns-row10', [-114, 123.5, -103, 134], 7.2, 'brick', { shops: 's', topping: 'room' }),
  // The ghat street, between the mansion and the river steps.
  house('ns-ghat1', [-130, 121, -118, 133], 6.8, 'plaster', { shops: 's', topping: 'awning' }),
  house('ns-ghat2', [-143, 122, -132, 134], 7.4, 'sandstone', { shops: 's', topping: 'kiosk' }),
  house('ns-ghat3', [-156, 121, -145, 133], 6.5, 'plaster', { shops: 'se' }),
];

export const NORTHSIDE_PATHS: readonly (readonly Vec2[])[] = [
  [[0, 44], [0, 59], [-57, 58.5], [-62, 70]],
  [[0, 59], [15.5, 58.8], [15.5, 121.1], [-8, 121.2], [-58, 121.2]],
  [[-60, 120.5], [-110, 119.5], [-117, 113], [-158, 113]],
];

export const NORTHSIDE_GATHERINGS: readonly Gathering[] = [
  { at: [5.5, 59.5], count: 3, radius: 0.75 },
  { at: [-36, 121], count: 3, radius: 0.75 },
  { at: [-124, 117], count: 4, radius: 0.85 },
];
