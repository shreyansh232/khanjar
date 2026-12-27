// The three men of the powder magazine. Two walk by, pacing from wall to wall so that their eyes are never long on
// the north end, and one sits on his heels by the table with his back to it.
import type { Post } from '../ai/errand';
import { Guard } from '../ai/guards';
import type { Posse } from '../ai/standoff';
import type { GameContext } from '../core/types';
import type { Vec2 } from '../world/layout';

const SEAT: Vec2 = [-117.4, 22.2];
export const SITTING: Post = { at: { x: SEAT[0], y: 0, z: SEAT[1] }, face: -Math.PI / 2, crouched: true };
const ROUNDS: ReadonlyArray<readonly Vec2[]> = [[[-118.5, 15.3], [-113.6, 15.3]], [[-113.6, 18.2], [-118.2, 18.2]]];
/** Numbers of their own, so that nobody else's looks change with theirs. */
const FIRST_ID = 90;

/** The man who sits, then the two who walk. */
export function magazineMen(ctx: GameContext, posse: Posse): Guard[] {
  return [[SEAT, SEAT], ...ROUNDS].map((points, i) => new Guard(ctx, points, FIRST_ID + i, 'regular', 0, { posse }));
}
