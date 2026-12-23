import { describe, expect, it } from 'vitest';
import { ResolutionGovernor } from './quality';

function run(governor: ResolutionGovernor, ms: number, seconds: number): void {
  for (let t = 0; t < seconds; t += ms / 1000) governor.frame(ms);
}

describe('ResolutionGovernor', () => {
  it('stays at full resolution while frames are on time', () => {
    const g = new ResolutionGovernor();
    run(g, 16.7, 30);
    expect(g.scale).toBe(1);
  });

  it('steps down when frames run late, and climbs back once they are easy', () => {
    const g = new ResolutionGovernor();
    run(g, 30, 2);
    expect(g.scale).toBeLessThan(1);
    run(g, 16.7, 40);
    expect(g.scale).toBe(1);
  });

  it('ignores a single long stall', () => {
    const g = new ResolutionGovernor();
    g.frame(900);
    expect(g.scale).toBe(1);
  });
});
