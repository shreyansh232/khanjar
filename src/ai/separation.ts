// Keeping bodies out of each other: the one helper guards, porters and the mark share.
import type { P2 } from './geometry';

/** Shoulder to shoulder is as close as two people stand, m. */
export const BODY_SPACE = 0.9;
/** A man who means to fight or to pass may stand this close to the player (the two bodies touching), m. */
export const PLAYER_SPACE = 0.65;
/** Bodies this far apart in height are on different floors. */
const SAME_FLOOR = 1.5;
/** The fastest a crowded body gives way, m/s: enough to hold off a running man, never a jump. */
const GIVE_SPEED = 6;
/** Radians each way out is turned, so two walking head-on pass each other instead of pushing back and forth. */
const VEER = 0.6;

export interface Spot extends P2 {
  readonly y: number;
}

export interface Shovable {
  readonly position: Spot;
  /** Gives way: moves by (dx, dz) through the world, never over an edge. */
  nudge(dx: number, dz: number): void;
}

export interface Fixed {
  readonly position: Spot;
  /** Room this one is given, m. */
  readonly space: number;
}

/**
 * Eases apart movers standing closer than `BODY_SPACE` (both give way) and moves each away from the `fixed`
 * ones, which do not give way. Call once a frame.
 */
export function keepApart(movers: readonly Shovable[], fixed: readonly Fixed[], dt: number): void {
  const most = GIVE_SPEED * dt;
  for (let i = 0; i < movers.length; i++) {
    const a = movers[i];
    for (let j = i + 1; j < movers.length; j++) {
      const b = movers[j];
      const push = wayOut(a.position, b.position, BODY_SPACE, most * 2);
      if (!push) continue;
      a.nudge(push.x / 2, push.z / 2);
      b.nudge(-push.x / 2, -push.z / 2);
    }
    for (const other of fixed) {
      const push = wayOut(a.position, other.position, other.space, most);
      if (push) a.nudge(push.x, push.z);
    }
  }
}

/** How `a` should move to be `space` from `b` (veering right), at most `most` far; null when already clear. */
function wayOut(a: Spot, b: Spot, space: number, most: number): P2 | null {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= space || Math.abs(a.y - b.y) > SAME_FLOOR) return null;
  const angle = (distance > 1e-6 ? Math.atan2(dx, dz) : 0) - VEER;
  const step = Math.min(most, space - distance);
  return { x: Math.sin(angle) * step, z: Math.cos(angle) * step };
}
