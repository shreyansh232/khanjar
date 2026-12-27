// The spoken lines of a scene played in the world, in one table each: who says it, what, and the silences the story
// asks for. The times follow from the words, so that changing them costs nothing. Pure.
import { BETWEEN_SPEAKERS, readingSeconds } from '../core/reading';

export interface SceneLine {
  readonly who: string;
  readonly text: string;
  /** Silence before it where the story asks for more than a change of voice, s. */
  readonly pause?: number;
}

export type Timed<T extends SceneLine> = T & { readonly at: number; readonly until: number };

/** Between two voices, and between two lines of one, s. */
const GAP = { turn: BETWEEN_SPEAKERS, same: 0.2 } as const;

export { readingSeconds as readSeconds };

/** The table with each line's times, the first beginning at `start`, s. */
export function timed<T extends SceneLine>(start: number, lines: readonly T[]): readonly Timed<T>[] {
  let until = start;
  return lines.map((line, i) => {
    const gap = i === 0 ? 0 : line.pause ?? (lines[i - 1].who === line.who ? GAP.same : GAP.turn);
    const at = until + gap;
    until = at + readingSeconds(line.text);
    return { ...line, at, until };
  });
}

export function lineAt<T extends SceneLine>(lines: readonly Timed<T>[], time: number): Timed<T> | null {
  for (const line of lines) if (time >= line.at && time < line.until) return line;
  return null;
}
