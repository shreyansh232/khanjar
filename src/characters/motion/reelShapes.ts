// How a man gives under a blow, by where it lands (see reel.ts). Planned by hand, not captured. All at the full size of a
// blow and in his own frame: turns are [pitch, yaw, roll] rad (pitch > 0 bows, yaw > 0 turns him to his left, roll > 0
// tips him to his right), places [left, up, ahead] m.
import type { Landing } from '../../core/types';
import { boneIndex } from './pose';

type Triple = readonly [number, number, number];

/** `side`: per unit of the push that goes to his left; `back`: per unit of it that drives him back. */
interface Part { side?: Triple; back?: Triple }

interface Shape {
  bones: ReadonlyArray<readonly [bone: number, Part]>;
  hips: { side: Triple; back: Triple };
}

const shape = (hips: Shape['hips'], parts: Readonly<Record<string, Part>>): Shape => (
  { hips, bones: Object.entries(parts).map(([name, part]) => [boneIndex(name), part] as const) }
);

export const REELS: Readonly<Record<Landing, Shape>> = {
  // Head and shoulder: the head snaps back and over, the struck shoulder is driven down and round, the arms fly out.
  // The off arm is pulled in and down as the chest goes back, or his fist would rise into the face of the man who struck.
  high: shape({ side: [0.09, -0.04, 0], back: [0, -0.02, -0.09] }, {
    spine_01: { side: [0, 0.04, -0.08] },
    spine_02: { side: [0, 0.1, -0.11], back: [-0.11, 0, 0] },
    spine_03: { side: [0, 0.24, -0.15], back: [-0.17, 0, 0] },
    neck_01: { side: [0, 0.1, -0.2], back: [-0.24, 0, 0] },
    Head: { side: [0, 0.2, -0.32], back: [-0.34, 0, 0] },
    clavicle_l: { side: [0, 0, 0.3] },
    clavicle_r: { side: [0, 0, 0.3] },
    upperarm_l: { side: [0, 0, -0.35], back: [0.55, 0, 0.4] },
    upperarm_r: { side: [0, 0, -0.35], back: [0.1, 0, -0.3] },
  }),
  // The body: he is knocked round and over, away from where it came.
  mid: shape({ side: [0.09, -0.02, 0], back: [0, -0.02, -0.07] }, {
    spine_01: { side: [0, 0.07, -0.11], back: [-0.05, 0, 0] },
    spine_02: { side: [0, 0.14, -0.14], back: [-0.08, 0, 0] },
    spine_03: { side: [0, 0.2, -0.12], back: [-0.09, 0, 0] },
    neck_01: { side: [0, 0.05, -0.1], back: [-0.06, 0, 0] },
    Head: { side: [0, 0.1, -0.2], back: [-0.14, 0, 0] },
    upperarm_l: { side: [0, 0, -0.4], back: [0.3, 0, 0.3] },
    upperarm_r: { side: [0, 0, -0.4], back: [0, 0, -0.2] },
  }),
  // The leg on the side it came from gives: he drops over it and folds forward.
  low: shape({ side: [-0.08, 0, 0], back: [0, -0.15, -0.03] }, {
    spine_01: { side: [0, 0, 0.12], back: [0.15, 0, 0] },
    spine_02: { side: [0, 0.08, 0.12], back: [0.17, 0, 0] },
    spine_03: { side: [0, 0.08, 0.06], back: [0.1, 0, 0] },
    Head: { back: [0.14, 0, 0] },
    upperarm_l: { back: [0, 0, 0.35] },
    upperarm_r: { back: [0, 0, -0.35] },
  }),
  // Steel on steel: the arm that has the blade is thrown back and up, and the chest after it.
  blade: shape({ side: [0.03, 0, 0], back: [0, 0, -0.08] }, {
    spine_02: { side: [0, 0.07, -0.04], back: [-0.1, 0, 0] },
    spine_03: { side: [0, 0.14, -0.05], back: [-0.14, 0, 0] },
    Head: { back: [-0.1, 0, 0] },
    upperarm_r: { back: [-0.6, -0.3, 0] },
    lowerarm_r: { back: [-0.3, 0, 0] },
  }),
};
