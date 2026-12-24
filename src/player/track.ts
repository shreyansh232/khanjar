// A number that passes through given values at given moments, smoothly and without overshooting them (monotone cubic),
// and runs on past the last one as fast as it came to it.
export type Key = readonly [at: number, value: number];

export class Track {
  private readonly slopes: number[];

  /** `startSlope` and `endSlope` are the speeds it comes in and goes out with (per unit of the moments). */
  constructor(private readonly keys: readonly Key[], startSlope?: number, endSlope?: number) {
    const steps = keys.slice(1).map(([at, value], i) => (value - keys[i][1]) / (at - keys[i][0]));
    const last = keys.length - 1;
    this.slopes = keys.map((_, i) => {
      if (i === 0) return tame(startSlope ?? steps[0], steps[0]);
      if (i === last) return tame(endSlope ?? steps[last - 1], steps[last - 1]);
      const [a, b] = [steps[i - 1], steps[i]];
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    });
  }

  /** The same, held at the first and the last value outside the moments. */
  within(t: number): number {
    const { keys } = this;
    return this.at(Math.min(keys[keys.length - 1][0], Math.max(keys[0][0], t)));
  }

  at(t: number): number {
    const { keys, slopes } = this;
    const last = keys.length - 1;
    if (t > keys[last][0]) return keys[last][1] + slopes[last] * (t - keys[last][0]);
    const next = Math.max(1, keys.findIndex(([at]) => at >= t));
    const [[t0, v0], [t1, v1]] = [keys[next - 1], keys[next]];
    const span = t1 - t0;
    const k = Math.max(0, (t - t0) / span);
    const [k2, k3] = [k * k, k * k * k];
    return v0 * (2 * k3 - 3 * k2 + 1) + slopes[next - 1] * span * (k3 - 2 * k2 + k) + v1 * (3 * k2 - 2 * k3) + slopes[next] * span * (k3 - k2);
  }
}

/** A speed that does not carry the curve past the next value: three times the way's own is the most a cubic can turn round. */
function tame(slope: number, step: number): number {
  return slope * step > 0 ? Math.sign(slope) * Math.min(Math.abs(slope), 3 * Math.abs(step)) : slope;
}
