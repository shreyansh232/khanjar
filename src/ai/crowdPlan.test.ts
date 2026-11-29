import { describe, expect, it } from 'vitest';
import { CHAT_SPOTS, CROWD_TUNING, planChatters, planClusters, separate } from './crowdPlan';

describe('planClusters', () => {
  const clusters = planClusters(7);
  it('places exactly the configured number of walkers', () => {
    expect(clusters.reduce((n, c) => n + c.members.length, 0)).toBe(CROWD_TUNING.walkers);
  });
  it('keeps speeds in range and is deterministic', () => {
    for (const c of clusters) {
      expect(c.speed).toBeGreaterThanOrEqual(CROWD_TUNING.minSpeed);
      expect(c.speed).toBeLessThanOrEqual(CROWD_TUNING.maxSpeed);
    }
    expect(planClusters(7)).toEqual(clusters);
  });
  it('gives every member a distinct visual seed', () => {
    const seeds = clusters.flatMap((c) => c.members.map((m) => m.seed));
    expect(new Set(seeds).size).toBe(seeds.length);
  });
});

describe('planChatters', () => {
  it('puts 3-4 people at every spot, facing inward', () => {
    const chatters = planChatters(3);
    expect(chatters.length).toBeGreaterThanOrEqual(CHAT_SPOTS.length * 3);
    const [cx, cz] = CHAT_SPOTS[0];
    const first = chatters[0];
    const facingCentre = Math.atan2(cx - first.x, cz - first.z);
    expect(first.facing).toBeCloseTo(facingCentre);
    expect(Math.hypot(first.x - cx, first.z - cz)).toBeLessThan(1);
  });
});

describe('separate', () => {
  it('pushes overlapping bodies to the minimum spacing', () => {
    const bodies = [{ x: 0, z: 0 }, { x: 0.2, z: 0 }];
    separate(bodies, [], 0.7);
    expect(bodies[1].x - bodies[0].x).toBeCloseTo(0.7);
  });
  it('moves only the civilian when an obstacle is close', () => {
    const bodies = [{ x: 0.1, z: 0 }];
    const obstacle = { x: 0, z: 0 };
    separate(bodies, [obstacle], 0.7);
    expect(bodies[0].x).toBeCloseTo(0.7);
    expect(obstacle).toEqual({ x: 0, z: 0 });
  });
});
