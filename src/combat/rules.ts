// Pure combat rules the controls and blows share, kept apart so they can be tested without a scene.
import { MOVES } from './tuning';

export interface DodgeContext {
  /** The player's movement mode ('ground', 'action', 'air', ...). */
  mode: string;
  blocking: boolean;
  /** One of our strike moves is playing. */
  striking: boolean;
  /** The strike holds a victim (counter, finisher, drop) and must run until its blade lands. */
  committed: boolean;
  bladeLanded: boolean;
}

/** A dodge starts from the ground or a raised block, and cancels a strike's recovery (or a plain swing in flight). */
export function canDodge(c: DodgeContext): boolean {
  if (c.mode === 'ground' || c.blocking) return true;
  return c.striking && c.mode === 'action' && (!c.committed || c.bladeLanded);
}

/** A block goes up from the stance, or cuts short the recovery of a strike whose blade has landed. */
export function canBlock(c: Pick<DodgeContext, 'mode' | 'striking' | 'bladeLanded'>): boolean {
  return c.mode === 'ground' || (c.mode === 'action' && c.striking && c.bladeLanded);
}

/** Blows pass through the roll from the press frame (`sinceDodge` 0) until it is nearly over. */
export function dodgeProtects(sinceDodge: number): boolean {
  return sinceDodge >= MOVES.dodge.invulnerableFrom && sinceDodge <= MOVES.dodge.invulnerableTo;
}

/** Slow motion marks counters, finishers and the last kill of a fight, never a lone stealth kill. */
export function wantsSlowMo(how: string, victimWasFighting: boolean, otherFoesStanding: boolean): boolean {
  return how === 'counter' || how === 'finisher' || (victimWasFighting && !otherFoesStanding);
}
