// Casting by description. A seed is only a number: when the wardrobe changes it can turn an official into a labourer
// without a word. So the story says who somebody is, and takes the first seed that dresses him so.
import { CIVILIAN_CLOTH, pickVariant, type PersonId } from '../characters/variants';

/** The dyes by name, in the order of CIVILIAN_CLOTH. */
const [, INDIGO, MADDER, COTTON, TURMERIC, , ROSE] = CIVILIAN_CLOTH;
export const DYE = { INDIGO, MADDER, COTTON, TURMERIC, ROSE } as const;

/** What the audience knows somebody by. */
export interface Looks {
  readonly person: PersonId;
  readonly coat: number;
  readonly turban?: number;
}

/** Clear of the seeds of the crowd and the porters, so that nobody meets his exact double in the street. */
const FIRST = 1000;
const LAST = 9000;

export function wearsThat(seed: number, looks: Looks): boolean {
  const { person, dyes } = pickVariant('civilian', seed);
  return person === looks.person && dyes.main === looks.coat && (looks.turban === undefined || dyes.turban === looks.turban);
}

/** The first civilian who looks like this. Throws when the wardrobe has nobody of the kind: the cast must then be chosen again. */
export function seedOf(looks: Looks): number {
  for (let seed = FIRST; seed < LAST; seed++) if (wearsThat(seed, looks)) return seed;
  throw new Error(`Nobody in the wardrobe is a ${looks.person} in ${looks.coat.toString(16)}`);
}

/** Working men in the cells. The last is the mason who asked what was under the marble; he speaks again in the ending. */
export const PRISONERS = [DYE.INDIGO, DYE.ROSE, DYE.COTTON].map((coat) => seedOf({ person: 'man_dhoti', coat }));
/** The clerk who keeps Rai Mukund's book, at his desk and in the scene of the first meeting. */
export const CLERK = seedOf({ person: 'man_jama', coat: DYE.TURMERIC });
