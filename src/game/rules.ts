// Pure mission rules: state transitions and the win/strike conditions.
import type { MissionState } from '../core/types';
import { SAFEHOUSE } from '../world/layout';

/** `died`: Arman fell in a fight (there is no arrest — he is always armed, so guards fight him). `resume`: again from a checkpoint. */
export type MissionEvent = 'begin' | 'targetKilled' | 'reachedSafehouse' | 'died' | 'restart' | 'resume' | 'resumeEscape';

/** Arm's reach for picking who a strike is aimed at, m. */
export const STRIKE_RANGE = 1.8;
/** Guards this close to the body, with a clear view of it, raise the alarm. */
export const KILL_WITNESS_RANGE = 15;

const TRANSITIONS: Partial<Record<MissionState, Partial<Record<MissionEvent, MissionState>>>> = {
  title: { begin: 'stalk' },
  stalk: { targetKilled: 'escape', died: 'failed', restart: 'stalk', resumeEscape: 'escape' },
  escape: { reachedSafehouse: 'complete', died: 'failed', restart: 'stalk' },
  complete: { restart: 'stalk' },
  failed: { restart: 'stalk', resume: 'stalk', resumeEscape: 'escape' },
};

/** The next state, or the same one when `event` does not apply. */
export function transition(state: MissionState, event: MissionEvent): MissionState {
  return TRANSITIONS[state]?.[event] ?? state;
}

/** Guards only hunt while the contract is live. */
export function isLive(state: MissionState): boolean {
  return state === 'stalk' || state === 'escape';
}

/** Index of the point nearest `from` on the ground plane within `range`, or -1. */
export function nearestWithin(from: { x: number; z: number }, points: readonly { x: number; z: number }[], range: number): number {
  let best = -1;
  let bestDistance = range;
  points.forEach((p, i) => {
    const d = Math.hypot(p.x - from.x, p.z - from.z);
    if (d <= bestDistance) {
      best = i;
      bestDistance = d;
    }
  });
  return best;
}

export function onSafehouseRoof(pos: { x: number; y: number; z: number }): boolean {
  const flat = Math.hypot(pos.x - SAFEHOUSE.x, pos.z - SAFEHOUSE.z);
  return flat <= SAFEHOUSE.radius && pos.y >= SAFEHOUSE.y - 0.5;
}
