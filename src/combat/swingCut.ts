// The blow a guard has under way and the point of his man it is to cross: the sword arm is turned there round the
// moment it lands.
import type { Vector3 } from 'three';
import type { Character } from '../core/types';
import { aimedAt } from '../player/combatMoves';

export class SwingCut {
  private at: Vector3 | null = null;
  /** Seconds until the blow lands; less than none after it has. */
  private left = 0;

  /** The blow is due in `left` s, to cross `at`; without a point, the one given before. */
  due(left: number, at?: Vector3): void {
    if (at) this.at = at;
    this.left = left;
  }

  /** Turns `man`'s sword arm for this frame, then lets `dt` s go by. Leaves his limbs alone with no blow under way. */
  turn(man: Pick<Character, 'setLimbTargets'>, dt: number): void {
    if (!this.at) return;
    const weight = aimedAt(-this.left);
    man.setLimbTargets(weight > 0 ? { cut: { at: this.at, weight } } : null);
    if (weight === 0 && this.left < 0) this.at = null;
    this.left -= dt;
  }
}
