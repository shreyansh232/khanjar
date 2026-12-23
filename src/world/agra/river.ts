// The Yamuna's course as arithmetic: how far a point is from the water, how high the bank stands there, and the boxes
// that carry a walker over the bank and into the shallows. The water stands a little above the city's floor (the world
// has no ground below 0), so the bank is a low levee and the river can be waded a few paces before it is too deep.
import type { BoxSpec } from '../fortLayout';
import type { Vec2 } from '../layout';
import { CITY, FAR_BANK, NEAR_BANK } from './sites';

export const WATER_LEVEL = 0.32;
/** How far out from the waterline the bed stays shallow enough to stand. */
export const WADE = 7;
/** Bank profile: metres inland from the waterline, and height. Out in the river the bed falls away. */
const PROFILE: readonly Vec2[] = [[-40, -3], [-WADE, -0.6], [-2.4, 0], [0, WATER_LEVEL], [3.2, 0.62], [5, 0.62], [9, 0]];

/** X of a bank at `z`, for the reach where the river runs north to south (z is monotonic along both banks). */
export function bankX(bank: readonly Vec2[], z: number): number {
  for (let i = 1; i < bank.length; i++) {
    const [ax, az] = bank[i - 1];
    const [bx, bz] = bank[i];
    if (z <= az && z >= bz) return ax + ((bx - ax) * (az - z)) / (az - bz);
  }
  return z > bank[0][1] ? bank[0][0] : bank[bank.length - 1][0];
}

function distanceToLine(line: readonly Vec2[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1];
    const [bx, bz] = line[i];
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** Metres inland from the nearest waterline; negative in the river. */
export function inland(x: number, z: number): number {
  const wet = x < bankX(NEAR_BANK, z) && x > bankX(FAR_BANK, z);
  const d = Math.min(distanceToLine(NEAR_BANK, x, z), distanceToLine(FAR_BANK, x, z));
  return wet ? -d : d;
}

/** Height of the ground (or river bed) for drawing. */
export function bankHeight(x: number, z: number): number {
  const d = inland(x, z);
  if (d >= PROFILE[PROFILE.length - 1][0]) return 0;
  for (let i = 1; i < PROFILE.length; i++) {
    const [a, ya] = PROFILE[i - 1];
    const [b, yb] = PROFILE[i];
    if (d <= b) return ya + ((yb - ya) * Math.max(0, d - a)) / (b - a);
  }
  return 0;
}

/** Heights the walker's floor takes on the bank. Each is a small step up from the one before. */
const LEVELS = [0.12, 0.3, 0.46, 0.6] as const;

/** Inland distances between which the bank stands at least `y` high. */
function reachAt(y: number): Vec2 {
  const cross = (i: number): number => {
    const [a, ya] = PROFILE[i - 1];
    const [b, yb] = PROFILE[i];
    return a + ((b - a) * (y - ya)) / (yb - ya);
  };
  const rising = y <= WATER_LEVEL ? cross(3) : cross(4);
  return [rising, cross(6)];
}

/** North to south slices short enough that a straight box follows the curve. */
function slices(): Vec2[] {
  const out: Vec2[] = [[-60, CITY[3] + 2]];
  for (let z = -60; z > CITY[1] - 4; z -= 5) out.push([z - 5, z]);
  return out;
}

/** The bank as boxes to stand on. */
export function bankBoxes(): BoxSpec[] {
  return slices().flatMap(([z0, z1]) => {
    const edge = bankX(NEAR_BANK, (z0 + z1) / 2);
    return LEVELS.map((y): BoxSpec => {
      const [near, far] = reachAt(y);
      return [edge + near, 0, z0, edge + far, y, z1];
    });
  });
}

/** Where the river gets too deep to stand: walls inside the water, never on dry ground. */
export function deepWater(): BoxSpec[] {
  return slices().map(([z0, z1]): BoxSpec => {
    const edge = bankX(NEAR_BANK, (z0 + z1) / 2) - WADE;
    return [edge - 4, 0, z0, edge, 30, z1];
  });
}
