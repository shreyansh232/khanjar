// Pure crowd layout: who walks which path in which cluster, where chatting groups
// stand, and the separation push that keeps bodies from overlapping.
import { CROWD_PATHS, type Vec2 } from '../world/layout';
import type { P2 } from './geometry';
import { between, seededRandom } from './random';

export const CROWD_TUNING = {
  walkers: 28,
  minSpeed: 1.0,
  maxSpeed: 1.5,
  /** Minimum spacing between civilians. */
  personalSpace: 0.7,
  /** Seconds between pauses, and how long a pause lasts. */
  pauseEvery: [10, 22] as const,
  pauseFor: [2, 4.5] as const,
} as const;

/**
 * Chatting groups gather at alley mouths along the target's route — clear of stalls and
 * street clutter, and good places to blend.
 */
export const CHAT_SPOTS: readonly Vec2[] = [[-3.5, -27], [3.5, -13], [-3.5, 13], [-15, -2.3]];
const GROUP_RADIUS = 0.75;
const CLUSTER_SIZES = [3, 4, 2, 3, 4, 3, 2, 4, 3] as const;

export interface ClusterPlan {
  path: number;
  /** Waypoint the leader starts at and walks towards next. */
  startIndex: number;
  direction: 1 | -1;
  speed: number;
  /** Per member: [sideways, forwards] offset from the leader in metres, and a visual seed. */
  members: { side: number; ahead: number; seed: number }[];
}

export interface ChatterPlan {
  x: number;
  z: number;
  /** Height of the floor, about; the street when left out. */
  level?: number;
  facing: number;
  seed: number;
}

export function planClusters(seed: number): ClusterPlan[] {
  const rand = seededRandom(seed);
  const clusters: ClusterPlan[] = [];
  let remaining = CROWD_TUNING.walkers;
  for (let i = 0; remaining > 0; i++) {
    const size = Math.min(CLUSTER_SIZES[i % CLUSTER_SIZES.length], remaining);
    remaining -= size;
    const path = i % CROWD_PATHS.length;
    clusters.push({
      path,
      startIndex: Math.floor(rand() * CROWD_PATHS[path].length),
      direction: rand() < 0.5 ? 1 : -1,
      speed: between(rand, CROWD_TUNING.minSpeed, CROWD_TUNING.maxSpeed),
      members: Array.from({ length: size }, (_, m) => ({
        side: (m % 2 === 0 ? -1 : 1) * between(rand, 0.35, 0.8),
        ahead: -Math.floor(m / 2) * between(rand, 0.7, 1.1),
        seed: 100 + clusters.length * 10 + m,
      })),
    });
  }
  return clusters;
}

/** Three or four people per spot, standing in a ring and facing its centre. */
export function planChatters(seed: number): ChatterPlan[] {
  const rand = seededRandom(seed);
  return CHAT_SPOTS.flatMap(([cx, cz], g) => {
    const size = 3 + (g % 2);
    const turn = rand() * Math.PI * 2;
    return Array.from({ length: size }, (_, m) => {
      const angle = turn + (m / size) * Math.PI * 2;
      const x = cx + Math.sin(angle) * GROUP_RADIUS;
      const z = cz + Math.cos(angle) * GROUP_RADIUS;
      return { x, z, facing: Math.atan2(cx - x, cz - z), seed: 500 + g * 10 + m };
    });
  });
}

/**
 * Pushes civilians apart (and away from fixed obstacles such as guards and the player)
 * so no two are closer than `space`. Mutates `bodies`.
 */
export function separate(bodies: readonly P2[], obstacles: readonly P2[], space: number): void {
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) pushApart(bodies[i], bodies[j], space, 0.5);
    for (const obstacle of obstacles) pushApart(bodies[i], obstacle, space, 1);
  }
}

/** Moves `a` (and `b` by the remaining share) apart until they are `space` apart. */
function pushApart(a: P2, b: P2, space: number, shareA: number): void {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const dist = Math.hypot(dx, dz);
  if (dist >= space) return;
  const close = dist > 1e-6;
  const nx = close ? dx / dist : 1;
  const nz = close ? dz / dist : 0;
  const overlap = space - dist;
  a.x += nx * overlap * shareA;
  a.z += nz * overlap * shareA;
  if (shareA < 1) {
    b.x -= nx * overlap * (1 - shareA);
    b.z -= nz * overlap * (1 - shareA);
  }
}
