// Numbers of the climbing clips in animations.glb, printed by the tool that makes them (tools/clips/build.py): when each
// hand and foot is on its hold, and how the body rises or travels. Planned from the game's ledges (tools/clips/push.py,
// shimmy.py and top.py).

export interface ReachTiming {
  /** Seconds the clip lasts. */
  duration: number;
  /** Share of the clip (0..1) at which each hand and foot lets go of its hold and lands on the next: */
  lead: readonly [off: number, on: number];
  trail: readonly [off: number, on: number];
  /** the feet may step more than once; a step that starts at 0.8 or later only settles, and may be cut short */
  feet: { L: ReadonlyArray<readonly [off: number, on: number]>; R: ReadonlyArray<readonly [off: number, on: number]> };
  /** How much of the rise is done at evenly spaced moments of the clip, 0 at the first, 1 at the last. */
  rise: readonly number[];
}

/** The reach whose right hand leads (Reach_Up_R). */
const RIGHT: ReachTiming = {
  duration: 1.667,
  lead: [0.17, 0.58],
  trail: [0.57, 0.8],
  feet: { L: [[0.16, 0.38], [0.53, 0.77], [0.805, 1]], R: [[0, 0.16], [0.38, 0.53]] },
  rise: [
    0, 0, 0, 0, 0, 0, 0.001, 0.007, 0.019, 0.041, 0.072, 0.112, 0.163, 0.222,
    0.289, 0.361, 0.438, 0.516, 0.593, 0.668, 0.738, 0.802, 0.858, 0.905, 0.942, 0.969, 0.987, 0.996,
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
  ],
};

/** Reach_Up_R and its mirror image, Reach_Up_L. */
export const REACH_UP: { R: ReachTiming; L: ReachTiming } = {
  R: RIGHT,
  L: { ...RIGHT, feet: { L: RIGHT.feet.R, R: RIGHT.feet.L } },
};

export interface ShimmyTiming {
  /** Seconds one step lasts. */
  duration: number;
  /** Share of the step (0..1) at which each hand and foot lets go of its hold and lands on the next: */
  lead: readonly [off: number, on: number];
  trail: readonly [off: number, on: number];
  feet: { L: readonly [off: number, on: number]; R: readonly [off: number, on: number] };
  /** How much of the step he has travelled at evenly spaced moments, 0 at the first, 1 at the last. */
  travel: readonly number[];
}

/** The step to his left (Shimmy_L, and Shimmy_Free_L with his legs hanging); planned in tools/clips/shimmy.py. */
const LEFT: ShimmyTiming = {
  duration: 0.433,
  lead: [0.08, 0.42],
  trail: [0.55, 0.9],
  feet: { L: [0.18, 0.48], R: [0.62, 0.92] },
  travel: [
    0, 0.038, 0.077, 0.118, 0.162, 0.21, 0.262, 0.318, 0.377, 0.438,
    0.5, 0.562, 0.623, 0.682, 0.738, 0.79, 0.838, 0.882, 0.923, 0.962, 1,
  ],
};

/** The step each way, by the hand that leads; the one to his right is the other's mirror image. */
export const SHIMMY: { L: ShimmyTiming; R: ShimmyTiming } = {
  L: LEFT,
  R: { ...LEFT, feet: { L: LEFT.feet.R, R: LEFT.feet.L } },
};

export interface MantleTiming {
  /** Seconds the clip lasts. */
  duration: number;
  /** Share of the clip (0..1) at which each hand lets go of the ledge, lands on the parapet and pushes off it. */
  hands: Record<'L' | 'R', readonly [off: number, on: number, gone: number]>;
  /** His feet step up the wall as he pulls; then each leaves it for good: the right onto the parapet, the left past it. */
  steps: Record<'L' | 'R', ReadonlyArray<readonly [off: number, on: number]>>;
  offWall: Record<'L' | 'R', number>;
  lands: Record<'L' | 'R', number>;
  /** Where hands and feet hold, m from where he hung: to his left, over the roof and toward the wall. */
  holds: Record<'handL' | 'handR' | 'footL' | 'footR', readonly [number, number, number]>;
  /** How much of the way up, and of the way in over the wall, at evenly spaced moments. */
  rise: readonly number[];
  travel: readonly number[];
}

export const MANTLE: MantleTiming = {
  duration: 1.2,
  hands: { L: [0.33, 0.44, 0.68], R: [0.18, 0.32, 0.68] },
  steps: { L: [[0.1, 0.2], [0.26, 0.34], [0.42, 0.48]], R: [[0.02, 0.12], [0.16, 0.26], [0.34, 0.42]] },
  offWall: { L: 0.62, R: 0.5 },
  lands: { L: 0.86, R: 0.66 },
  holds: {
    handL: [0.21, 0.245, 0.39],
    handR: [-0.21, 0.245, 0.39],
    footL: [0.109, 0.095, 1.262],
    footR: [-0.12, 0.29, 0.44],
  },
  rise: [
    0, 0.003, 0.028, 0.084, 0.148, 0.194, 0.238, 0.284, 0.332, 0.381, 0.433, 0.489, 0.542, 0.588, 0.628, 0.664,
    0.695, 0.72, 0.741, 0.763, 0.793, 0.828, 0.862, 0.892, 0.919, 0.943, 0.962, 0.977, 0.989, 0.997, 1,
  ],
  travel: [
    0, -0.004, -0.029, -0.078, -0.117, -0.116, -0.09, -0.054, -0.018, 0.008, 0.024, 0.034, 0.042, 0.05, 0.055, 0.059,
    0.071, 0.089, 0.113, 0.153, 0.217, 0.304, 0.398, 0.495, 0.598, 0.699, 0.782, 0.845, 0.898, 0.948, 1,
  ],
};
