// What the combat system needs from an enemy it fights: his melee state plus a few body controls.
// Guards implement it (ai/guards.ts); the combat system never touches their patrol logic.
import type { Vector3 } from 'three';
import type { P2 } from '../ai/geometry';
import type { AnimName, Landing, LongStep, Span } from '../core/types';
import type { EnemyFighter } from './fighter';
import type { Archetype } from './tuning';

/** An arrow leaving a bow. */
export interface ArrowShot {
  from: Vector3;
  velocity: Vector3;
}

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
  /** Walks/runs toward `goal` around obstacles, facing `watch` if given, else where he goes; true on arrival. */
  moveToward(goal: P2, speed: number, dt: number, watch?: P2): boolean;
  /** Rocks his body the way of a blow (unit `push`, ground plane; `force` 1: a solid cut) that lands `on` him; see Character. */
  flinch(push: P2, force: number, on?: Landing, met?: Vector3): void;
  /** Where on him, in the world, a blow that lands `on` him goes; `left`: it comes from his left. */
  part(on: Landing, left: boolean): Vector3;
  /** What his blade reaches as he stands now; see Character. */
  bladeSpan(): Span | null;
  /** His own blow is due in `left` s, and is to cross `at`; without a point, the one he was told before. */
  cutFor(left: number, at?: Vector3): void;
  faceToward(point: P2, dt: number): void;
  animate(name: AnimName, opts?: { once?: boolean; restart?: boolean }): void;
  /** Displaces him through the collision world (knockback, sidestep). */
  push(dx: number, dz: number): void;
  /** Moves him a little under his own feet: like `push`, but never over an edge. */
  nudge(dx: number, dz: number): void;
  /** Tells his feet of a long step into a blow, every frame he is on his way. */
  lunge(step: LongStep): void;
  /** Tells his body of the blow he is winding up: due in `left` s of `of`, to play as `into`. Every frame of it. */
  gather(left: number, of: number, into: AnimName): void;
  /** World position of the sword hand (for the wind-up glint). */
  swordHand(): Vector3;
  /** Struck or spotted the player at `at`: alerted and engaged at once. */
  provoke(at: P2): void;
  /** Shows or hides the body (hidden while the camera is inside it). */
  setShown(shown: boolean): void;
  /** An archer is drawing his bow at the player (the telegraph). Always false for everyone else. */
  readonly drawing: boolean;
  /** The arrow loosed this frame (origin and launch velocity), or null; the combat system flies it. */
  takeShot(): ArrowShot | null;
  /** Dies and stays down. */
  kill(): void;
}
