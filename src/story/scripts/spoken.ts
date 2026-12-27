// Lines laid end to end, each up for as long as it takes to read (core/reading.ts), so that a shot is as long as what
// is said in it.
import { BETWEEN_SPEAKERS, readingSeconds } from '../../core/reading';
import type { Line } from '../timeline';

/** `after`: a silence before it, s. */
export type Said = readonly [speaker: string, text: string, after?: number];

export interface Spoken {
  readonly lines: readonly Line[];
  /** When the last of it has been read, s into the shot. */
  readonly end: number;
}

export function spoken(from: number, said: readonly Said[]): Spoken {
  let end = from;
  let last: string | null = null;
  const lines = said.map(([speaker, text, after = 0]) => {
    const at = end + after + (last !== null && last !== speaker ? BETWEEN_SPEAKERS : 0);
    end = at + readingSeconds(text);
    last = speaker;
    return { at, until: end, speaker, text };
  });
  return { lines, end };
}

/** A shot's talk and length: `said` from `from` s in, then `tail` s more. */
export function talk(from: number, said: readonly Said[], tail: number): { lines: readonly Line[]; duration: number } {
  const { lines, end } = spoken(from, said);
  return { lines, duration: end + tail };
}
