// Who is about in the quarters beyond the bazaar: a few walking parties on every lane and a ring at every gathering
// place. Pure layout from the district data; districtFolk.ts gives bodies to whoever is near enough to be seen.
import type { Vec2 } from '../world/layout';
import { DISTRICTS } from '../world/agra/districts';
import type { ChatterPlan, ClusterPlan } from './crowdPlan';
import { CROWD_TUNING } from './crowdPlan';
import { between, seededRandom } from './random';

/** One walking party for this much lane, m. */
const METRES_PER_PARTY = 38;
const PARTY_SIZES = [2, 3, 1, 2, 3, 2] as const;
/** How far beside and behind the leader people walk: closer than in the bazaar, for narrower lanes. */
const ABREAST = [0.35, 0.6] as const;
const BEHIND = [0.8, 1.2] as const;
/** Seeds above the bazaar's, so nobody in the quarters is the double of somebody there. */
const FIRST_SEED = 2000;

export type FolkPlan =
  | { readonly kind: 'walk'; readonly district: string; readonly points: readonly Vec2[]; readonly party: ClusterPlan }
  | { readonly kind: 'stand'; readonly district: string; readonly places: readonly ChatterPlan[] };

const lengthOf = (points: readonly Vec2[]): number => points.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - points[i][0], z - points[i][1]), 0);

export function planFolk(seed: number): FolkPlan[] {
  const rand = seededRandom(seed);
  const plans: FolkPlan[] = [];
  let next = FIRST_SEED;
  for (const { id, paths, gatherings } of DISTRICTS) {
    for (const [path, points] of paths.entries()) {
      const parties = Math.max(1, Math.round(lengthOf(points) / METRES_PER_PARTY));
      for (let i = 0; i < parties; i++) {
        const size = PARTY_SIZES[plans.length % PARTY_SIZES.length];
        plans.push({
          kind: 'walk', district: id, points,
          party: {
            path, startIndex: Math.floor(((i + rand()) / parties) * points.length), direction: rand() < 0.5 ? 1 : -1,
            speed: between(rand, CROWD_TUNING.minSpeed, CROWD_TUNING.maxSpeed),
            members: Array.from({ length: size }, (_, m) => ({
              side: size === 1 ? 0 : (m % 2 === 0 ? -1 : 1) * between(rand, ...ABREAST), ahead: -Math.floor(m / 2) * between(rand, ...BEHIND), seed: next++,
            })),
          },
        });
      }
    }
    for (const { at: [cx, cz], count, radius } of gatherings) {
      const turn = rand() * Math.PI * 2;
      plans.push({
        kind: 'stand', district: id,
        places: Array.from({ length: count }, (_, m) => {
          const angle = turn + (m / count) * Math.PI * 2;
          const [x, z] = [cx + Math.sin(angle) * radius, cz + Math.cos(angle) * radius];
          return { x, z, facing: Math.atan2(cx - x, cz - z), seed: next++ };
        }),
      });
    }
  }
  return plans;
}
