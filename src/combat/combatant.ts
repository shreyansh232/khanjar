// What the combat system needs from an enemy it fights: his melee state plus a few body controls.
// Guards implement it (ai/guards.ts); the combat system never touches their patrol logic.
import type { Vector3 } from 'three';
import type { P2 } from '../ai/geometry';
import type { AnimName } from '../core/types';
import type { EnemyFighter } from './fighter';
import type { Archetype } from './tuning';

export interface Combatant {
  readonly id: number;
  readonly position: Vector3;
  readonly facing: number;
  readonly archetype: Archetype;
  readonly fighter: EnemyFighter;
  readonly alive: boolean;
  /** Hunting the player (alerted); unaware enemies die to a khanjar strike. */
  readonly aware: boolean;
  /** Close enough to the hunted player that the combat system is steering him. */
  readonly engaged: boolean;
  /** Walks/runs toward `goal` around obstacles; true on arrival. */
  moveToward(goal: P2, speed: number, dt: number): boolean;
  faceToward(point: P2, dt: number): void;
  animate(name: AnimName, opts?: { once?: boolean; restart?: boolean }): void;
  /** Displaces him through the collision world (knockback, sidestep). */
  push(dx: number, dz: number): void;
  /** World position of the sword hand (for the wind-up glint). */
  swordHand(): Vector3;
  /** Struck or spotted the player at `at`: alerted and engaged at once. */
  provoke(at: P2): void;
  /** Shows or hides the body (hidden while the camera is inside it). */
  setShown(shown: boolean): void;
  /** Dies with `fall` (the death clip by default) and stays down. */
  kill(fall?: AnimName): void;
}
