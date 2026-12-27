// The contract as steps: one clear thing to do now, and where. Steps only ever go forward within an attempt, so
// turning back for something never unsays what was reached. The clerk's pass is a thing done, not a place reached:
// without it the contract stays with the clerk, wherever Arman walks. Pure: the mission feeds it facts.
import type { MissionState } from '../core/types';
import { GATE_FRONT, HALL_DOOR, inDarkHall, INNER_GATE_FRONT, inPalace, insideWalls, LOFT, MAGAZINE_DOOR, MAIDAN, onTheHighRoof, onTheMaidan, onTheRoad, OVERLOOK, PIGEON_BASKET, WAY_HOME, WAY_UP, wayToHall, type Place } from './places';

export type StepId = 'overlook' | 'pigeon' | 'clerk' | 'follow' | 'courtyard' | 'chase' | 'approach' | 'enter' | 'cart' | 'palace' | 'strike' | 'hall' | 'getOut' | 'home';

export interface Step {
  readonly id: StepId;
  /** Named on screen as it begins; `text` then stays in the corner. */
  readonly title: string;
  readonly text: string;
  /** Where to go for it; null when the marker follows somebody (clerkTrail.ts), or when Mukund himself is marked. */
  readonly goal: { readonly at: Place; readonly label: string } | null;
}

export const STEPS: Record<StepId, Step> = {
  overlook: {
    id: 'overlook', title: 'The high roof', text: 'Climb to the high roof at the end of the bazaar and look over the qila.',
    goal: { at: { ...OVERLOOK }, label: 'High roof' },
  },
  pigeon: {
    id: 'pigeon', title: 'The pigeon', text: 'Let the pigeon go. Its basket is by the edge.',
    goal: { at: PIGEON_BASKET, label: 'Let the pigeon go' },
  },
  clerk: {
    id: 'clerk', title: 'The man with the passes', text: 'Rai Mukund’s clerk writes the passes. Find out who he is.',
    goal: null,
  },
  follow: { id: 'follow', title: 'Follow him', text: 'Follow Kesho. Do not let him see your face.', goal: null },
  courtyard: { id: 'courtyard', title: 'The courtyard', text: 'Hear what they say. Do not let Kesho see your face.', goal: null },
  chase: { id: 'chase', title: 'The runner', text: 'The runner has seen you. Catch him before the gate.', goal: null },
  approach: { id: 'approach', title: 'The west road', text: 'Rai Mukund is in the qila until dark. Follow the west road to its walls.', goal: { at: MAIDAN, label: 'The qila' } },
  enter: { id: 'enter', title: 'Father’s word', text: 'Take up a load and go in with the porters.', goal: { at: GATE_FRONT, label: 'The gate' } },
  cart: { id: 'cart', title: 'The forty-first cart', text: 'One cart too many. See what came in on it.', goal: { at: MAGAZINE_DOOR, label: 'The magazine' } },
  palace: { id: 'palace', title: 'The second wall', text: 'The palace is behind the second wall. Get in.', goal: null },
  strike: { id: 'strike', title: 'The man at the desk', text: 'Rai Mukund is at his desk. Get to him.', goal: null },
  hall: { id: 'hall', title: 'Rai Mukund', text: 'He is in the hall with no lamps. Go in to him, or bring him out.', goal: { at: HALL_DOOR, label: 'The dark hall' } },
  getOut: { id: 'getOut', title: 'Out', text: 'He is dead. Get out.', goal: null },
  home: { id: 'home', title: 'Lose them', text: 'Lose them. Do not lead them home.', goal: { at: LOFT, label: 'Safehouse' } },
};

/** With the word the inner gate is the way the contract points. */
const WITH_WORD: Step = { ...STEPS.palace, goal: { at: INNER_GATE_FRONT, label: 'The inner gate' } };

/** The letter, or an alarm, has brought him out: he is marked himself, and the hall is not where to go. */
const OUT_OF_HALL: Step = { ...STEPS.hall, text: 'He has left the dark hall. Get to him.', goal: null };

/** Higher than this he is up on the houses, m. */
const UP = 3;

/** Steps that end on a roof, and the wall that goes up to it: most have no holds. */
const CLIMBS: Partial<Record<StepId, Place>> = { overlook: WAY_UP, pigeon: WAY_UP, home: WAY_HOME };

/** Where to go for `step` from `at`: a roof begins at the wall that can be climbed. */
export function goalOf(step: Step, at: Place): Step['goal'] {
  if (step.id === 'hall' && step.goal) return inDarkHall(at) ? null : wayToHall(at); // in there he has his own eyes
  const wall = CLIMBS[step.id];
  return wall && at.y < UP ? { at: wall, label: 'Climb here' } : step.goal;
}

const BEFORE: readonly StepId[] = ['overlook', 'pigeon', 'clerk', 'follow', 'courtyard', 'approach', 'enter', 'cart', 'palace', 'strike', 'hall'];
/** The mark is shown from the moment Arman is inside with him. */
const MARK_KNOWN: ReadonlySet<StepId> = new Set(['palace', 'strike', 'hall']);

export interface Facts {
  readonly state: MissionState;
  readonly at: Place;
  /** The pigeon has flown: the overlook is done. */
  readonly overlooked: boolean;
  /** Arman knows which man is the clerk. */
  readonly marked: boolean;
  /** The clerk has come to the courtyard he was bound for. */
  readonly atCourt: boolean;
  /** The clerk’s pass is in Arman’s sash. */
  readonly hasPass: boolean;
  /** The runner is away with the letter and can still be caught. */
  readonly chasing: boolean;
  /** He has seen what came in under the marble. */
  readonly sacksSeen: boolean;
  /** Arman has heard the word for the inner gate. */
  readonly word: boolean;
  /** The man at the desk has been let go, or struck down. */
  readonly deskDone: boolean;
  /** Mukund is about, and not in his hall. */
  readonly markOut: boolean;
}

export class Steps {
  private reached = 0;

  /** The step the facts are at now, never one before the furthest reached. */
  update(facts: Facts): Step {
    if (facts.state === 'escape') return STEPS[insideWalls(facts.at) ? 'getOut' : 'home'];
    // A chase is an interruption, not a rung: whatever comes of it, the contract is where it was.
    if (facts.chasing) return STEPS.chase;
    this.reached = Math.max(this.reached, BEFORE.indexOf(stepAt(facts)));
    const step = STEPS[BEFORE[this.reached]];
    if (step === STEPS.hall && facts.markOut) return OUT_OF_HALL;
    return step === STEPS.palace && facts.word ? WITH_WORD : step;
  }

  static showsMark(step: Step): boolean {
    return MARK_KNOWN.has(step.id);
  }

  reset(): void {
    this.reached = 0;
  }

  /** Back to how far a checkpoint had got. */
  rewind(step: StepId): void {
    this.reached = Math.max(0, BEFORE.indexOf(step));
  }
}

function stepAt({ at, overlooked, marked, atCourt, hasPass, deskDone, sacksSeen }: Facts): StepId {
  if (!hasPass) {
    if (atCourt) return 'courtyard';
    if (marked) return 'follow';
    if (overlooked || onTheRoad(at)) return 'clerk';
    return onTheHighRoof(at) ? 'pigeon' : 'overlook';
  }
  // Whoever finds the hall first has no more business at the desk.
  if (deskDone || inDarkHall(at)) return 'hall';
  if (inPalace(at)) return 'strike';
  // In the palace already, the sacks stay to be looked into if he likes: the step does not call him back.
  if (insideWalls(at)) return sacksSeen ? 'palace' : 'cart';
  return onTheMaidan(at) ? 'enter' : 'approach';
}
