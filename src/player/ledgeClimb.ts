// Hand-over-hand ledge climbing. Each hand grips a ledge row; moving up, one hand reaches for the
// next row while the body pulls up, then the other follows. Moves chain without stopping while the
// direction stays held, shimmying round balconies on its own. The chhajja is climbed onto and the parapet
// at the top is mantled over onto the roof. Outputs the body position, the wrist/foot points for IK, and
// the base animation.
import { Vector3 } from 'three';
import { events } from '../core/events';
import type { AnimName, LimbTargets } from '../core/types';
import { CLIMBER, climbU, intervalAt, maxGap } from '../world/ledgeRows';
import { type LedgeFace, facePoint, uOf } from '../world/ledges';
import { bodyPath, crossesShelf, mantlePath, PARAPET_GRIP, ramp } from './ledgePath';
import {
  type Hand, type Pose, bodyPoint, footTarget, poseAt, shoulderPoint, withinReach, wristTarget,
} from './ledgePose';

export const LEDGE = {
  /** A standing body reaches this high with its hands. */
  standingReach: 2.15,
  handSpacing: CLIMBER.handSpacing,
  /** One shimmy step along the ledge, m, and the speed of it, m/s. */
  shimmyStep: 0.5,
  shimmySpeed: 1.2,
  reachTime: 0.55,
  /** Free-running (run + jump held) climbs this much faster. */
  fastFactor: 0.72,
  mountTime: 0.95,
  mantleTime: 0.95,
  catchTime: 0.5,
  /** The next move starts once the current one is this far along (continuous climbing). */
  chainAt: 0.62,
} as const;

const HANDS: readonly Hand[] = ['L', 'R'];

interface Move {
  kind: 'catch' | 'reach' | 'mantle';
  to: Pose;
  lead: Hand;
  t: number;
  duration: number;
  fromPos: Vector3;
  fromHands: Record<Hand, Vector3>;
  /** The body passes the chhajja's level, so it goes round the lip. */
  cross: boolean;
  /** Hands that have closed on their new grip during this move (for grip sounds). */
  gripped: Set<Hand>;
}

export interface ClimbInput { up: boolean; down: boolean; side: number; fast: boolean }

export interface LedgeStep {
  position: Vector3;
  yaw: number;
  anim: AnimName;
  targets: LimbTargets | null;
  /** Climbed over the top onto the roof. */
  finished: boolean;
}

export class LedgeClimb {
  private pose: Pose;
  private move: Move | null;
  private lead: Hand = 'R';
  private input: ClimbInput = { up: false, down: false, side: 0, fast: false };
  private bodyNow: Vector3;
  private handsNow: Record<Hand, Vector3>;

  /** `hands` are the wrists when the ledge is caught (read from the rig), so the reach starts where they are. */
  constructor(readonly face: LedgeFace, row: number, u: number, from: Vector3, hands?: Record<Hand, Vector3>) {
    this.pose = poseAt(row, u);
    this.bodyNow = from.clone();
    this.handsNow = hands ?? this.overheadHands(from);
    const to = bodyPoint(face, this.pose);
    this.move = this.newMove('catch', this.pose, 'R', LEDGE.catchTime + 0.1 * Math.max(0, to.y - from.y));
    this.move.cross = crossesShelf(face, from.y, to.y);
  }

  get yaw(): number {
    return Math.atan2(-this.face.normal.x, -this.face.normal.z);
  }

  /** `up` / `down` / `side` (−1 left … +1 right, as seen facing the wall) come from the player's input. */
  update(dt: number, input: ClimbInput): LedgeStep | 'drop' {
    this.input = input;
    if (!this.move) {
      const next = this.chooseMove(this.pose);
      if (next === 'drop') return 'drop';
      if (!next) return this.hanging();
      this.move = next;
    }
    return this.advance(this.move, dt);
  }

  /** Still on the wall: both hands on their grips, feet against it. */
  private hanging(): LedgeStep {
    const feet = bodyPoint(this.face, this.pose);
    const wrists = this.wristsAt(this.pose);
    return this.output(feet, wrists, 'hang', false);
  }

  private chooseMove(pose: Pose): Move | 'drop' | null {
    const { rows } = this.face;
    const row = pose.bodyRow;
    const u = pose.bodyU;
    const { up, down, side } = this.input;
    if (up) {
      if (row === rows.length - 1) return this.newMove('mantle', pose, this.lead, LEDGE.mantleTime * this.pace());
      const target = rows[row + 1].y - rows[row].y <= maxGap(rows[row], rows[row + 1]) + 1e-6
        ? climbU(rows[row], rows[row + 1], u) : null;
      if (target !== null) {
        if (Math.abs(target - u) > 0.02) return this.shimmy(pose, target);
        return this.climb(poseAt(row + 1, target));
      }
    }
    if (down) {
      if (row === 0) return 'drop';
      const target = climbU(rows[row], rows[row - 1], u);
      if (target !== null) {
        if (Math.abs(target - u) > 0.02) return this.shimmy(pose, target);
        return this.climb(poseAt(row - 1, target));
      }
    }
    const span = side !== 0 ? intervalAt(rows[row], u) : null;
    if (!span) return null;
    const target = Math.min(span[1], Math.max(span[0], u + Math.sign(side) * LEDGE.shimmyStep));
    return Math.abs(target - u) > 0.02 ? this.shimmy(pose, target) : null;
  }

  /** A vertical move: the leading hand alternates. */
  private climb(to: Pose): Move {
    this.lead = this.lead === 'L' ? 'R' : 'L';
    const move = this.newMove('reach', to, this.lead, LEDGE.reachTime * this.pace());
    move.cross = crossesShelf(this.face, move.fromPos.y, bodyPoint(this.face, to).y);
    if (move.cross) move.duration = LEDGE.mountTime * this.pace();
    return move;
  }

  /** A step sideways (taking whatever distance remains to the end of the span, up to one step). */
  private shimmy(from: Pose, targetU: number): Move {
    const distance = Math.min(LEDGE.shimmyStep, Math.abs(targetU - from.bodyU));
    const u = from.bodyU + Math.sign(targetU - from.bodyU) * distance;
    const lead: Hand = u > from.bodyU ? 'R' : 'L';
    return this.newMove('reach', poseAt(from.bodyRow, u), lead, Math.max(0.2, (distance / LEDGE.shimmySpeed) * this.pace()));
  }

  /** Free-running is quicker than a careful climb. */
  private pace(): number {
    return this.input.fast ? LEDGE.fastFactor : 1;
  }

  private newMove(kind: Move['kind'], to: Pose, lead: Hand, duration: number): Move {
    if (kind === 'mantle') events.emit('mantle', { at: this.bodyNow.clone() });
    return {
      kind, to, lead, duration, t: 0, cross: false, gripped: new Set(),
      fromPos: this.bodyNow.clone(), fromHands: { L: this.handsNow.L.clone(), R: this.handsNow.R.clone() },
    };
  }

  private advance(m: Move, dt: number): LedgeStep {
    m.t = Math.min(1, m.t + dt / m.duration);
    const step = m.kind === 'mantle' ? this.mantleFrame(m) : this.reachFrame(m);
    if (m.t >= 1) {
      this.pose = m.to;
      this.move = null;
    } else if (m.kind === 'reach' && m.t >= LEDGE.chainAt) {
      this.chain(m);
    }
    return step;
  }

  /** Starts the next move before this one settles, from where the limbs are now. */
  private chain(m: Move): void {
    const next = this.chooseMove(m.to);
    if (!next || next === 'drop') return;
    this.pose = m.to;
    this.move = next;
  }

  private reachFrame(m: Move): LedgeStep {
    const toFeet = bodyPoint(this.face, m.to);
    const feet = bodyPath(this.face, m.fromPos, toFeet, m.t, m.cross);
    // A catch is a jump: up and over, then the arms take the weight with a small dip.
    if (m.kind === 'catch') feet.y += 0.18 * Math.sin(Math.PI * m.t) - 0.05 * Math.sin(Math.PI * ramp(m.t, 0.75, 1));
    const wrists = this.handPath(m, feet);
    const anim: AnimName = m.kind === 'catch' && m.t < 0.5 ? 'jump' : 'hang';
    return this.output(feet, wrists, anim, false);
  }

  /** Each wrist travels from where it was to its new grip, lifting off the ledge mid-reach, never beyond arm's length. */
  private handPath(m: Move, feet: Vector3): Record<Hand, Vector3> {
    const result = {} as Record<Hand, Vector3>;
    const normal = NORMAL.set(this.face.normal.x, 0, this.face.normal.z);
    for (const hand of HANDS) {
      const k = m.kind === 'catch' ? ramp(m.t, hand === 'L' ? 0.4 : 0.5, hand === 'L' ? 0.95 : 1)
        : hand === m.lead ? ramp(m.t, 0, 0.55) : ramp(m.t, 0.45, 1);
      const lift = m.kind === 'catch' ? 0 : Math.sin(Math.PI * k) * 0.1;
      const wrist = m.fromHands[hand].clone().lerp(wristTarget(this.face, m.to.grips[hand]), k).addScaledVector(normal, lift);
      result[hand] = withinReach(wrist, shoulderPoint(this.face, feet, hand));
      if (k >= 1 && !m.gripped.has(hand)) {
        m.gripped.add(hand);
        events.emit('grip', { at: result[hand].clone(), hand });
      }
    }
    return result;
  }

  private mantleFrame(m: Move): LedgeStep {
    const u = m.to.bodyU;
    const feet = mantlePath(this.face, u, m.t);
    const half = CLIMBER.handSpacing / 2;
    const top = this.face.top + PARAPET_GRIP.rise;
    const wrists = {
      L: new Vector3(...xyz(facePoint(this.face, u - half, top, PARAPET_GRIP.out))),
      R: new Vector3(...xyz(facePoint(this.face, u + half, top, PARAPET_GRIP.out))),
    };
    for (const hand of HANDS) wrists[hand] = withinReach(wrists[hand], shoulderPoint(this.face, feet, hand));
    const anim: AnimName = m.t < MANTLE_FREE.feet ? 'hang' : 'idle';
    const step = this.output(feet, wrists, anim, m.t >= 1);
    return { ...step, targets: mantleLimbs(step.targets, m.t) };
  }

  private output(feet: Vector3, wrists: Record<Hand, Vector3>, anim: AnimName, finished: boolean): LedgeStep {
    this.bodyNow = feet.clone();
    this.handsNow = wrists;
    return { position: feet, yaw: this.yaw, anim, targets: this.targets(feet, wrists), finished };
  }

  private targets(feet: Vector3, wrists: Record<Hand, Vector3>): LimbTargets {
    const u = uOf(this.face, feet);
    return {
      handL: wrists.L, handR: wrists.R,
      footL: footTarget(this.face, feet, u, -1), footR: footTarget(this.face, feet, u, 1),
    };
  }

  private wristsAt(pose: Pose): Record<Hand, Vector3> {
    return { L: wristTarget(this.face, pose.grips.L), R: wristTarget(this.face, pose.grips.R) };
  }

  private overheadHands(feet: Vector3): Record<Hand, Vector3> {
    const side = new Vector3(this.face.along.x, 0, this.face.along.z).multiplyScalar(CLIMBER.handSpacing / 2);
    const above = feet.clone().setY(feet.y + 1.7);
    return { L: above.clone().sub(side), R: above.add(side) };
  }
}

/** Once the body is over the parapet the soles, then the hands, stop being pinned and the stance settles on its own. */
const MANTLE_FREE = { feet: 0.5, hands: 0.75 } as const;

export function mantleLimbs(targets: LimbTargets | null, t: number): LimbTargets | null {
  if (!targets || t >= MANTLE_FREE.hands) return null;
  return t >= MANTLE_FREE.feet ? { handL: targets.handL, handR: targets.handR } : targets;
}

/** Scratch: the wall's outward normal while shaping hand paths. */
const NORMAL = new Vector3();

function xyz(p: { x: number; y: number; z: number }): [number, number, number] {
  return [p.x, p.y, p.z];
}
