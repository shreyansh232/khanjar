// The three men of the powder magazine. Two walk by, pacing from wall to wall and standing a while at each end with
// their faces to it, and one sits on his heels by the table with his back to the sacks.
import type { Post } from '../ai/errand';
import type { Halt } from '../ai/guardDuty';
import { Guard } from '../ai/guards';
import type { Posse } from '../ai/standoff';
import type { GameContext } from '../core/types';
import type { Vec2 } from '../world/layout';

const SEAT: Vec2 = [-117.4, 22.2];
export const SITTING: Post = { at: { x: SEAT[0], y: 0, z: SEAT[1] }, face: -Math.PI / 2, crouched: true };
/** A round: two ends, and at each how long he stands and which way he looks. */
interface Round { readonly points: readonly Vec2[]; readonly halts: readonly Halt[] }
const stand = (x: number, z: number, face: number, seconds: number) => ({ point: [x, z] as Vec2, face, seconds });
const round = (...ends: ReturnType<typeof stand>[]): Round => ({ points: ends.map((end) => end.point), halts: ends });
const EAST = Math.PI / 2, WEST = -Math.PI / 2, NORTH = 0;
/**
 * One paces the room some way north of the other, and each stands long at one end. Standing, they face a side wall or
 * the load, so that the straw by the door is never looked at and the way up to the sacks opens once a round.
 */
const ROUNDS: readonly Round[] = [
  round(stand(-118, 19, WEST, 7), stand(-112.4, 18.4, NORTH, 8)),
  round(stand(-113.6, 17.6, EAST, 11), stand(-119, 18.2, WEST, 2.25)),
];
/** The walking pace of a guard on his round (ai/guardDuty.ts), m/s. */
const PACE = 1.4;
/** He turns about this far short of each end (ai/body.ts counts that as arrived), m. */
const SHORT = 0.35;
const seconds = ({ points: [a, b], halts }: Round) =>
  (2 * (Math.hypot(b[0] - a[0], b[1] - a[1]) - 2 * SHORT)) / PACE + halts[0].seconds + halts[1].seconds;
/** How long until the two walkers are as they began, s. */
export const ROUND_SECONDS = seconds(ROUNDS[0]);
/** Numbers of their own, so that nobody else's looks change with theirs. */
const FIRST_ID = 90;

/** The man who sits, then the two who walk. */
export function magazineMen(ctx: GameContext, posse: Posse): Guard[] {
  return [{ points: [SEAT, SEAT], halts: undefined }, ...ROUNDS]
    .map(({ points, halts }, i) => new Guard(ctx, points, FIRST_ID + i, 'regular', 0, { posse, halts }));
}
