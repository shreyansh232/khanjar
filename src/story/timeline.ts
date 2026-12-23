// Pure shot sequencing: moving through a scene's shots, choosing the subtitle on screen, fades and
// the hold-to-skip gesture.

/** One subtitle: shown from `at` seconds into its shot until the next line starts, `until`, or the shot's end. */
export interface Line {
  readonly at: number;
  readonly until?: number;
  /** Who speaks; narration has a speaker too (Arman tells his own story). */
  readonly speaker: string;
  readonly text: string;
}

export interface Playhead {
  /** Index of the shot playing. */
  shot: number;
  /** Seconds into that shot. */
  local: number;
}

/**
 * Advances the playhead by `dt`, carrying leftover time into following shots. `durationOf(i)` gives each
 * shot's length (shots may be built only as they start). Returns null once the last shot is over.
 */
export function advance(head: Playhead, dt: number, count: number, durationOf: (shot: number) => number): Playhead | null {
  let { shot, local } = head;
  local += dt;
  while (shot < count && local >= durationOf(shot)) {
    local -= durationOf(shot);
    shot += 1;
  }
  return shot < count ? { shot, local } : null;
}

/** The line on screen `local` seconds into a shot, or null before the first one starts. */
export function lineAt(lines: readonly Line[], local: number): Line | null {
  let current: Line | null = null;
  for (const line of lines) if (line.at <= local && (!current || line.at >= current.at)) current = line;
  return current && local < (current.until ?? Infinity) ? current : null;
}

/** Fade to/from black around a shot: 1 is black. `fadeIn` seconds at the start, `fadeOut` at the end. */
export function blackness(local: number, duration: number, fadeIn = 0, fadeOut = 0): number {
  const opening = fadeIn > 0 ? 1 - local / fadeIn : 0;
  const closing = fadeOut > 0 ? 1 - (duration - local) / fadeOut : 0;
  return Math.min(1, Math.max(0, opening, closing));
}

/** Seconds a skip button must be held to skip a scene. */
export const SKIP_HOLD_SECONDS = 0.7;
/** How long the skip hint stays up after the last press. */
const HINT_SECONDS = 2.5;
/** How long it is up when a scene opens: nobody should have to find out by chance that a scene can be skipped. */
const OPENING_HINT_SECONDS = 5;

/**
 * Hold-to-skip: holding the skip button fills a ring and skips once it is full; letting go drains it.
 * The hint is up as a scene opens and after any press, so a stray tap never throws a scene away.
 */
export class SkipHold {
  private held = 0;
  private hint = 0;

  /** 0..1 — how full the ring is. */
  get progress(): number {
    return Math.min(1, this.held / SKIP_HOLD_SECONDS);
  }

  /** True while the "hold to skip" hint should be on screen. */
  get hintVisible(): boolean {
    return this.hint > 0 || this.held > 0;
  }

  /** Any other press, a click for one: he may be looking for the way out. */
  remind(): void {
    this.hint = Math.max(this.hint, HINT_SECONDS);
  }

  /** Feeds one frame; returns true on the frame the hold completes. */
  update(dt: number, holding: boolean): boolean {
    if (holding) {
      this.held += dt;
      this.hint = HINT_SECONDS;
    } else {
      this.held = Math.max(0, this.held - dt * 2);
      this.hint = Math.max(0, this.hint - dt);
    }
    return this.held >= SKIP_HOLD_SECONDS;
  }

  /** A new scene opens. */
  reset(): void {
    this.held = 0;
    this.hint = OPENING_HINT_SECONDS;
  }
}
