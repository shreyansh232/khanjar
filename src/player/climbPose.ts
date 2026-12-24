// How a climber holds his body on a wall (pure geometry): hips sat back, chest leaning into the stone,
// and soles planted on the wall below that step up one after the other as the body rises.
import { Vector3 } from 'three';
import { facePoint, type LedgeFace, uOf } from '../world/ledges';
import { SHELF_TOP } from '../world/ledgeRows';
import { RIG, outAt, smoothBump, type Hand } from './ledgePose';
import { smooth } from './ledgePath';

export const STANCE = {
  /** Pelvis height above the (straight-legged) root, and how far it sits out behind the root's wall distance. */
  pelvisUp: 0.95,
  pelvisBack: 0.14,
  /** How far the hips sink when the soles stand flat on the chhajja. */
  crouch: 0.17,
  /** Torso pitch toward the wall, radians. */
  lean: 0.4,
  /** Planted soles: height above the root of the lower and the upper foot, and distance off the stone. */
  footLow: 0.38,
  footHigh: 0.66,
  footOut: 0.17,
  /** The soles reach back toward the wall no further than this from the hips (hanging off the deep chhajja they dangle). */
  legReach: 0.32,
  /** Hips further out than this (swung off the deep chhajja) leave the legs hanging; fully hanging over `freeSpan` more. */
  freeFrom: 0.5,
  freeSpan: 0.25,
  /** A planted sole steps to a new hold when it is this far (m) from where the body wants it. */
  restep: 0.22,
  /** This far behind it steps even while the other foot is on its way, m. */
  left: 0.6,
  stepTime: 0.26,
  stepLift: 0.12,
  /** A step up is drawn no higher above the root than this, m: the sole rides up with him to a hold above that. */
  footMax: 0.75,
} as const;

/** The shoulder joint relative to the pelvis→neck line (measured from the rig): fraction along it, drop below the neck, half-width. */
const SHOULDER = { along: 0.56, drop: 0.03, half: 0.18 } as const;
const NORMAL = new Vector3();
const vec = (p: { x: number; y: number; z: number }): Vector3 => new Vector3(p.x, p.y, p.z);

/** How far his trunk leans, radians, and how much lower than standing his hips are, m. */
export interface Bend { lean: number; sink: number }

/** World pelvis point and the point the torso leans toward, for a root (soles) at `feet`; bent as a climber hangs, or as `bend` says. */
export function torsoTargets(face: LedgeFace, feet: Vector3, u: number, bend?: Bend): { pelvis: Vector3; chest: Vector3 } {
  const out = outAt(face, feet);
  // Hanging free off the chhajja the body stretches long instead of folding toward a wall it is not touching.
  const lean = bend?.lean ?? STANCE.lean * (1 - 0.8 * freeHang(out + STANCE.pelvisBack));
  // Standing on the chhajja the knees bend; hanging on the stone the hips ride higher with the soles up the wall.
  const up = STANCE.pelvisUp - (bend?.sink ?? STANCE.crouch * smoothBump(feet.y, SHELF_TOP, 0.35, 0));
  const pelvis = vec(facePoint(face, u, feet.y + up, out + STANCE.pelvisBack));
  const chest = vec(facePoint(face, u, pelvis.y + Math.cos(lean), out + STANCE.pelvisBack - Math.sin(lean)));
  return { pelvis, chest };
}

/** The shoulder as posed by `torsoTargets` (for keeping reaches within arm's length). */
export function leanedShoulder(face: LedgeFace, feet: Vector3, u: number, hand: Hand, bend?: Bend): Vector3 {
  const { pelvis, chest } = torsoTargets(face, feet, u, bend);
  const side = hand === 'L' ? -1 : 1;
  const base = pelvis.clone().addScaledVector(chest.sub(pelvis), SHOULDER.along);
  return base.add(new Vector3(face.along.x * side * SHOULDER.half, -SHOULDER.drop, face.along.z * side * SHOULDER.half));
}

/** 0 with the hips close to the stone, 1 swung out beyond the chhajja's lip. */
function freeHang(hipsOut: number): number {
  return Math.min(1, Math.max(0, (hipsOut - STANCE.freeFrom) / STANCE.freeSpan));
}

/** Where a sole wants to be for a body at `feet`: on the stone, one foot higher than the other (or flat on the chhajja). */
export function footHold(face: LedgeFace, feet: Vector3, u: number, side: -1 | 1): Vector3 {
  const high = side === 1 ? 1 : 0;
  const hipsOut = outAt(face, feet) + STANCE.pelvisBack;
  // Swung out beyond the chhajja's lip the soles cannot reach the wall: the legs hang below the hips.
  const free = freeHang(hipsOut);
  const out = Math.max(STANCE.footOut, hipsOut - STANCE.legReach) * (1 - free) + (hipsOut - 0.05) * free;
  const lift = (STANCE.footLow + (STANCE.footHigh - STANCE.footLow) * high) * (1 - free) + 0.12 * free;
  const wall = vec(facePoint(face, u + side * 0.16, feet.y + lift, out));
  // Standing on the chhajja the sole lies flat on its slab instead.
  const flat = vec(facePoint(face, u + side * 0.13, feet.y + RIG.ankle, outAt(face, feet)));
  return wall.lerp(flat, smoothBump(feet.y, SHELF_TOP, 0.35, 0));
}

export type Soles = Record<'L' | 'R', Vector3>;
interface Foot { at: Vector3; from: Vector3; to: Vector3; t: number }

/** Two soles that stay where they are put and step to new holds when the body has moved on. */
export class FootPlant {
  private readonly feet: Record<-1 | 1, Foot>;

  /** On their holds under a body at `root`; or where they are now (`soles`), to step to their holds from there. */
  constructor(face: LedgeFace, root: Vector3, u: number, soles?: Soles) {
    const make = (side: -1 | 1): Foot => {
      const at = soles ? soles[side === -1 ? 'L' : 'R'].clone() : footHold(face, root, u, side);
      return { at, from: at.clone(), to: at.clone(), t: 1 };
    };
    this.feet = { [-1]: make(-1), 1: make(1) };
  }

  /**
   * Advances the steps; returns the soles' world points. A foot that steps aims for where the body is heading (`goal`);
   * those `placed` on something else stay there.
   */
  update(face: LedgeFace, root: Vector3, u: number, dt: number, goal: Vector3 = root, placed: Partial<Soles> = {}): Soles {
    if (placed.L) this.stand(-1, placed.L);
    if (placed.R) this.stand(1, placed.R);
    for (const side of [-1, 1] as const) this.advance(face, this.feet[side], dt);
    const loose = ([-1, 1] as const).filter((side) => !placed[side === -1 ? 'L' : 'R']);
    const behind = loose.map((side) => ({ side, gap: footHold(face, root, u, side).distanceTo(this.feet[side].at) }))
      .sort((x, y) => y.gap - x.gap);
    for (const { side, gap } of behind) {
      const [foot, other] = [this.feet[side], this.feet[side === 1 ? -1 : 1]];
      // One foot at a time, unless the body is leaving this one far behind: it would end up over his hips.
      const free = foot.t >= 1 && (other.t >= 1 || gap > STANCE.left);
      // It sets out from where it is seen to be, which may be short of where its last step was aimed.
      if (free && gap > STANCE.restep) this.begin(foot, this.drawn(side, root), footHold(face, goal, uOf(face, goal), side));
    }
    return { L: this.drawn(-1, root), R: this.drawn(1, root) };
  }

  /** Its sole is at `at`: its next step sets out from there. */
  stand(side: -1 | 1, at: Vector3): void {
    this.feet[side] = { at: at.clone(), from: at.clone(), to: at.clone(), t: 1 };
  }

  get soles(): Soles {
    return { L: this.feet[-1].at.clone(), R: this.feet[1].at.clone() };
  }

  /** Mounting the chhajja a step is aimed well above him: the leg must not swing up past his face to get there. */
  private drawn(side: -1 | 1, root: Vector3): Vector3 {
    const { at, from } = this.feet[side];
    const sole = at.clone();
    sole.y = Math.min(sole.y, Math.max(from.y, root.y + STANCE.footMax));
    return sole;
  }

  private begin(foot: Foot, from: Vector3, to: Vector3): void {
    foot.from = from;
    foot.to = to;
    foot.t = 0;
  }

  private advance(face: LedgeFace, foot: Foot, dt: number): void {
    if (foot.t >= 1) return;
    foot.t = Math.min(1, foot.t + dt / STANCE.stepTime);
    foot.at.lerpVectors(foot.from, foot.to, smooth(foot.t));
    foot.at.addScaledVector(NORMAL.set(face.normal.x, 0, face.normal.z), STANCE.stepLift * Math.sin(Math.PI * foot.t));
  }
}
