// The upward reach as it was captured: the clip has his trunk and limbs. This has where his root goes, which holds his
// hands are on, and how far each limb is on its hold at every moment.
import type { Vector3 } from 'three';
import { REACH_UP, type ReachTiming } from '../characters/motion/climbClips';
import { events } from '../core/events';
import type { LedgeFace } from '../world/ledges';
import type { Frame, Move } from './ledgeMoves';
import { ramp } from './ledgePath';
import { type Hand, bodyPoint, wristTarget } from './ledgePose';

/** A limb leaves its hold, or settles on one, over this share of the clip. */
export const EASE = 0.09;
/**
 * The rise the clips are made for, m (STEP_UP in tools/clips/reach.py): on a course this high, or lower, each hand can
 * reach its hold for as long as the clip has it there.
 */
const CLIP_RISE = 1;
/** On a higher course the trailing hand lets go earlier and the leading one lands later: share of the clip per metre more. */
const STRETCH = 0.3;
const HANDS: readonly Hand[] = ['L', 'R'];

/** The shares of the clip at which a limb lets go and lands, one pair for each time it moves. */
type Moves = ReadonlyArray<readonly [off: number, on: number]>;

/** How far a limb is on a hold at share `t` of the clip: 1 on it, 0 in flight, eased from the one to the other. */
export function holdShare(moves: Moves, t: number): number {
  let share = 1;
  for (const [off, on] of moves) {
    if (t <= off || t >= on) continue;
    const ease = Math.min(EASE, (on - off) / 2);
    share = Math.min(share, Math.max(1 - ramp(t, off, off + ease), ramp(t, on - ease, on)));
  }
  return share;
}

/**
 * The share of the rise done at share `t` of the clip, from samples evenly spaced in time: a smooth curve through them
 * (Catmull-Rom), so that his speed does not change in a step at each sample.
 */
export function riseAt(rise: readonly number[], t: number): number {
  const last = rise.length - 1;
  const at = Math.min(1, Math.max(0, t)) * last;
  const i = Math.min(last - 1, Math.floor(at));
  const u = at - i;
  const [from, to] = [rise[i], rise[i + 1]];
  const slopeFrom = i > 0 ? (to - rise[i - 1]) / 2 : to - from;
  const slopeTo = i + 1 < last ? (rise[i + 2] - from) / 2 : to - from;
  return from + u * (slopeFrom + u * (3 * (to - from) - 2 * slopeFrom - slopeTo + u * (slopeFrom + slopeTo - 2 * (to - from))));
}

/** The clip's timing for a climb of `height` m: on a high course neither hand has a hold for a moment. */
export function timingFor(lead: Hand, height: number): ReachTiming {
  const clip = REACH_UP[lead];
  const stretch = STRETCH * Math.max(0, height - CLIP_RISE);
  return { ...clip, lead: [clip.lead[0], clip.lead[1] + stretch], trail: [clip.trail[0] - stretch, clip.trail[1]] };
}

/**
 * The share of a climb of `height` m done at share `t` of the clip: the captured curve, as far as the clip was made for.
 * What a course is higher than that he makes up between one hand letting go and the other taking hold.
 */
export function climbedAt(timing: ReachTiming, height: number, t: number): number {
  const beyond = height > CLIP_RISE ? 1 - CLIP_RISE / height : 0;
  return riseAt(timing.rise, t) * (1 - beyond) + beyond * ramp(t, timing.trail[0], timing.lead[1]);
}

/**
 * The share of each clip at which a direction still held takes over into the next reach: where the step that only brings
 * him to rest would begin, since the next reach starts by lifting that very foot.
 */
export const CHAIN_AT: Record<Hand, number> = { L: takeOverAt('L'), R: takeOverAt('R') };

function takeOverAt(lead: Hand): number {
  const { lead: first, trail, feet } = REACH_UP[lead];
  const steps = [...feet.L, ...feet.R];
  const handsDown = Math.max(first[1], trail[1]);
  // A step begun with both hands down that lasts to the end of the clip is the one that settles him.
  const settling = steps.find(([off, on]) => off >= handsDown && on >= 1);
  return settling ? settling[0] : Math.max(handsDown, ...steps.map(([, on]) => on));
}

/** Where the move's own path has his root at share `t`. */
function rootAt(face: LedgeFace, m: Move, t: number): Vector3 {
  const to = bodyPoint(face, m.to);
  const height = to.y - m.fromPos.y;
  m.timing ??= timingFor(m.lead, height);
  return m.fromPos.clone().lerp(to, climbedAt(m.timing, height, t));
}

/** How fast a reach sets out, m/s: the captured climber is already on his way at the clip's first frame. */
export function setOffVelocity(face: LedgeFace, m: Move): Vector3 {
  const soon = 0.001;
  return rootAt(face, m, soon).sub(m.fromPos).divideScalar(soon * m.duration);
}

export function reachUpFrame(face: LedgeFace, m: Move): Frame {
  const feet = rootAt(face, m, m.t).add(m.carry);
  const timing = m.timing!;
  const share = { handL: 1, handR: 1, footL: holdShare(timing.feet.L, m.t), footR: holdShare(timing.feet.R, m.t) };
  const wrists = {} as Record<Hand, Vector3>;
  for (const hand of HANDS) {
    const move = hand === m.lead ? timing.lead : timing.trail;
    const [off, on] = move;
    // Halfway over, clear of both holds (its share is nothing there), it stops being the old one's and is the new one's.
    wrists[hand] = m.t < (off + on) / 2 ? m.fromHands[hand].clone() : wristTarget(face, m.to.grips[hand]);
    share[`hand${hand}`] = holdShare([move], m.t);
    if (m.t >= on && !m.gripped.has(hand)) {
      m.gripped.add(hand);
      events.emit('grip', { at: wrists[hand].clone(), hand });
    }
  }
  const anim = m.lead === 'R' ? 'reachUpR' : 'reachUpL';
  return { feet, wrists, anim, clipTime: m.t * timing.duration, pin: 'clip', share, finished: false };
}
