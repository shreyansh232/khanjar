// Hand-over-hand ledge climbing. Each hand grips a ledge row; moving up, one hand reaches for the
// next row while the body pulls up, then the other follows. Moves chain without stopping while the
// direction stays held, shimmying round balconies on its own. The chhajja is climbed onto and the parapet
// at the top is mantled over onto the roof (or lowered over, the other way). A climber can also leap along
// a row across a gap, and wrap round a building's corner. Outputs the body position, the wrist/foot points
// for IK, and the base animation.
import { Vector3 } from 'three';
import type { AnimName, LimbTargets } from '../core/types';
import { CLIMBER, climbU, intervalAt, maxGap, spanFrom } from '../world/ledgeRows';
import { type LedgeFace, uOf } from '../world/ledges';
import { Carry } from './carry';
import { FootPlant, footHold, type Soles, torsoTargets } from './climbPose';
import { type Frame, type Move, frameOf, newMove, wristsHanging } from './ledgeMoves';
import { crossesShelf } from './ledgePath';
import { type Hand, type Pose, bodyPoint, outAt, poseAt } from './ledgePose';

export const LEDGE = {
  /** A standing body reaches this high with its hands. */
  standingReach: 2.15,
  handSpacing: CLIMBER.handSpacing,
  /** One shimmy step along the ledge, m, and the speed of it, m/s. */
  shimmyStep: 0.5,
  shimmySpeed: 1.2,
  reachTime: 0.55,
  /** Free-running (run + jump held) climbs this much faster. */
  fastFactor: 0.62,
  mountTime: 0.95,
  mantleTime: 0.95,
  /** Lowering himself over a roof's edge; he has turned to face the wall this far into it. */
  lowerTime: 1.2,
  lowerTurn: 0.36,
  catchTime: 0.5,
  /** The next move starts once the current one is this far along (continuous climbing). */
  chainAt: 0.55,
  /** A leap along a row covers up to this far, m, taking leapTime. */
  leapRange: 4,
  /** How far he swings out from the wall in a leap, clear of a balcony, m. */
  leapSwing: 0.9,
  leapTime: 0.6,
  wrapTime: 0.75,
} as const;

export interface ClimbInput { up: boolean; down: boolean; side: number; fast: boolean }

export interface LedgeStep {
  position: Vector3;
  yaw: number;
  anim: AnimName;
  targets: LimbTargets | null;
  /** Climbed over the top onto the roof. */
  finished: boolean;
}

export type Entry = 'catch' | 'lower';
const UP = new Vector3(0, 1, 0);
/** Where wrists and ankles are. */
export interface Limbs { hands: Record<Hand, Vector3>; soles: Soles }

export class LedgeClimb {
  private pose: Pose;
  private move: Move | null;
  private lead: Hand = 'R';
  private input: ClimbInput = { up: false, down: false, side: 0, fast: false };
  private bodyNow: Vector3;
  private handsNow: Record<Hand, Vector3>;
  private plant: FootPlant;
  private dt = 0;
  /** How he moved in the last frame, m/s, and what of it the move under way still has in it. */
  private readonly velocity = new Vector3();
  private readonly carry = new Carry();
  /** Yaw the body starts from while turning onto this face (a corner wrap), radians. */
  private yawFrom: number | null = null;

  /**
   * `limbs` are the wrists and ankles when the ledge is caught (read from the rig), so they set out from where they are.
   * `entry` 'lower' starts on the roof edge, facing `yaw`, and goes over the parapet into a hang.
   */
  constructor(readonly face: LedgeFace, row: number, u: number, from: Vector3, limbs?: Limbs, entry: Entry = 'catch', yaw?: number) {
    this.pose = poseAt(row, u);
    this.bodyNow = from.clone();
    this.handsNow = limbs?.hands ?? this.overheadHands(from);
    // Going over an edge his feet leave the roof for the holds below; otherwise they step there from where they are.
    this.plant = new FootPlant(face, bodyPoint(face, this.pose), u, entry === 'lower' ? undefined : limbs?.soles);
    this.yawFrom = yaw ?? null;
    if (entry === 'lower') {
      this.move = newMove('lower', this.pose, 'R', LEDGE.lowerTime, this.bodyNow, this.handsNow);
    } else {
      const to = bodyPoint(face, this.pose);
      this.move = newMove('catch', this.pose, 'R', LEDGE.catchTime + 0.1 * Math.max(0, to.y - from.y), this.bodyNow, this.handsNow);
      this.move.cross = crossesShelf(face, from.y, to.y);
    }
  }

  /** The wall's wrap: this climb begins on `face` coming from another, turning from `yaw`. */
  static wrapped(face: LedgeFace, row: number, u: number, from: LedgeClimb): LedgeClimb {
    const climb = new LedgeClimb(face, row, u, from.position, from.limbs, 'catch', from.yaw);
    climb.move = newMove('wrap', climb.pose, 'L', LEDGE.wrapTime, from.position, from.wrists);
    // Straight from wall to wall would take him through the corner: he swings out as far as he hangs off either wall.
    const to = bodyPoint(face, climb.pose);
    for (const [wall, near, far] of [[face, to, from.position], [from.face, from.position, to]] as const) {
      climb.move.swing.add(new Vector3(wall.normal.x, 0, wall.normal.z).multiplyScalar((outAt(wall, near) - outAt(wall, far)) / 2));
    }
    return climb;
  }

  get yaw(): number {
    return Math.atan2(-this.face.normal.x, -this.face.normal.z);
  }

  get position(): Vector3 { return this.bodyNow; }
  get wrists(): Record<Hand, Vector3> { return this.handsNow; }
  get limbs(): Limbs { return { hands: this.handsNow, soles: this.plant.soles }; }
  get bodyU(): number { return this.pose.bodyU; }
  get bodyRow(): number { return this.pose.bodyRow; }
  get idle(): boolean { return this.move === null; }

  /** `up` / `down` / `side` (−1 left … +1 right, as seen facing the wall) come from the player's input. */
  update(dt: number, input: ClimbInput): LedgeStep | 'drop' {
    this.input = input;
    this.dt = dt;
    if (!this.move) {
      const next = this.chooseMove(this.pose);
      if (next === 'drop') return 'drop';
      if (!next) return this.hanging();
      this.move = next;
    }
    return this.advance(this.move, dt);
  }

  /**
   * Jumps along the row to the next run across a gap (a balcony); false when there is no hold in range. Works from
   * a hang or from the middle of a sideways shimmy step (the jump key often lands a frame after the direction key).
   */
  leap(direction: -1 | 1): boolean {
    const shimmying = this.move?.kind === 'reach' && this.move.to.bodyRow === this.pose.bodyRow;
    if (this.move && !shimmying) return false;
    const row = this.face.rows[this.pose.bodyRow];
    const target = spanFrom(row, uOf(this.face, this.bodyNow), direction, LEDGE.leapRange);
    if (target === null) return false;
    const move = newMove('leap', poseAt(this.pose.bodyRow, target), direction > 0 ? 'R' : 'L', LEDGE.leapTime, this.bodyNow, this.handsNow);
    move.swing.set(this.face.normal.x, 0, this.face.normal.z).multiplyScalar(LEDGE.leapSwing);
    this.move = move;
    return true;
  }

  /** Still on the wall: both hands on their grips, feet against it. */
  private hanging(): LedgeStep {
    const feet = bodyPoint(this.face, this.pose);
    return this.output({ feet, wrists: wristsHanging(this.face, this.pose), anim: 'hang', pin: 'all', finished: false });
  }

  private chooseMove(pose: Pose): Move | 'drop' | null {
    const { rows } = this.face;
    const row = pose.bodyRow;
    const u = pose.bodyU;
    const { up, down, side } = this.input;
    if (up) {
      if (row === rows.length - 1) return this.make('mantle', pose, this.lead, LEDGE.mantleTime * this.pace());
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

  private make(kind: Move['kind'], to: Pose, lead: Hand, duration: number): Move {
    return newMove(kind, to, lead, duration, this.bodyNow, this.handsNow);
  }

  /** A vertical move: the leading hand alternates. */
  private climb(to: Pose): Move {
    this.lead = this.lead === 'L' ? 'R' : 'L';
    const move = this.make('reach', to, this.lead, LEDGE.reachTime * this.pace());
    move.cross = crossesShelf(this.face, move.fromPos.y, bodyPoint(this.face, to).y);
    if (move.cross) move.duration = LEDGE.mountTime * this.pace();
    return move;
  }

  /** A step sideways (taking whatever distance remains to the end of the span, up to one step). */
  private shimmy(from: Pose, targetU: number): Move {
    const distance = Math.min(LEDGE.shimmyStep, Math.abs(targetU - from.bodyU));
    const u = from.bodyU + Math.sign(targetU - from.bodyU) * distance;
    const lead: Hand = u > from.bodyU ? 'R' : 'L';
    return this.make('reach', poseAt(from.bodyRow, u), lead, Math.max(0.2, (distance / LEDGE.shimmySpeed) * this.pace()));
  }

  /** Free-running is quicker than a careful climb. */
  private pace(): number {
    return this.input.fast ? LEDGE.fastFactor : 1;
  }

  private advance(m: Move, dt: number): LedgeStep {
    m.t = Math.min(1, m.t + dt / m.duration);
    this.carry.update(dt);
    m.carry.copy(this.carry.offset);
    const frame = frameOf(this.face, m);
    if (m.t >= 1) {
      this.pose = m.to;
      this.move = null;
      if (m.kind === 'leap') this.plant = new FootPlant(this.face, bodyPoint(this.face, m.to), m.to.bodyU);
      this.yawFrom = null;
    }
    const step = this.output(frame, m);
    if (m.kind === 'reach' && m.t >= LEDGE.chainAt && m.t < 1) this.chain(m);
    return step;
  }

  /** Starts the next move before this one settles, from where the limbs are now and at the speed he has. */
  private chain(m: Move): void {
    const next = this.chooseMove(m.to);
    if (!next || next === 'drop') return;
    this.pose = m.to;
    this.move = next;
    this.carry.start(frameOf(this.face, next).feet.multiplyScalar(-1).add(this.bodyNow), this.velocity);
  }

  private output(frame: Frame, move?: Move): LedgeStep {
    if (this.dt > 0) this.velocity.copy(frame.feet).sub(this.bodyNow).divideScalar(this.dt);
    this.bodyNow = frame.feet.clone();
    this.handsNow = frame.wrists;
    const yaw = this.yawFrom !== null && move ? turn(this.yawFrom, this.yaw, move.kind === 'lower' ? move.t / LEDGE.lowerTurn : move.t) : this.yaw;
    return { position: frame.feet, yaw, anim: frame.anim, targets: this.targets(frame, yaw - this.yaw), finished: frame.finished };
  }

  /** `turning`: how far he is still turned away from this wall, radians; his trunk turns with him. */
  private targets(frame: Frame, turning: number): LimbTargets | null {
    const { feet, wrists, pin, share, soles: placed } = frame;
    if (pin === 'none') return placed ? { footL: placed.L, footR: placed.R, share } : null;
    const u = uOf(this.face, feet);
    const hands = { handL: wrists.L, handR: wrists.R };
    if (pin === 'hands') return hands;
    const torso = torsoTargets(this.face, feet, u, frame.bend);
    for (const point of [torso.pelvis, torso.chest]) point.sub(feet).applyAxisAngle(UP, turning).add(feet);
    if (pin === 'legs-follow') {
      return { ...hands, ...torso, footL: footHold(this.face, feet, u, -1), footR: footHold(this.face, feet, u, 1) };
    }
    const goal = this.move ? bodyPoint(this.face, this.move.to) : feet;
    const soles = this.plant.update(this.face, feet, u, this.dt, goal, placed);
    return { ...hands, ...torso, footL: soles.L, footR: soles.R, share };
  }

  private overheadHands(feet: Vector3): Record<Hand, Vector3> {
    const side = new Vector3(this.face.along.x, 0, this.face.along.z).multiplyScalar(CLIMBER.handSpacing / 2);
    const above = feet.clone().setY(feet.y + 1.7);
    return { L: above.clone().sub(side), R: above.add(side) };
  }
}

/** Shortest-way blend between two yaws. */
function turn(from: number, to: number, k: number): number {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const t = Math.min(1, Math.max(0, k));
  return from + d * t * t * (3 - 2 * t);
}
