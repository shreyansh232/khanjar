// What others see of a guard, what he is told of the player each frame, and how one guard is set apart from another.
import type { Vector3 } from 'three';
import type { EnemyFighter } from '../combat/fighter';
import type { Archetype } from '../combat/tuning';
import type { Player } from '../core/types';
import type { Volley } from './bowman';
import type { GuardState } from './guardBrain';
import type { Halt } from './guardDuty';
import type { Posse } from './standoff';
import type { Trail } from './trail';

/** Read-only snapshot for the HUD and e2e tests. */
export interface GuardView {
  readonly position: Vector3;
  readonly facing: number;
  readonly state: GuardState;
  readonly detection: number;
  readonly alive: boolean;
  readonly archetype: Archetype;
  readonly engaged: boolean;
  readonly fighter: EnemyFighter;
  /** What he knows of the player while hunting him, or null. */
  readonly trail: Trail | null;
}

export interface PlayerSighting {
  player: Player;
  blended: boolean;
  /** False outside stalk/escape: guards keep walking but ignore the player. */
  watching: boolean;
  /** A scene is playing: whoever is hunting stands, clocks and all, until it is over. */
  scene?: boolean;
  /** Multiplies how fast suspicion fills (trespassers in the fort are read more sharply); 1 when absent. */
  rateScale?: number;
  /** He is where he must not be, or the mark is dead and every man looks for him: to nobody is he a passer-by. */
  suspect?: boolean;
  /** He passes for one of their own: nothing about him is worth a look, to any man not already hunting him. */
  passes?: boolean;
  /** This man or the one he looks for is where no lamp burns. */
  dark?: boolean;
}

/** Optional extras: a post guard stands still facing `facing`; archers share a `volley`, hunters a `posse`. */
export interface GuardOptions {
  facing?: number;
  volley?: Volley;
  posse?: Posse;
  /** Carries the postern key (the havildar); `Guard.takeKey` lifts it. */
  keyHolder?: boolean;
  /** Of the watch in the public streets: whoever walks there is a passer-by to him until he has cause to hunt him. */
  ofTheStreet?: boolean;
  /** Stands on his round, point by point. */
  halts?: readonly (Halt | null)[];
  /** How he looks, when not as his archetype does. */
  figure?: 'captain';
}
