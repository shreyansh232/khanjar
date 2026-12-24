// Two things to bring home besides the book: what is under the marble, seen with his own eyes, and the clerk's word on
// paper. Neither is needed to finish the contract; both change what is said on the roof afterwards.
import type { Body } from '../ai/body';
import type { Optional } from './fortRules';
import type { Interaction } from './interactions';
import { SACKS } from './places';

export interface Witness {
  /** The clerk who keeps Rai Mukund's book. */
  readonly clerk: Pick<Body, 'position' | 'alive'>;
  /** The clerk will not put a living master on paper. */
  readonly markDead: () => boolean;
}

export function buildEvidence({ clerk, markDead }: Witness, done: Set<Optional>): Interaction[] {
  return [
    {
      id: 'sacks',
      at: () => SACKS,
      label: 'Look in the sacks',
      reach: 1.9,
      discoverAt: 10,
      available: () => !done.has('sacks'),
      perform: () => { done.add('sacks'); },
    },
    {
      id: 'page',
      at: () => clerk.position,
      label: 'Have the clerk write it down',
      reach: 2.4,
      discoverAt: 14,
      available: () => markDead() && clerk.alive && !done.has('page'),
      perform: () => { done.add('page'); },
    },
  ];
}
