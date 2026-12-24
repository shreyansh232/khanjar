// An attempt that outlives the page. When the graphics card drops the picture the page is opened again, and he goes on
// from his last checkpoint as if he had only fallen: what he knew he still knows, and what was done stays done.
import type { CutsceneId } from '../core/events';
import type { Checkpoint } from './checkpoint';
import type { Optional } from './fortRules';
import type { Revealed } from './leads';
import type { Tally } from './record';
import type { Death } from './rouse';

/** Everything a checkpoint takes for granted, because after a fall it is still in memory. */
export interface Knowledge {
  readonly checkpoint: Checkpoint;
  readonly record: Tally;
  /** The pigeon was sent up. */
  readonly flown: boolean;
  readonly known: readonly Revealed[];
  /** Conversations listened to, by id. */
  readonly heard: readonly string[];
  readonly death: (Omit<Death, 'done'> & { readonly done: readonly Optional[] }) | null;
}

export interface Attempt {
  /** Scenes already played: they are not played again. */
  readonly scenes: readonly CutsceneId[];
  /** Null when he had not reached a checkpoint yet. */
  readonly knowledge: Knowledge | null;
}

const KEY = 'khanjar.attempt';

/** Keeps `attempt` for the next page in this tab. */
export function keepAttempt(attempt: Attempt): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(attempt));
  } catch {
    // Storage can be blocked (private windows): the contract starts from the beginning then.
  }
}

/** The attempt the last page left behind, once: a later visit starts at the beginning. */
export function takeAttempt(): Attempt | null {
  try {
    const kept = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return kept ? (JSON.parse(kept) as Attempt) : null;
  } catch {
    return null;
  }
}
