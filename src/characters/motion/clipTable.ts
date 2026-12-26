// How each animation name plays its clip: where it starts and ends, how fast, and what the body may do meanwhile.
// Melee timings here are matched by combat/tuning.ts: a cut's blow lands when its blade is out in front.
import type { AnimName } from '../../core/types';
import type { Lead } from './lunge';
import { maskOf } from './pose';

export interface Playback {
  /** Part of the clip used, s. */
  from?: number;
  to?: number;
  /** Playback speed; or steps of [up to this clip time, at this speed] for a slow wind-up and a fast blow. */
  rate?: number | ReadonlyArray<readonly [until: number, rate: number]>;
  /** The legs step on underneath when he is moving: a raised guard. */
  overLegs?: boolean;
  /** Struck, he stays low in his fighting stance: the clip has him from the waist up, and his feet step back under him as he is driven. */
  reels?: boolean;
  /** How much of the clip shows from the waist up over the stance, when not all of it. */
  shows?: number;
  /** The foot he steps into it with. */
  leads?: Lead;
  /** Once the move is over and he stands still, the clip's own recovery plays out instead of snapping to the stance. */
  recovers?: boolean;
  /** The clip bows deeper than a man does: his back is kept up as when he stands. */
  upright?: boolean;
  /** A captured way of getting about: it carries its own lean, and leaves his head and hands free. */
  travels?: boolean;
  /** From this moment of the clip he goes back to the fighting stance, not to the clip's crouch and its flung-out arms. */
  settles?: number;
  /** He stands in it bent as far as the clip has him: a creeping man. */
  stoops?: boolean;
}

export const PLAYBACK: Partial<Record<AnimName, Playback>> = {
  // Contact: thrust 0.17 s in, hook 0.17 s, rising cut 0.17 s, back cut 0.18 s, turning cut 0.3 s. The game holds its breath on
  // that frame, and a blade turns 80 degrees in one: the starts are set to the thousandth so that it is held on the man.
  stab: { from: 0.09, recovers: true },
  jab: { rate: 1.3, recovers: true },
  cross: { from: 0.04, rate: 1.1, recovers: true },
  // The clips hold their last pose for up to half a second before they recover; a fighter does not, so that passes quickly.
  slash1: { from: 0.062, leads: 'right', recovers: true },
  slash2: { from: 0.063, leads: 'right', rate: [[0.34, 1], [0.86, 4], [Infinity, 1.2]], recovers: true },
  slash3: { from: 0.37, rate: [[0.82, 1.05], [1.07, 2.5], [Infinity, 1.1]], recovers: true },
  // A guard's cut back out of his block: the second cut, but he comes back on guard after it, not flung wide.
  answer: { from: 0.063, leads: 'right', rate: [[0.34, 1], [Infinity, 1.2]], recovers: true, settles: 0.22 },
  // Raised slowly enough to read (contact 0.7 s in), then down fast.
  heavy: { leads: 'right', rate: [[0.3, 0.5], [Infinity, 1.2]], recovers: true, settles: 0.48 },
  counter: { rate: [[0.6, 1.15], [1.1, 3], [Infinity, 1.2]], recovers: true },
  finisher: { from: 0.3, rate: [[0.55, 0.75], [Infinity, 1]], recovers: true },
  shove: { rate: 1.2, recovers: true },
  block: { from: 0.06, to: 0.4, rate: 1.4, overLegs: true },
  // Which way he gives is the reel's to say (see reel.ts); the clips only add a jerk of the arms and head.
  hitChest: { reels: true, shows: 0.35 },
  hitHead: { reels: true, shows: 0.35 },
  stagger: { rate: 0.75, reels: true },
  dodge: { from: 0.12, to: 1.2, rate: 1.9 },
  // All of a captured roll of 1.33 s in the roll off a landing.
  roll: { rate: 1.78 },
  land: { from: 0.05, rate: 1.15, recovers: true },
  climb: { rate: 1.3, upright: true },
  sneak: { stoops: true },
  startRun: { travels: true },
  stopRun: { travels: true },
  stopRunMirrored: { travels: true },
  stopSprint: { travels: true },
  stopSprintMirrored: { travels: true },
  stopWalk: { travels: true },
  stopWalkMirrored: { travels: true },
  vaultR: { travels: true },
  vaultL: { travels: true },
  vaultHandR: { travels: true },
  vaultHandL: { travels: true },
};

/** What the raised arms and the torso take from a move laid over stepping legs. */
export const UPPER_BODY = maskOf({ spine_01: 0.45, spine_02: 0.8, spine_03: 1, neck_01: 1, Head: 1, arms: 1 });
/** The fighting stance over stepping legs: the hips and lower back keep some of the stride's sway. */
export const STANCE = maskOf({ spine_01: 0.35, spine_02: 0.65, spine_03: 0.85, neck_01: 0.8, Head: 0.8, arms: 0.92 });
/** The sword arm alone, to bring it back on guard after a great cut. */
export const SWORD_ARM = maskOf({ arm_r: 1, clavicle_r: 1, upperarm_r: 1, lowerarm_r: 1 });

export function rateAt(rate: Playback['rate'], time: number): number {
  if (rate === undefined) return 1;
  if (typeof rate === 'number') return rate;
  return rate.find(([until]) => time < until)?.[1] ?? 1;
}

/** Real seconds from the start of `play` until clip time `at` is on screen. */
export function secondsTo(name: AnimName, at: number): number {
  const { from = 0, rate } = PLAYBACK[name] ?? {};
  if (typeof rate !== 'object') return (at - from) / (rate ?? 1);
  let time = from;
  let seconds = 0;
  for (const [until, speed] of rate) {
    const next = Math.min(at, until);
    if (next > time) seconds += (next - time) / speed;
    time = Math.max(time, next);
  }
  return seconds;
}
