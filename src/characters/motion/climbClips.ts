// Numbers of the climbing clips in animations.glb, printed by the tool that makes them (tools/clips/build.py): when each
// hand and foot is on its hold, and how the body rises or travels. Planned from the game's ledges (tools/clips/push.py
// and shimmy.py).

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
