// The quarter south of the bazaar: courtyard houses on crooked lanes, blind alleys and a well under a pipal tree.
// Pelsaert: houses "hollow squares" with a court; Bernier: lanes narrow and crooked. The bazaar street runs into it
// from the north, jogs twice and comes out among the gardens. Compass: see types.ts.
import type { Vec2 } from '../layout';
import { house, type Gathering, type Haveli, type House, type Rect } from './types';

export const WELL: Vec2 = [-34, -70];
export const PIPAL: Vec2 = [-40, -73.5];

/** The yard of hv-merchant, where the clerk of the first contract meets his runner: no tree roofs it over. */
export const CLERK_COURT: Rect = [-27, -95, -18.5, -86.5];
/** Pressed cotton in that yard, [x, z, abreast, layers]: a stack to stand behind, and one bale to sit on. */
export const COURT_BALES: readonly (readonly [number, number, number, number])[] = [[-25.3, -88.4, 3, 3], [-25.9, -92.8, 1, 1]];

export const MOHALLA_HOUSES: readonly House[] = [
  // West of the lane's first stretch.
  house('mh-dyer', [3, -58.4, 13, -46.2], 6.6, 'plaster', { shops: 'ne', topping: 'awning' }),
  house('mh-potter', [13, -55, 21, -46.6], 5.6, 'brick', { shops: 'n' }),
  house('mh-clerk', [23.2, -59, 32.4, -47.8], 6.9, 'plaster', { topping: 'room' }),
  // East of it.
  house('mh-baker', [-13, -59, -3, -47.5], 6.4, 'brick', { shops: 'nw', topping: 'loft' }),
  house('mh-tailor', [-22.2, -56.4, -13, -45], 7.4, 'plaster', { shops: 'n', topping: 'kiosk' }),
  house('mh-saddler', [-35, -58.6, -24.4, -46.2], 6.5, 'sandstone', { shops: 'n', topping: 'storey' }),
  house('mh-scribe', [-44, -60.6, -35, -47.6], 7.2, 'plaster', { shops: 'n', topping: 'storey' }),
  house('mh-gunner', [-58, -60, -47.4, -48.6], 6.2, 'brick', { topping: 'awning' }),
  // Round the well.
  house('mh-east1', [-57, -75.4, -47.6, -62.2], 7, 'plaster', { topping: 'storey' }),
  house('mh-east2', [-58, -91.4, -46.2, -77.6], 6.1, 'brick'),
  house('mh-east3', [-44, -92, -35, -80.6], 7.3, 'plaster', { topping: 'awning' }),
  // West of the well, along the second stretch.
  house('mh-weaver', [12.5, -74.6, 23.4, -64.5], 6.7, 'plaster', { topping: 'awning' }),
  house('mh-midwife', [12.5, -87, 20, -74.6], 5.8, 'brick'),
  house('mh-corner', [25.6, -79, 34.6, -63.4], 7.1, 'sandstone', { shops: 'w', topping: 'kiosk' }),
  // South end.
  house('mh-smith', [-10.2, -100, -0.8, -90], 6.3, 'brick', { shops: 'w', topping: 'loft' }),
  house('mh-carter', [-12.7, -113.4, -1.6, -103.8], 5.7, 'plaster'),
  house('mh-hakim', [-22, -117, -12.7, -103.6], 7, 'plaster', { topping: 'storey' }),
  house('mh-south1', [-34.6, -116.4, -24, -104.6], 6.4, 'brick', { topping: 'awning' }),
  house('mh-south2', [-46.4, -110, -36.6, -94.4], 7.2, 'plaster', { topping: 'kiosk' }),
  house('mh-south3', [-59, -114.6, -48.6, -93.6], 6.2, 'brick', { topping: 'storey' }),
  house('mh-farm1', [24.2, -95, 33, -81], 6, 'brick', { topping: 'loft' }),
  house('mh-farm2', [22, -114, 32.6, -96.5], 5.6, 'plaster', { topping: 'storey' }),
];

export const MOHALLA_HAVELIS: readonly Haveli[] = [
  {
    id: 'hv-west', rect: [-7.5, -84.5, 10.5, -65], court: [-2, -78.5, 5, -70.5], heights: [6.8, 7.6, 6.9, 7],
    gate: 'e', gateAt: -74.5, style: 'plaster', toppings: ['kiosk', 'bare', 'awning', 'room'],
  },
  {
    id: 'hv-merchant', rect: [-32.5, -101, -13, -80.5], court: [-27, -95, -18.5, -86.5], heights: [7.4, 6.8, 7.8, 7],
    gate: 'n', gateAt: -23, style: 'sandstone', toppings: ['bare', 'kiosk', 'room', 'awning'],
  },
  {
    id: 'hv-south', rect: [4, -113, 22, -90], court: [9, -106, 16.5, -96.5], heights: [6.5, 7.1, 6, 6.6],
    gate: 'e', gateAt: -101.5, style: 'brick', toppings: ['awning', 'bare', 'bare', 'loft'],
  },
];

export const MOHALLA_PATHS: readonly (readonly Vec2[])[] = [
  [[0, -44], [0.5, -61.5], [-10, -62.5], [-10.3, -87.5], [1.5, -88.5], [1.8, -116]],
  [[34.8, -61], [11, -61.5], [-10, -62.5], [-24, -64], [-45.5, -62.5]],
  [[-45.6, -46], [-45.8, -62], [-44.6, -77.4], [-33.4, -79.2], [-33.4, -103], [-11.5, -102]],
];

export const MOHALLA_GATHERINGS: readonly Gathering[] = [
  { at: [-30.5, -67.5], count: 4, radius: 0.8 },
  { at: [-37, -76.5], count: 3, radius: 0.75 },
  { at: [1.5, -76], count: 3, radius: 0.75 },
  { at: [-16.5, -72], count: 3, radius: 0.8 },
];
