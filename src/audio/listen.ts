// Subscribes to game events by name without needing each one declared in GameEvents yet, so audio
// keeps working while combat events evolve. Payload fields are optional and read defensively.
import { events, type Point, type Weapon } from '../core/events';

export interface Payload {
  at?: Point;
  weapon?: Weapon;
  victim?: string;
  lethal?: boolean;
  damage?: number;
  /** A swing's step in the player's chain (0: an enemy's), and whether a parry was smashed through, or raised at the last moment. */
  combo?: number;
  broken?: boolean;
  perfect?: boolean;
  stealth?: boolean;
  /** Why a guard was alerted: sight, shout or body. */
  cause?: string;
  /** Ranged events: the draw stage, and what an arrow or knife hit. */
  stage?: string;
  target?: string;
}

interface LooseBus { on(name: string, listener: (payload: Payload) => void): () => void }

const bus = events as unknown as LooseBus;

export function onGameEvent(name: string, listener: (payload: Payload) => void): () => void {
  return bus.on(name, listener);
}
