// Finding a top he can get onto with his hands: a stall, a stack of goods, the next roof up. Pure sensing on the box world.
import type { Box3 } from 'three';
import type { Collider } from '../core/collision';
import { type PlayerBody, RADIUS } from './body';
import { MOVE, type Vec2 } from './locomotion';
import type { Vec3 } from './parkour';

export const TOP = {
  /** Tops this far above his feet: from what he cannot simply step onto, to what his hands reach at a run, m. */
  least: 0.45,
  most: 1.9,
  /** What he jumps for: goods and stalls, which have no holds to climb by, and with Space any other edge, m. */
  mostJumping: 2.6,
  /** In the air he takes hold of an edge up to this far above his feet, unless he falls faster than this, m and m/s. */
  mostInAir: 1.6,
  fall: 9,
  /** How far ahead of his body he reaches: running up to it, and in the air, m. */
  ahead: 0.5,
  aheadInAir: 0.35,
  /** Tops as high as he can jump are measured with this much to spare, m. */
  spare: 0.01,
  /** His line must meet the side at least this squarely (cosine): what he runs along, he runs past. */
  squarely: 0.6,
  /** How far beyond the edge he comes to stand, or on a narrow ledge, m, and the room he needs there. */
  stand: 0.55,
  standNarrow: 0.3,
  standRadius: 0.22,
  headroom: 1.6,
  /** Narrower than this both ways it is a post (a lamp, the pole of an awning), and nobody gets up on it, m. */
  post: 0.45,
  /** An awning reaches at most this far out over what holds it up, m. */
  overhang: 0.8,
  /** Half the distance between his hands on the edge, m. */
  hands: 0.2,
  /** A roof has a parapet this high for the hands, this far in from the wall; goods have only their edge, m. */
  parapet: { rise: 0.2, inside: 0.1 },
} as const;

export interface TopEdge {
  /** Middle of the hands' grip on the edge. */
  grip: Vec3;
  /** The way the side he climbs faces (unit). */
  normal: Vec2;
  /** Half the distance between the hands. */
  hands: number;
  /** Where he comes to stand. */
  landing: Vec3;
}

/** Nothing a man would put his hands on. */
const UNTOUCHED = /beast|brazier/;
/** Sides this close behind one another are one side: a flight of steps seen from its flank, m. */
const FLUSH = 0.05;

interface Meeting { distance: number; normal: Vec2 }
interface Met { c: Collider; m: Meeting }

/** Where the line from `p` along `dir` enters the plan of `box`; null when it passes by. */
function meet(box: Box3, p: Vec2, dir: Vec2): Meeting | null {
  let [enter, leave] = [-Infinity, Infinity];
  let normal: Vec2 = { x: 0, z: 0 };
  for (const axis of ['x', 'z'] as const) {
    const [lo, hi, at, d] = [box.min[axis], box.max[axis], p[axis], dir[axis]];
    if (Math.abs(d) < 1e-6) {
      if (at <= lo || at >= hi) return null;
      continue;
    }
    const [t0, t1] = d > 0 ? [(lo - at) / d, (hi - at) / d] : [(hi - at) / d, (lo - at) / d];
    if (t0 > enter) {
      enter = t0;
      normal = axis === 'x' ? { x: -Math.sign(d), z: 0 } : { x: 0, z: -Math.sign(d) };
    }
    leave = Math.min(leave, t1);
  }
  return enter < leave && leave > 0 ? { distance: enter, normal } : null;
}

/** Slower than this he is held by what he runs into, not sliding along it, m/s. */
const HELD = 0.6;

/** The edge that running or flying along `dir` brings him to and that his hands should take; `jumping`: Space is down. */
export function edgeToTake(colliders: readonly Collider[], body: PlayerBody, dir: Vec2, jumping = false): TopEdge | null {
  const { position, velocity } = body;
  const inAir = body.mode === 'air';
  if (velocity.y < -TOP.fall) return null;
  const speed = velocity.x * dir.x + velocity.z * dir.z;
  // A thing only his shoulder meets counts once it holds him, not while he brushes past it.
  const heldBy = body.groundSpeed < HELD ? body.lastWall : null;
  const edge = topAhead(colliders, position, dir, {
    reach: RADIUS + (inAir ? TOP.aheadInAir : TOP.ahead),
    least: inAir ? 0 : TOP.least,
    most: inAir ? TOP.mostInAir : jumping ? TOP.mostJumping : TOP.most,
    heldBy,
  });
  return edge && inAir && clears(edge, position, velocity.y, speed) ? null : edge;
}

/** Flying on as he does, his feet come down on the top by themselves. */
function clears({ grip, landing }: TopEdge, pos: Vec3, rising: number, speed: number): boolean {
  if (speed <= HELD) return false;
  const seconds = Math.max(0, Math.hypot(grip.x - pos.x, grip.z - pos.z) - RADIUS) / speed;
  return pos.y + rising * seconds - (MOVE.gravity / 2) * seconds * seconds > landing.y;
}

export interface Look {
  /** How far ahead of his middle he looks, and from how low to how high above his feet a roof may be, m. */
  reach: number;
  least: number;
  most: number;
  heldBy: Collider | null;
}

/** The edge ahead that he can take with his hands to get on top, if any. */
export function topAhead(colliders: readonly Collider[], pos: Vec3, dir: Vec2, look: Look): TopEdge | null {
  let nearest: Met | null = null;
  const overhead: Met[] = [];
  for (const c of colliders) {
    const m = meet(c.box, pos, dir) ?? (c === look.heldBy ? shoulderMeets(c.box, pos, dir) : null);
    if (!m || m.distance > look.reach + TOP.overhang || c.box.max.y <= pos.y + look.least) continue;
    if (c.box.min.y > pos.y + TOP.headroom) {
      if (!c.climbable && c.box.max.y - pos.y <= TOP.mostJumping) overhead.push({ c, m });
      continue;
    }
    const nearer = nearest ? nearest.m.distance - m.distance : Infinity;
    if (nearer > FLUSH || (nearer > -FLUSH && c.box.max.y > nearest!.c.box.max.y)) nearest = { c, m };
  }
  if (!nearest) return null;
  const { c, m } = overhanging(overhead, nearest) ?? nearest;
  if (m.distance > look.reach) return null;
  const most = c.climbable || look.most < TOP.most ? look.most : TOP.mostJumping;
  if (c.box.max.y - pos.y > most + TOP.spare || UNTOUCHED.test(c.tag ?? '') || isPost(c.box)) return null;
  if (-(dir.x * m.normal.x + dir.z * m.normal.z) < TOP.squarely) return null;
  // A roof's parapet takes up what a narrow ledge would have to stand on.
  const stands = c.climbable ? [TOP.stand] : [TOP.stand, TOP.standNarrow];
  return stands.map((stand) => edgeOf(c, pos, dir, m, stand)).find(({ landing }) => roomAt(colliders, c, landing)) ?? null;
}

function isPost({ min, max }: Box3): boolean {
  return Math.max(max.x - min.x, max.z - min.z) < TOP.post;
}

/** The awning over his head that he comes to before the thing itself: its edge is the one to take. */
function overhanging(overhead: readonly Met[], { c, m }: Met): Met | undefined {
  return overhead.find((o) => m.distance - o.m.distance > FLUSH && m.distance - o.m.distance < TOP.overhang && o.c.box.intersectsBox(c.box));
}

/** The same for a line through either shoulder. */
function shoulderMeets(box: Box3, pos: Vec3, dir: Vec2): Meeting | null {
  const [sx, sz] = [-dir.z * RADIUS, dir.x * RADIUS];
  return meet(box, { x: pos.x + sx, z: pos.z + sz }, dir) ?? meet(box, { x: pos.x - sx, z: pos.z - sz }, dir);
}

function edgeOf({ box, climbable }: Collider, pos: Vec3, dir: Vec2, { distance, normal }: Meeting, stand: number): TopEdge {
  const alongX = normal.x === 0;
  const [lo, hi, met] = alongX ? [box.min.x, box.max.x, pos.x + dir.x * distance] : [box.min.z, box.max.z, pos.z + dir.z * distance];
  const deep = alongX ? box.max.z - box.min.z : box.max.x - box.min.x;
  const hands = Math.min(TOP.hands, (hi - lo) / 2 - 0.05);
  const within = (v: number, room: number): number => Math.min(hi - room, Math.max(lo + room, v));
  const inside = climbable ? TOP.parapet.inside : 0.05;
  const side = alongX ? (normal.z > 0 ? box.max.z : box.min.z) : normal.x > 0 ? box.max.x : box.min.x;
  const point = (u: number, depth: number, y: number): Vec3 =>
    alongX ? { x: u, y, z: side - normal.z * depth } : { x: side - normal.x * depth, y, z: u };
  const beyond = Math.min(stand, deep / 2);
  const drift = (alongX ? dir.x : dir.z) * beyond;
  return {
    grip: point(within(met, hands + 0.05), inside, box.max.y + (climbable ? TOP.parapet.rise : 0)),
    normal,
    hands,
    landing: point(within(met + drift, Math.min(TOP.standRadius, (hi - lo) / 2)), beyond, box.max.y),
  };
}

/** Nothing stands on the top where he means to, and nothing hangs too low over it. */
function roomAt(colliders: readonly Collider[], top: Collider, at: Vec3): boolean {
  const r = TOP.standRadius;
  return !colliders.some(({ box }) => box !== top.box
    && box.max.y > at.y + 0.3 && box.min.y < at.y + TOP.headroom
    && at.x > box.min.x - r && at.x < box.max.x + r && at.z > box.min.z - r && at.z < box.max.z + r);
}
