// How people use the open grounds of the city: where they walk, where they stand about and where guards go round. What
// is built on them: square.ts, mosque.ts, mansion.ts, ghat.ts, nakhas.ts, marbleYard.ts. Compass: see types.ts.
import { GHAT, MANSION, MANSION_AXIS as AXIS, RIVER_TERRACE } from './sites';
import { house, type House, type Life } from './types';

/** Which way a line of people looks. */
const LOOK = { n: 0, w: Math.PI / 2, s: Math.PI, e: -Math.PI / 2 } as const;

export const SQUARE_LIFE: Life = {
  paths: [
    [[-74, 34], [-74, 50], [-74, 72], [-82, 84], [-108, 90], [-110, 79], [-117, 75]],
    [[-109, 52], [-106, 66], [-94, 71], [-80, 90], [-62, 90]],
    [[-64, 54], [-64, 80], [-62, 100], [-66.4, 112.4], [-80, 115], [-108, 114]],
  ],
  gatherings: [
    { at: [-86, 101.9], count: 6, radius: 2.2 }, { at: [-74, 65.4], count: 3, radius: 0.7 }, { at: [-101.5, 61.5], count: 4, radius: 0.9 },
    { at: [-94, 106.4], count: 3, radius: 0.8 }, { at: [-61.5, 86], count: 3, radius: 0.8 },
    // Buyers at the pitches on the gate's side, then in the middle and before the mosque.
    { at: [-98, 60.6], count: 3, radius: 0.45, facing: LOOK.s }, { at: [-72.6, 57.4], count: 2, radius: 0.45, facing: LOOK.w },
    { at: [-75, 59.6], count: 2, radius: 0.4, facing: LOOK.e }, { at: [-72.8, 68.6], count: 2, radius: 0.4, facing: LOOK.w },
    { at: [-98, 78.2], count: 4, radius: 0.42, facing: LOOK.n }, { at: [-83.6, 82.7], count: 3, radius: 0.42, facing: LOOK.s },
    { at: [-104, 104.9], count: 3, radius: 0.42, facing: LOOK.n }, { at: [-90.4, 105.4], count: 2, radius: 0.42, facing: LOOK.n },
    { at: [-75.3, 98.8], count: 2, radius: 0.42, facing: LOOK.e }, { at: [-74.6, 109.2], count: 2, radius: 0.42, facing: LOOK.w },
    // At the arcades' counters, the water jars and in the shade of a neem.
    { at: [-95.4, 48.8], count: 3, radius: 0.5, facing: LOOK.s }, { at: [-106.4, 48.8], count: 2, radius: 0.45, facing: LOOK.s },
    { at: [-110.3, 95], count: 2, radius: 0.5, facing: LOOK.e }, { at: [-83.5, 74], count: 3, radius: 0.45, facing: LOOK.e },
    { at: [-104, 94.8], count: 3, radius: 0.7 },
  ],
  // The kotwal's men: one under the three-arched gate, one round the market.
  rounds: [
    { points: [[-74, 50], [-74, 36]], level: 0 },
    { points: [[-84, 56], [-94, 71], [-94, 84], [-78, 93], [-66, 80], [-66, 73]], level: 0, who: 'brute' },
  ],
};

const [E, S, W, N] = MANSION;
const RIVERSIDE = E + 24;
export const MANSION_LIFE: Life = {
  paths: [[[W + 4, AXIS], [W - 7, AXIS], [W - 9, AXIS - 3.4], [RIVERSIDE, AXIS - 3.4]]],
  gatherings: [],
  rounds: [
    { points: [[W - 8, AXIS - 6], [W - 8, S + 6], [RIVERSIDE, S + 6], [RIVERSIDE, AXIS - 6]], level: 0 },
    { points: [[W - 8, AXIS + 6], [W - 8, N - 6], [RIVERSIDE, N - 6], [RIVERSIDE, AXIS + 6]], level: 0, who: 'agile' },
    { points: [[E + 2.4, S + 8], [E + 2.4, N - 12]], level: RIVER_TERRACE },
    { points: [[W + 2.5, AXIS - 3.2], [W + 2.5, AXIS + 3.2]], level: 0 },
  ],
};

export const GHAT_LIFE: Life = {
  paths: [[[GHAT[2] + 14, 113], [GHAT[2] + 3, 118], [GHAT[2] + 3, 128]]],
  gatherings: [
    { at: [GHAT[2] + 10, 117.8], count: 4, radius: 0.9 },
    // Bathers up to the waist, on the steps and drying off above; washermen at their stones.
    { at: [-189.4, 121.6], count: 4, radius: 0.55, facing: LOOK.e, level: -0.45 }, { at: [-184.9, 115.6], count: 3, radius: 0.6, facing: LOOK.e, level: 0.9 },
    { at: [-187.2, 104.9], count: 3, radius: 1.05, facing: LOOK.e, level: 0.3 },
    { at: [-182.2, 118.2], count: 2, radius: 0.6, facing: LOOK.w, level: 1.45 }, { at: [-180.5, 126], count: 3, radius: 0.6, facing: LOOK.e, level: 2 },
    { at: [-173, 122.6], count: 4, radius: 0.9, level: 2.7 }, { at: [-171.4, 113], count: 3, radius: 0.8, level: 2.7 },
    // Buying flowers and jars on the way down.
    { at: [-127, 109], count: 3, radius: 0.42, facing: LOOK.s }, { at: [-143.4, 108.8], count: 3, radius: 0.45, facing: LOOK.s }, { at: [-132.6, 109.5], count: 2, radius: 0.42, facing: LOOK.s },
  ],
  rounds: [],
};

export const NAKHAS_LIFE: Life = {
  paths: [
    [[-61.5, -46], [-88, -47], [-95.5, -64], [-95.4, -83], [-97.2, -84.6], [-97, -88.8], [-83.5, -90], [-61, -98]],
    [[-88, -47], [-128, -46.5], [-130, -78], [-127, -92], [-116, -95], [-107.5, -94.6], [-97, -88.8]],
    // Down to the tent-makers' camp and along it.
    [[-107.5, -94.6], [-109.6, -105], [-108.6, -115], [-97, -115], [-79, -115.6], [-75, -115.8]],
  ],
  gatherings: [
    // Round the heaps of nakhasGoods.ts: baskets, fodder, saddles, the elephants' leaves, brass, canvas and cotton.
    { at: [-94.4, -53.6], count: 5, radius: 1.95 }, { at: [-88.2, -66.8], count: 3, radius: 1.9 }, { at: [-108.6, -81.8], count: 4, radius: 1.9 },
    { at: [-117.2, -87.8], count: 3, radius: 2.1 }, { at: [-81.8, -94.4], count: 3, radius: 1.75 },
    { at: [-90.4, -110.4], count: 4, radius: 2.1 }, { at: [-69.6, -66.8], count: 3, radius: 1.75 },
    // Looking the animals over, one camel from close by and the rest from outside the rails, and gaping at the elephants.
    { at: [-78, -49.2], count: 4, radius: 0.55, facing: LOOK.s }, { at: [-109, -62.6], count: 3, radius: 2 },
    { at: [-93, -91.6], count: 3, radius: 0.5, facing: LOOK.s }, { at: [-105.6, -75.4], count: 3, radius: 0.55, facing: LOOK.w },
    { at: [-118.9, -74.4], count: 5, radius: 0.5, facing: LOOK.s }, { at: [-73.4, -82], count: 3, radius: 0.5, facing: LOOK.w },
  ],
  rounds: [],
};

/** The yard's one house: Rai Mukund keeps his ledgers above and his eye on the blocks below. */
export const MARBLE_HOUSES: readonly House[] = [house('my-house', [-146.5, -90, -136.5, -80], 7.2, 'plaster', { shops: 'n', topping: 'kiosk' })];

export const MARBLE_LIFE: Life = {
  paths: [
    [[-130, -46.5], [-153, -47], [-153.5, -63.5], [-164.5, -65], [-172, -63], [-180, -63.4]],
    [[-153.5, -63.5], [-153.2, -93], [-170, -93.5], [-179, -79]],
  ],
  // Masons round the column shafts, a stack by the road and the cap of a dome.
  gatherings: [{ at: [-155.4, -97.4], count: 3, radius: 2.7 }, { at: [-160, -51.5], count: 4, radius: 2.1 }, { at: [-174.5, -66], count: 3, radius: 1.9 }],
  rounds: [],
};
