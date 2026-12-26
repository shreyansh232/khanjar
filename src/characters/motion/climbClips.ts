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
  /** His feet step up the wall as he pulls; then each leaves it for good. */
  steps: Record<'L' | 'R', ReadonlyArray<readonly [off: number, on: number]>>;
  offWall: Record<'L' | 'R', number>;
  /** The right foot stands on the parapet between these. */
  onParapet: readonly [on: number, off: number];
  lands: Record<'L' | 'R', number>;
  /** Where hands and feet hold, m from where he hung: to his left, over the roof and toward the wall. */
  holds: Record<'handL' | 'handR' | 'perch' | 'footL' | 'footR', readonly [number, number, number]>;
  /** How much of the way up, and of the way in over the wall, at evenly spaced moments. */
  rise: readonly number[];
  travel: readonly number[];
}

export const MANTLE: MantleTiming = {
  duration: 1.2,
  hands: { L: [0.33, 0.44, 0.8], R: [0.18, 0.32, 0.76] },
  steps: { L: [[0.1, 0.2], [0.26, 0.36]], R: [[0.02, 0.12], [0.16, 0.26]] },
  offWall: { L: 0.46, R: 0.42 },
  onParapet: [0.7, 0.86],
  lands: { L: 0.86, R: 0.98 },
  holds: {
    handL: [0.21, 0.245, 0.39],
    handR: [-0.21, 0.245, 0.39],
    perch: [-0.37, 0.29, 0.44],
    footL: [0.239, 0.089, 1.122],
    footR: [-0.176, 0.089, 0.691],
  },
  rise: [
    0, 0.003, 0.028, 0.084, 0.148, 0.194, 0.238, 0.284, 0.331, 0.38, 0.432, 0.487, 0.54, 0.588, 0.632, 0.673,
    0.704, 0.723, 0.731, 0.736, 0.737, 0.74, 0.762, 0.81, 0.859, 0.894, 0.921, 0.954, 0.984, 0.998, 1,
  ],
  travel: [
    0, -0.001, -0.006, -0.015, -0.022, -0.014, 0.025, 0.077, 0.13, 0.17, 0.195, 0.211, 0.225, 0.242, 0.261, 0.28,
    0.294, 0.3, 0.303, 0.31, 0.319, 0.345, 0.407, 0.51, 0.624, 0.748, 0.872, 0.959, 0.992, 1, 1,
  ],
};
