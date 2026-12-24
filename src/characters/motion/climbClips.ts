// Numbers of the climbing clips in animations.glb, printed by the tool that cuts them from a captured climb
// (tools/clips/build.py): when each hand and foot is on its hold, and how the body rises.

export interface ReachTiming {
  /** Seconds the clip lasts. */
  duration: number;
  /** Share of the clip (0..1) at which each hand and foot lets go of its hold and lands on the next: */
  lead: readonly [off: number, on: number];
  trail: readonly [off: number, on: number];
  /** the feet may step more than once */
  feet: { L: ReadonlyArray<readonly [off: number, on: number]>; R: ReadonlyArray<readonly [off: number, on: number]> };
  /** How much of the rise is done at evenly spaced moments of the clip, 0 at the first, 1 at the last. */
  rise: readonly number[];
}

/** The reach whose right hand leads (Reach_Up_R). */
const RIGHT: ReachTiming = {
  duration: 1.667,
  lead: [0.174, 0.44],
  trail: [0.426, 0.706],
  feet: { L: [[0.28, 0.589], [0.805, 1]], R: [[0, 0.241], [0.613, 0.819]] },
  rise: [0, 0.041, 0.121, 0.243, 0.371, 0.499, 0.627, 0.741, 0.803, 0.848, 0.893, 0.935, 0.959, 0.97, 0.981, 0.991, 1],
};

/** Reach_Up_R and its mirror image, Reach_Up_L. */
export const REACH_UP: { R: ReachTiming; L: ReachTiming } = {
  R: RIGHT,
  L: { ...RIGHT, feet: { L: RIGHT.feet.R, R: RIGHT.feet.L } },
};
