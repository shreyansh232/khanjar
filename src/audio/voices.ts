// What guards let slip without words: a "huh?" when something catches the eye, a "hm" while he looks, a click of the
// tongue when he gives it up. Each man has his own pitch, and they do not talk over each other.
import { events, type Point } from '../core/events';
import type { GuardState } from '../ai/guardBrain';
import type { BankName } from './banks';
import type { AudioEngine } from './engine';

export interface Speaker { readonly position: Point; readonly state: GuardState; readonly alive: boolean }

/** Seconds before anyone speaks again, and before the same man does. */
const ROOM_FOR_ONE = 1.1;
const SAME_MAN = 5;
const LOWEST = 0.86;
const PITCHES = 5;

/** The sound that goes with a change of mind; null when it goes without saying (or `shout` says it). */
export function remark(from: GuardState, to: GuardState): BankName | null {
  if (to === 'suspicious') return from === 'patrol' ? 'guard_huh' : 'guard_hmm';
  if (to === 'search') return 'guard_hmm';
  if (to === 'patrol' && from !== 'alert') return 'guard_lost';
  return null;
}

export function startVoices(engine: AudioEngine, guards: () => readonly Speaker[]): () => void {
  const states = new WeakMap<Speaker, GuardState>();
  const spokeAt = new WeakMap<Speaker, number>();
  let lastSpoke = -Infinity;
  const pitch = (i: number): number => LOWEST + 0.055 * (i % PITCHES);

  const say = (who: Speaker, i: number, bank: BankName): void => {
    const now = engine.context.currentTime;
    if (now - lastSpoke < ROOM_FOR_ONE || now - (spokeAt.get(who) ?? -Infinity) < SAME_MAN) return;
    if (!engine.play(bank, { at: who.position, rate: pitch(i) })) return;
    lastSpoke = now;
    spokeAt.set(who, now);
  };
  events.on('shout', () => { lastSpoke = engine.context.currentTime; });

  return () => {
    guards().forEach((guard, i) => {
      const before = states.get(guard) ?? guard.state;
      states.set(guard, guard.state);
      if (before === guard.state || !guard.alive) return;
      const bank = remark(before, guard.state);
      if (bank) say(guard, i, bank);
    });
  };
}
