// What Zorawar, captain of the gate, decides: which way out to stand in and what he says to the man who comes. Pure.
import { distanceXZ, type P2 } from '../ai/geometry';
import { CULVERT, FORT_BOUNDS, GATE, POSTERN, THICK } from '../world/fortLayout';
import { WAYS_IN, type Place, type WayIn } from './places';

interface Door { readonly at: Place; readonly facing: number }

/** Where he stands in each way out on the ground, just inside it and facing into the fort. */
export const DOORS: Partial<Record<WayIn, Door>> = {
  gate: { at: { x: GATE.x - 0.5, y: 0, z: 0 }, facing: -Math.PI / 2 },
  drain: { at: { x: CULVERT.x, y: 0, z: FORT_BOUNDS.south + THICK + 1.2 }, facing: 0 },
  postern: { at: { x: POSTERN.x, y: 0, z: FORT_BOUNDS.north - THICK - 1.2 }, facing: Math.PI },
};
/** He changes his mind only for a way this much nearer to Arman, m: nobody paces between two doors. */
const CHANGES_FOR = 12;

/** The way of `open` nearest to `him`, or still `now` while none is clearly nearer. */
export function wayToHold(open: readonly WayIn[], him: P2, now: WayIn | null): WayIn | null {
  const far = (way: WayIn): number => distanceXZ(DOORS[way]!.at, him);
  const nearest = open.filter((way) => DOORS[way]).sort((a, b) => far(a) - far(b))[0] ?? null;
  return now && nearest && far(nearest) > far(now) - CHANGES_FOR ? now : nearest;
}

/** `pass`: Arman came in by the gate on the clerk's pass. */
export const captainLine = (pass: boolean): string =>
  (pass ? 'You walked in under my gate with a dead man’s seal. You will not walk out.' : 'Nobody came in by my gate tonight. So nobody leaves by it.');

/** How the way is named to the player: "the gate". */
export const wayName = (way: WayIn): string => WAYS_IN[way].label.toLowerCase();
