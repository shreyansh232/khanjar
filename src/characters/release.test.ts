import { describe, expect, it } from 'vitest';
import { Release } from './release';

const DT = 1 / 60;
const LENGTH = 0.5;

/** The share left after `frames` with the hold `away` from the shoulder. */
function after(release: Release, frames: number, away: number, share = 1): number {
  let left = share;
  for (let i = 0; i < frames; i++) left = release.of(share, away, LENGTH, DT);
  return left;
}

describe('Release', () => {
  it('leaves the move\'s share alone while the hold is in reach', () => {
    const release = new Release();
    expect(after(release, 10, 0.45)).toBe(1);
    expect(after(release, 10, 0.45, 0.4)).toBeCloseTo(0.4);
  });

  it('comes away smoothly from a hold that passes out of reach, and stays away', () => {
    const release = new Release();
    const shares = Array.from({ length: 10 }, () => release.of(1, 0.55, LENGTH, DT));
    shares.slice(1).forEach((share, i) => expect(share).toBeLessThanOrEqual(shares[i]));
    expect(shares[0]).toBeGreaterThan(0.8);
    expect(shares.at(-1)).toBe(0);
  });

  it('takes the next hold whole once the move has had the limb off', () => {
    const release = new Release();
    after(release, 10, 0.55);
    release.of(0, 0.9, LENGTH, DT);
    expect(release.of(1, 0.45, LENGTH, DT)).toBe(1);
  });
});
