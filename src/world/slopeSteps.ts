// A sloping roof a man may stand on is made solid as a stair of thin steps, so that his soles are on what is drawn.

/** A step rises no more than this, m: a sole is never further from the slope than half of it. */
const RISE = 0.048;

/**
 * The steps of a roof that climbs `rise` m over `run` m from its low edge: how far `up` over that edge each one's top is,
 * and how far in `from` the edge it begins, which is where the roof is half a step under it. The first is the edge itself.
 */
export function slopeSteps(rise: number, run: number): { from: number; up: number }[] {
  const steps = Math.ceil(rise / RISE - 1e-6);
  return Array.from({ length: steps + 1 }, (_, i) => ({ up: (i * rise) / steps, from: (Math.max(0, i - 0.5) * run) / steps }));
}
