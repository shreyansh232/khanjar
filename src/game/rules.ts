// Pure mission rules: state transitions and the win/strike conditions.
import type { MissionState } from '../core/types';
import { SAFEHOUSE } from '../world/layout';

export type MissionEvent = 'begin' | 'targetKilled' | 'reachedSafehouse' | 'caught' | 'restart';

export const STRIKE_RANGE = 1.8;
/** Guards this close to the body, with a clear view of it, raise the alarm. */
export const KILL_WITNESS_RANGE = 15;

const TRANSITIONS: Partial<Record<MissionState, Partial<Record<MissionEvent, MissionState>>>> = {
  title: { begin: 'stalk' },
  stalk: { targetKilled: 'escape', caught: 'failed', restart: 'stalk' },
  escape: { reachedSafehouse: 'complete', caught: 'failed', restart: 'stalk' },
  complete: { restart: 'stalk' },
  failed: { restart: 'stalk' },
};

/** The next state, or the same one when `event` does not apply. */
export function transition(state: MissionState, event: MissionEvent): MissionState {
  return TRANSITIONS[state]?.[event] ?? state;
}

/** Guards only hunt while the contract is live. */
export function isLive(state: MissionState): boolean {
  return state === 'stalk' || state === 'escape';
}

export function canStrike(state: MissionState, targetAlive: boolean, distance: number): boolean {
  return state === 'stalk' && targetAlive && distance <= STRIKE_RANGE;
}

export function onSafehouseRoof(pos: { x: number; y: number; z: number }): boolean {
  const flat = Math.hypot(pos.x - SAFEHOUSE.x, pos.z - SAFEHOUSE.z);
  return flat <= SAFEHOUSE.radius && pos.y >= SAFEHOUSE.y - 0.5;
}
