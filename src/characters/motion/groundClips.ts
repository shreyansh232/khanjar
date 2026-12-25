// The captured starts and stops in animations.glb: how far along the ground each has come, so that the game can show a
// moment of one by the metres he has covered or still has to go. Printed by tools/clips/build.py from the captures.

export interface GroundClip {
  /** Seconds the clip lasts. */
  readonly duration: number;
  /** Metres covered (a start) or still to go (a stop) at evenly spaced moments of the clip. */
  readonly travel: readonly number[];
  /** The share of the clip (0..1) at which each foot comes down. */
  readonly lands: ReadonlyArray<readonly [at: number, foot: 'l' | 'r']>;
  /** A start: where in the stride it leaves him (0: his left foot lands, .5: about his right). */
  readonly phase?: number;
}

export const GROUND_CLIPS = {
  Start_Run: {
    duration: 1.067, phase: 0.833, lands: [[0.0, 'l'], [0.0, 'r'], [0.375, 'l'], [0.75, 'r']],
    travel: [0.0, 0.017, 0.035, 0.05, 0.064, 0.078, 0.093, 0.113, 0.139, 0.173, 0.219, 0.278, 0.347, 0.423, 0.503, 0.583, 0.664, 0.744, 0.825, 0.913, 1.014, 1.127, 1.245, 1.362, 1.475, 1.581, 1.685, 1.796, 1.921, 2.063, 2.21, 2.355, 2.498],
  },
  Stop_Run: {
    duration: 1.567, lands: [[0.043, 'r'], [0.255, 'l'], [0.532, 'r'], [0.766, 'l']],
    travel: [1.938, 1.797, 1.668, 1.549, 1.431, 1.312, 1.192, 1.078, 0.976, 0.889, 0.809, 0.734, 0.662, 0.589, 0.517, 0.446, 0.378, 0.312, 0.257, 0.21, 0.172, 0.14, 0.11, 0.081, 0.053, 0.032, 0.011, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
  },
  Stop_Sprint: {
    duration: 1.4, lands: [[0.143, 'l'], [0.31, 'r'], [0.452, 'l'], [0.69, 'r']],
    travel: [2.162, 1.987, 1.803, 1.624, 1.471, 1.331, 1.195, 1.067, 0.943, 0.824, 0.716, 0.621, 0.532, 0.447, 0.37, 0.306, 0.251, 0.205, 0.166, 0.133, 0.105, 0.08, 0.057, 0.038, 0.023, 0.01, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
  },
  Stop_Walk: {
    duration: 1.667, lands: [[0.0, 'l'], [0.0, 'r'], [0.32, 'r'], [0.64, 'l']],
    travel: [0.881, 0.817, 0.759, 0.704, 0.652, 0.602, 0.553, 0.504, 0.454, 0.403, 0.354, 0.305, 0.256, 0.21, 0.171, 0.138, 0.111, 0.089, 0.068, 0.048, 0.028, 0.011, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
  },
} as const satisfies Record<string, GroundClip>;
