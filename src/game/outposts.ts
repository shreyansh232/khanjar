// Mission-side choices from the fort plan: which archer posts are manned, and where the knife caches lie.
// Positions come from world/fortPlan.ts, so they follow the fort; change the selection here.
import { FORT_PLAN, type ArcherPost, type Vec3 } from '../world/fortPlan';

export type { ArcherPost };

/** The first three posts: the gatehouse roof and the two east bastions, watching the road. */
export const ARCHER_POSTS: readonly ArcherPost[] = FORT_PLAN.archerPosts.slice(0, 3);

/** Knife caches: [x, y, z] with y the height of the ground they lie on. */
export const KNIFE_CACHES: readonly Vec3[] = FORT_PLAN.knifeCaches;
