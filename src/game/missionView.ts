// What the mission shows of itself: to the HUD, to the story layer and to the browser tests.
import type { Vector3 } from 'three';
import type { GuardView } from '../ai/guards';
import type { TargetView } from '../ai/target';
import type { CombatView } from '../combat/director';
import type { Mission } from '../core/types';
import type { Minimap } from '../ui/minimap';
import type { ClerkTrail } from './clerkTrail';
import type { Double } from './double';
import type { Optional } from './fortRules';
import type { StepId } from './objectives';
import type { Portering } from './portering';
import type { Prisoners } from './prisoners';
import type { Tally } from './record';
import type { ReportFacts } from './reportFacts';
import type { Ward } from './ward';

/** Mission plus read-only handles for the HUD and e2e tests. */
export interface KhanjarMission extends Mission {
  readonly target: TargetView;
  /** The bazaar's street guards and the fort's garrison. */
  readonly guards: readonly GuardView[];
  /** The men a warned fort stands in its audience hall; out of the world until then. */
  readonly hall: readonly GuardView[];
  /** Guards of the other quarters. */
  readonly watch: readonly GuardView[];
  readonly combat: CombatView;
  /** The mini-map, so the mission (and tests) can set objective markers and read redraws. */
  readonly minimap: Minimap;
  /** Civilians currently running from a scare. */
  readonly fleeing: number;
  /** Standing in the fort's restricted ground. */
  readonly restricted: boolean;
  /** Mukund's ledger has been taken. */
  readonly ledger: boolean;
  /** Optional objectives finished so far, as sentences. */
  readonly done: readonly string[];
  /** Live positions of the gate porters. */
  readonly porters: readonly Vector3[];
  /** Live position of the clerk at Mukund's desk. */
  readonly clerk: Vector3;
  /** The business of the clerk of the passes, and whether his pass is in Arman's sash. */
  readonly trail: ClerkTrail;
  /** The porters' load and the gate. */
  readonly portering: Portering;
  readonly hasPass: boolean;
  /** The forty-first cart: the magazine, the word at the well, noise and straw. */
  readonly ward: Ward;
  /** On the loft roof with nobody behind him. */
  readonly home: boolean;
  /** What the report and the last page turn on. */
  readonly facts: ReportFacts;
  /** Arman has heard the word for the inner gate. */
  word: boolean;
  /** The step of the contract he is at. */
  readonly step: StepId;
  /** The pigeon has been let go on this attempt. */
  readonly overlooked: boolean;
  /** How it is being done, so far. */
  readonly record: Tally;
  /** The opportunities taken, for the story. */
  readonly deeds: ReadonlySet<Optional>;
  readonly nathuDead: boolean;
  readonly double: Double;
  /** Where a fallen man would go on from, or null. */
  readonly checkpoint: string | null;
  /** The cell prisoners (breakout state, for tests). */
  readonly prisoners: Prisoners;
  /**
   * Cutscene time: the crowd, patrols and the mark keep moving at `dt`, but nobody watches the player and no
   * rule fires; guards stay blind for a moment after the scene too. `markHeld`: the scene has borrowed the mark.
   */
  ambient(dt: number, markHeld?: boolean): void;
  /** Fewer people in the streets, for a machine that cannot keep up. */
  thinCrowd(on: boolean): void;
  /** Starts the contract over. */
  restart(): void;
}
