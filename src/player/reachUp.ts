// A reach from one hold to the next, up or down. The upward clip has his pose, and climbClips.ts when each hand and
// foot moves and how the body rises. (Of the reach only the turns of trunk and head and part of the hips' sway are
// captured; the rest is planned by the tool that makes the clip, tools/clips/push.py.) A reach down is the upward one
// backwards. This has where his root goes, which holds his hands are on, and how far each limb is on its hold.
import type { Vector3 } from 'three';
import { REACH_UP } from '../characters/motion/climbClips';
import { events } from '../core/events';
import type { LedgeFace } from '../world/ledges';
import type { Frame, Move } from './ledgeMoves';
import { ramp } from './ledgePath';
import { type Hand, bodyPoint, wristTarget } from './ledgePose';
import { LEDGE } from './ledgeTuning';

/** A limb leaves its hold, or settles on one, over this share of the clip. */
export const EASE = 0.09;
/**
 * The leading hand keeps its hold this much of the clip longer than the clip's hand, then makes up to it over
 * LEAD_LIFT: the arm goes up as the push peaks, instead of waiting overhead for the ledge to come within reach.
 */
const LEAD_LINGERS = 0.07;
const LEAD_LIFT = 0.14;
/** A step begun this late in a clip only brings him to rest (climbClips.ts). A reach down begins here (reach.py). */
const SETTLING = 0.8;
/** The share of the upward clip a reach down is at when both its hands are on the holds below. */
const LANDED = 0.2;
const HANDS: readonly Hand[] = ['L', 'R'];

/** The shares of the clip at which a limb lets go and lands, one pair for each time it moves. */
type Moves = ReadonlyArray<readonly [off: number, on: number]>;

/** How far a limb is on a hold at share `t` of the clip: 1 on it, 0 in flight, eased from the one to the other. */
export function holdShare(moves: Moves, t: number, lift = EASE): number {
  let share = 1;
  for (const [off, on] of moves) {
    if (t <= off || t >= on) continue;
    const half = (on - off) / 2;
    share = Math.min(share, Math.max(1 - ramp(t, off, off + Math.min(lift, half)), ramp(t, on - Math.min(EASE, half), on)));
  }
  return share;
}

/** The share of the rise done at share `t` of the clip, from samples evenly spaced in time. */
export function riseAt(rise: readonly number[], t: number): number {
  const at = Math.min(1, Math.max(0, t)) * (rise.length - 1);
  const i = Math.min(rise.length - 2, Math.floor(at));
  return rise[i] + (rise[i + 1] - rise[i]) * (at - i);
}

/**
 * The share of each clip at which a direction still held takes over into the next reach: where the step that only brings
 * him to rest would begin, since the next reach starts by lifting that very foot.
 */
export const CHAIN_AT: Record<Hand, number> = { L: settlingStep('L'), R: settlingStep('R') };

function settlingStep(lead: Hand): number {
  const { L, R } = REACH_UP[lead].feet;
  return Math.min(1, ...[...L, ...R].map(([off]) => off).filter((off) => off >= SETTLING));
}

export function reachUpFrame(face: LedgeFace, m: Move): Frame {
  return reachFrame(face, m, m.lead, m.t, riseAt(REACH_UP[m.lead].rise, m.t));
}

/**
 * One hold down: the other hand's reach up taken backwards, from where it has only a foot left to bring to rest. Both
 * hands are on the new holds by the time a direction still held takes him on.
 */
export function reachDownFrame(face: LedgeFace, m: Move): Frame {
  const high = m.lead === 'L' ? 'R' : 'L';
  const due = LEDGE.chainAt;
  const at = m.t < due ? SETTLING + (LANDED - SETTLING) * (m.t / due) : LANDED * ((1 - m.t) / (1 - due));
  return reachFrame(face, m, high, at, 1 - riseAt(REACH_UP[high].rise, at));
}

/** A reach either way, showing the share `at` of the upward one `high` leads, `done` of the way between its holds. */
function reachFrame(face: LedgeFace, m: Move, high: Hand, at: number, done: number): Frame {
  const timing = REACH_UP[high];
  const up = m.kind === 'reachUp';
  const feet = m.fromPos.clone().lerp(bodyPoint(face, m.to), done).add(m.carry);
  const share = { handL: 1, handR: 1, footL: holdShare(timing.feet.L, at), footR: holdShare(timing.feet.R, at) };
  const wrists = {} as Record<Hand, Vector3>;
  for (const hand of HANDS) {
    const leads = hand === high;
    const [off, on] = leads ? [timing.lead[0] + LEAD_LINGERS, timing.lead[1]] : timing.trail;
    // Halfway, clear of both holds (its share is nothing there), it stops being the one hold's and is the other's.
    const below = at < (off + on) / 2;
    wrists[hand] = below === up ? m.fromHands[hand].clone() : wristTarget(face, m.to.grips[hand]);
    share[`hand${hand}`] = holdShare([[off, on]], at, leads ? LEAD_LIFT : EASE);
    if ((up ? at >= on : at <= off) && !m.gripped.has(hand)) {
      m.gripped.add(hand);
      events.emit('grip', { at: wrists[hand].clone(), hand });
    }
  }
  // A reach down is named by the hand that goes first: the one the reach up moved last.
  const anim = up === (high === 'R') ? (up ? 'reachUpR' : 'reachDownR') : up ? 'reachUpL' : 'reachDownL';
  return { feet, wrists, anim, clipTime: (up ? at : SETTLING - at) * timing.duration, pin: 'clip', share, finished: false };
}
