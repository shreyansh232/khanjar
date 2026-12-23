// The contract as steps: one clear thing to do now, and where. Steps only ever go forward within an attempt, so
// turning back for something never unsays what was reached. Pure: the mission feeds it facts.
import type { MissionState } from '../core/types';
import { GATE_FRONT, inPalace, insideWalls, LOFT, MAIDAN, onTheMaidan, onTheRoad, OVERLOOK, WAY_UP, type Place } from './places';

export type StepId = 'overlook' | 'approach' | 'enter' | 'palace' | 'strike' | 'getOut' | 'home';

export interface Step {
  readonly id: StepId;
  /** Named on screen as it begins; `text` then stays in the corner. */
  readonly title: string;
  readonly text: string;
  /** Where to go for it; null when finding out is the point, or when Mukund himself is marked. */
  readonly goal: { readonly at: Place; readonly label: string } | null;
}

export const STEPS: Record<StepId, Step> = {
  overlook: {
    id: 'overlook', title: 'The high roof', text: 'Climb to the high roof at the end of the bazaar and look over the qila.',
    goal: { at: { ...OVERLOOK }, label: 'High roof' },
  },
  approach: { id: 'approach', title: 'The west road', text: 'Rai Mukund is in the qila until dark. Follow the west road to its walls.', goal: { at: MAIDAN, label: 'The qila' } },
  enter: { id: 'enter', title: 'A way in', text: 'Find a way into the qila. Listen, before you choose.', goal: { at: GATE_FRONT, label: 'The gate' } },
  palace: { id: 'palace', title: 'Inside', text: 'You are inside. Rai Mukund keeps his book in the palace, past the second wall.', goal: null },
  strike: { id: 'strike', title: 'Rai Mukund', text: 'Reach Rai Mukund. One strike, unseen if you can.', goal: null },
  getOut: { id: 'getOut', title: 'Out', text: 'He is dead. Get out of the qila, and walk while they let you.', goal: null },
  home: { id: 'home', title: 'Home', text: 'You are out. Lose them, and reach the safehouse roof.', goal: { at: LOFT, label: 'Safehouse' } },
};

/** Higher than this he is up on the houses, m. */
const UP = 3;

/** Where to go for `step` from `at`: a roof begins at the wall that can be climbed. */
export function goalOf(step: Step, at: Place): Step['goal'] {
  return step.id === 'overlook' && at.y < UP ? { at: WAY_UP, label: 'Climb here' } : step.goal;
}

const BEFORE: readonly StepId[] = ['overlook', 'approach', 'enter', 'palace', 'strike'];
/** The mark is shown from the moment Arman is inside with him. */
const MARK_KNOWN: ReadonlySet<StepId> = new Set(['palace', 'strike']);

export interface Facts {
  readonly state: MissionState;
  readonly at: Place;
  /** The pigeon has flown: the overlook is done. */
  readonly overlooked: boolean;
}

export class Steps {
  private reached = 0;

  /** The step the facts are at now, never one before the furthest reached. */
  update(facts: Facts): Step {
    if (facts.state === 'escape') return STEPS[insideWalls(facts.at) ? 'getOut' : 'home'];
    this.reached = Math.max(this.reached, BEFORE.indexOf(stepAt(facts)));
    return STEPS[BEFORE[this.reached]];
  }

  static showsMark(step: Step): boolean {
    return MARK_KNOWN.has(step.id);
  }

  reset(): void {
    this.reached = 0;
  }
}

function stepAt({ at, overlooked }: Facts): StepId {
  if (inPalace(at)) return 'strike';
  if (insideWalls(at)) return 'palace';
  if (onTheMaidan(at)) return 'enter';
  if (overlooked || onTheRoad(at)) return 'approach';
  return 'overlook';
}
