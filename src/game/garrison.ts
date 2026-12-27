// Who stands guard: a few street guards in the bazaar, then the fort's garrison from FORT_PLAN (patrols by role,
// plus the manned archer posts), and apart from them the watch of the other quarters from the district data. The havildar on the north rampart carries the postern key.
import { Volley } from '../ai/bowman';
import { Guard } from '../ai/guards';
import { Posse } from '../ai/standoff';
import type { Archetype } from '../combat/tuning';
import type { CollisionWorld } from '../core/collision';
import type { GameContext } from '../core/types';
import { DISTRICTS } from '../world/agra/districts';
import { FORT_PLAN, type PatrolRole } from '../world/fortPlan';
import { GUARD_ROUTES, type Vec2 } from '../world/layout';
import { magazineMen } from './magazine';
import { ARCHER_POSTS } from './outposts';

/** How a plan role fights. */
const ARCHETYPE: Record<PatrolRole, Archetype> = {
  guard: 'regular', archer: 'archer', brute: 'brute', agile: 'agile', havildar: 'regular',
};

/** The bazaar's street guards: which route, who, and whether they walk it backwards. The first men Arman meets are the plainest to read. */
const STREET: readonly { route: number; archetype: Archetype; reversed?: boolean }[] = [
  { route: 0, archetype: 'regular' },
  { route: 1, archetype: 'brute' },
  { route: 2, archetype: 'regular' },
  { route: 0, archetype: 'regular', reversed: true },
];

/** A man who stands where he is put and faces one way. */
interface Post { readonly at: Vec2; readonly facing: number }
const EAST = Math.PI / 2;

/** He who keeps the front door of the dark hall, outside it, looking away from it. */
const HALL_DOOR_POST: Post = { at: [-130.9, -20], facing: EAST };
/** He at its back door strolls over to the scrolls in that room now and then, and reads there with his back to both doors. */
const BACK_DOOR_ROUND = { points: [[-151.4, -20], [-158.2, -23.4]], halts: [{ face: -EAST, seconds: 6 }, { face: Math.PI, seconds: 13 }] } as const;
/** Where the two extra men of a warned fort stand, inside it, each watching a door. */
const HALL_POSTS: readonly Post[] = [{ at: [-143.8, -18.8], facing: EAST }, { at: [-134.4, -18.8], facing: -EAST }];
/** The two whose rounds pass the well, by where they begin: the one who has the watch there, and his relief. */
const AT_WELL: readonly Vec2[] = [[-98.5, -9.5], [-94, -9]];

/** How far above a post's nominal level its floor may be (a pavilion deck), and the footprint probed, m. */
const POST_REACH = 0.6;
const POST_RADIUS = 0.3;

export interface Garrison {
  readonly guards: Guard[];
  /** Watchmen and private guards of the other quarters: they fight and spread word, but serve no alarm in the fort. */
  readonly watch: Guard[];
  /** The havildar, who holds the postern key. */
  readonly havildar: Guard;
  /** Guards stationed in the bazaar (not the fort). */
  readonly streetCount: number;
  /** Men of the garrison who are at their posts only when the fort has been warned; not among `guards`. */
  readonly hall: readonly Guard[];
  /** The man at the main gate. */
  readonly sentry: Guard;
  /** The man before the inner gate, and the one behind it. */
  readonly inner: readonly [Guard, Guard];
  /** Zorawar, captain of the gate: one of the brutes, with a look of his own. */
  readonly captain: Guard;
  /** The three in the magazine, the sitting man first; among `guards`, at their end. */
  readonly magazine: readonly Guard[];
  /** The two who change over at the well. */
  readonly well: readonly [Guard, Guard];
}

export function buildGarrison(ctx: GameContext, collision: CollisionWorld): Garrison {
  const volley = new Volley();
  const posse = new Posse();
  const guards: Guard[] = STREET.map(({ route, archetype, reversed }, i) => {
    const points: readonly Vec2[] = reversed ? [...GUARD_ROUTES[route]].reverse() : GUARD_ROUTES[route];
    return new Guard(ctx, points, i, archetype, 0, { posse, ofTheStreet: true });
  });
  const streetCount = guards.length;
  let havildar: Guard | null = null;
  let sentry: Guard | null = null;
  let captain: Guard | null = null;
  const inner: Guard[] = [];
  for (const { points, level, role, sentry: facing, inner: atInnerGate, captain: isCaptain, halts } of FORT_PLAN.patrols) {
    // The sentry looks out on a public road: a man walking by is nothing to him.
    const guard = new Guard(ctx, points, guards.length, ARCHETYPE[role], level, {
      volley, posse, keyHolder: role === 'havildar', facing, ofTheStreet: facing !== undefined, halts, figure: isCaptain ? 'captain' : undefined,
    });
    if (isCaptain) captain = guard;
    if (role === 'havildar') havildar = guard;
    if (facing !== undefined) sentry = guard;
    if (atInnerGate) inner.push(guard);
    guards.push(guard);
  }
  for (const { x, z, level, facing } of ARCHER_POSTS) {
    const spot: Vec2 = [x, z];
    // Stand on whatever the post really is (a pavilion deck sits a step above the wall walk).
    const standing = collision.groundAt(x, z, level + POST_REACH, POST_RADIUS);
    guards.push(new Guard(ctx, [spot, spot], guards.length, 'archer', Math.max(level, standing), { facing, volley }));
  }
  if (!havildar) throw new Error('FORT_PLAN has no havildar patrol');
  if (!sentry) throw new Error('FORT_PLAN has no sentry at the gate');
  if (!captain) throw new Error('FORT_PLAN has no captain of the gate');
  const [front, behind] = inner;
  if (!front || !behind) throw new Error('FORT_PLAN has no two men at the inner gate');
  const { at: door, facing: outward } = HALL_DOOR_POST;
  guards.push(new Guard(ctx, [door, door], guards.length, 'regular', 0, { facing: outward }));
  guards.push(new Guard(ctx, BACK_DOOR_ROUND.points, guards.length, 'regular', 0, { halts: BACK_DOOR_ROUND.halts }));
  const hall = HALL_POSTS.map(({ at, facing }, i) => new Guard(ctx, [at, at], guards.length + i, 'regular', 0, { facing }));
  const watch = DISTRICTS.flatMap((d) => d.rounds).map(({ points, level, who }, i) => new Guard(ctx, points, guards.length + i, who ?? 'regular', level, { ofTheStreet: true }));
  const [onWatch, relief] = AT_WELL.map(([x, z]) => guards.find((g) => g.position.x === x && g.position.z === z)!);
  const magazine = magazineMen(ctx, posse);
  guards.push(...magazine);
  return { guards, watch, havildar, streetCount, hall, sentry, inner: [front, behind], captain, magazine, well: [onWatch, relief] };
}
