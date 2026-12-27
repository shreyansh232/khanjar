// Lines said one after another in the caption: each stays as long as it takes to read, with the silences written
// between them. Pure.

export interface Spoken {
  readonly who: string;
  readonly text: string;
  /** Silence before it, s; the usual breath between two speakers when absent. */
  readonly after?: number;
}

export const readingTime = (text: string): number => Math.max(1.6, 0.8 + 0.055 * text.length);
const BREATH = 0.3;

export class Speech {
  private lines: readonly Spoken[] = [];
  private next = 0;
  private current: Spoken | null = null;
  /** Seconds left of the line that is up, or of the silence before the next. */
  private left = 0;

  get saying(): Spoken | null { return this.current; }
  get busy(): boolean { return this.current !== null || this.next < this.lines.length; }

  say(lines: readonly Spoken[]): void {
    this.lines = lines;
    this.next = 0;
    this.current = null;
    this.left = lines[0]?.after ?? 0;
  }

  hush(): void {
    this.say([]);
  }

  /** Moves on by `dt`; returns which of the lines has just begun, or null. */
  update(dt: number): number | null {
    this.left -= dt;
    if (this.left > 0) return null;
    if (this.current) {
      this.current = null;
      if (this.next < this.lines.length) this.left += this.lines[this.next].after ?? BREATH;
      if (this.left > 0) return null;
    }
    if (this.next >= this.lines.length) return null;
    this.current = this.lines[this.next];
    this.left = readingTime(this.current.text);
    return this.next++;
  }
}
