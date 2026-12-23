// What the hunt knows, for the player to read: why he was spotted, and where the hunters think he is.
import type { AlertReason } from '../core/events';
import type { Gait, PlayerMode } from '../core/types';
import type { P2 } from './geometry';

export interface Seen {
  mode: PlayerMode;
  gait: Gait;
  onRoof: boolean;
  restricted: boolean;
}

/** What gave him away, the most glaring thing first. */
export function spottedReason({ mode, gait, onRoof, restricted }: Seen): AlertReason {
  if (mode === 'climb') return 'climbing';
  if (onRoof) return 'roof';
  if (restricted) return 'trespassing';
  return gait === 'run' || mode === 'air' ? 'running' : 'seen';
}

/** One hunter's knowledge of the player. */
export interface Trail {
  /** Where he was last seen (or heard of). */
  readonly at: P2 & { y?: number };
  /** Seconds since. */
  readonly age: number;
  /** He is in this hunter's sight now. */
  readonly sighted: boolean;
}

/** Where the hunters are looking: the freshest word of him, or null while any of them has him in sight. */
export function huntTrail(trails: readonly (Trail | null)[]): Trail['at'] | null {
  let freshest: Trail | null = null;
  for (const trail of trails) {
    if (!trail) continue;
    if (trail.sighted) return null;
    if (!freshest || trail.age < freshest.age) freshest = trail;
  }
  return freshest?.at ?? null;
}
