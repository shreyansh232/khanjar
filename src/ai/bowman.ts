// An archer's shooting cycle as a pure state machine: wait out the cooldown, draw (a readable ~1 s telegraph),
// loose, recover. Archers share a Volley so only a couple draw on the player at once.
import { RANGED } from '../combat/tuning';

const { archer } = RANGED;
/** The draw is "full" (a second glint warns the loose is near) at this share. */
const FULL_AT = 0.75;
/** After loosing, the bow is lowered this long before he can aim again, s. */
const RECOVER = 0.45;
/** A draw given up (target lost) leaves this pause before the next, s. */
const ABORT_PAUSE = 0.6;

/** Who is drawing right now across the garrison. */
export class Volley {
  private readonly drawing = new Set<number>();

  constructor(readonly max: number = archer.maxDrawing) {}

  get count(): number { return this.drawing.size; }

  /** Claims a drawing slot for `id`; false when the cap is reached. */
  tryAcquire(id: number): boolean {
    if (this.drawing.has(id)) return true;
    if (this.drawing.size >= this.max) return false;
    this.drawing.add(id);
    return true;
  }

  release(id: number): void {
    this.drawing.delete(id);
  }
}

export type BowPhase = 'ready' | 'draw' | 'recover';
export type BowEvent = 'start' | 'full' | 'loose' | 'abort' | null;

export class BowMachine {
  phase: BowPhase = 'ready';
  /** Draw progress, 0 (string at rest) to 1 (loosed). */
  progress = 0;
  private cooldown = 0;
  private recover = 0;
  private lost = 0;
  private fullSent = false;

  constructor(private readonly volley: Volley, private readonly id: number) {}

  /** Not at ease: drawing or lowering the bow. */
  get busy(): boolean { return this.phase !== 'ready'; }

  /** Advances `dt`; `wants` is true while the player can be shot (hunted, visible, in range). */
  step(dt: number, wants: boolean): BowEvent {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.phase === 'ready') return this.stepReady(wants);
    if (this.phase === 'recover') {
      this.recover -= dt;
      this.progress = Math.max(0, this.recover / RECOVER) * 0.3;
      if (this.recover <= 0) this.phase = 'ready';
      return null;
    }
    return this.stepDraw(dt, wants);
  }

  /** Drops any draw in progress (death, restart). */
  reset(): void {
    this.volley.release(this.id);
    this.phase = 'ready';
    this.progress = 0;
    this.cooldown = 0;
    this.lost = 0;
    this.fullSent = false;
  }

  private stepReady(wants: boolean): BowEvent {
    if (!wants || this.cooldown > 0 || !this.volley.tryAcquire(this.id)) return null;
    this.phase = 'draw';
    this.progress = 0;
    this.lost = 0;
    this.fullSent = false;
    return 'start';
  }

  private stepDraw(dt: number, wants: boolean): BowEvent {
    this.lost = wants ? 0 : this.lost + dt;
    if (this.lost > archer.abortGrace) {
      this.reset();
      this.cooldown = ABORT_PAUSE;
      return 'abort';
    }
    this.progress = Math.min(1, this.progress + dt / archer.draw);
    if (this.progress >= 1) {
      this.volley.release(this.id);
      this.phase = 'recover';
      this.recover = RECOVER;
      this.cooldown = archer.cooldown;
      return 'loose';
    }
    if (this.progress >= FULL_AT && !this.fullSent) {
      this.fullSent = true;
      return 'full';
    }
    return null;
  }
}
