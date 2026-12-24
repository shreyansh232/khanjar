// Hand-over-hand ledge climbing. Each hand grips a ledge row; hanging still and reaching up are captured
// motion (reachUp.ts), the leading hand alternating. Moves chain without stopping while the direction stays
// held, shimmying round balconies on its own. The chhajja is climbed onto and the parapet
// at the top is mantled over onto the roof (or lowered over, the other way). A climber can also leap along
// a row across a gap, and wrap round a building's corner. Outputs the body position, the wrist/foot points
// for IK, and the base animation.
import { Vector3 } from 'three';
import type { AnimName, LimbTargets, Wall } from '../core/types';
import { CLIMBER, climbU, intervalAt, maxGap, spanFrom } from '../world/ledgeRows';
import { type LedgeFace, uOf } from '../world/ledges';
import { Carry } from './carry';
import { FootPlant, footHold, type Soles, torsoTargets } from './climbPose';
import { wallOf } from './foothold';
import { type Frame, type Move, frameOf, newMove, wristsHanging } from './ledgeMoves';
import { crossesShelf } from './ledgePath';
import { type Hand, type Pose, bodyPoint, outAt, poseAt } from './ledgePose';
import { LEDGE } from './ledgeTuning';
import { CHAIN_AT, setOffVelocity } from './reachUp';

export interface ClimbInput { up: boolean; down: boolean; side: number; fast: boolean }

export interface LedgeStep {
  position: Vector3;
  yaw: number;
  anim: AnimName;
  clipTime?: number;
  targets: LimbTargets | null;
  /** Climbed over the top onto the roof. */
  finished: boolean;
}

export type Entry = 'catch' | 'lower';
const UP = new Vector3(0, 1, 0);
/** Where wrists and ankles are. */
export interface Limbs { hands: Record<Hand, Vector3>; soles: Soles }

/** What a captured hang holds: braced, everything; under the deep eave, the hands, and the legs hang. */
const BRACED = { handL: 1, handR: 1, footL: 1, footR: 1 } as const;
const BY_THE_HANDS = { handL: 1, handR: 1 } as const;

export class LedgeClimb {
  private pose: Pose;
  private move: Move | null;
  private lead: Hand = 'R';
  private input: ClimbInput = { up: false, down: false, side: 0, fast: false };
  private bodyNow: Vector3;
  private handsNow: Record<Hand, Vector3>;
  private plant: FootPlant;
  private readonly wall: Wall;
  /** The last frame was captured: the wall has his soles, not `plant`. */
  private captured = false;
  /** Seconds since a captured reach came to its end. */
  private rested = Infinity;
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
    this.wall = wallOf(face);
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
  get limbs(): Limbs {
    const { L, R } = this.wall.soles;
    return { hands: this.handsNow, soles: this.captured ? { L: L.clone(), R: R.clone() } : this.plant.soles };
  }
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
      if (!next) return this.hanging(dt);
      this.setOut(next);
    }
    return this.advance(this.move!, dt);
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

  /** Still on the wall: both hands on their grips, feet against it, or hanging free below the deep eave. */
  private hanging(dt: number): LedgeStep {
    const feet = bodyPoint(this.face, this.pose);
    this.rested += dt;
    feet.y -= LEDGE.settle.sag * Math.sin(Math.PI * Math.min(1, this.rested / LEDGE.settle.time));
    const wrists = wristsHanging(this.face, this.pose);
    const { shelf } = this.face.rows[this.pose.bodyRow];
    const share = shelf ? BY_THE_HANDS : BRACED;
    return this.output({ feet, wrists, anim: shelf ? 'hangFree' : 'hang', pin: 'clip', share, finished: false });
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
        return this.climb(pose, poseAt(row + 1, target));
      }
    }
    if (down) {
      if (row === 0) return 'drop';
      const target = climbU(rows[row], rows[row - 1], u);
      if (target !== null) {
        if (Math.abs(target - u) > 0.02) return this.shimmy(pose, target);
        return this.climb(pose, poseAt(row - 1, target));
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

  private take(move: Move): void {
    this.move = move;
    if (move.kind === 'reach' || move.kind === 'reachUp') this.lead = move.lead;
  }

  /** A vertical move: the leading hand alternates. Up from hold to hold is captured; mounting and going down are not. */
  private climb(from: Pose, to: Pose): Move {
    const lead: Hand = this.lead === 'L' ? 'R' : 'L';
    const rise = bodyPoint(this.face, to).y;
    const cross = crossesShelf(this.face, this.bodyNow.y, rise);
    if (!cross && rise > this.bodyNow.y) {
      const move = this.make('reachUp', to, lead, this.input.fast ? LEDGE.quickReachUpTime : LEDGE.reachUpTime);
      move.fromHands = wristsHanging(this.face, from); // his hands are on their holds
      return move;
    }
    const move = this.make('reach', to, lead, (cross ? LEDGE.mountTime : LEDGE.reachTime) * this.pace());
    move.cross = cross;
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
      if (m.kind === 'reachUp') this.rested = 0;
      this.yawFrom = null;
    }
    const step = this.output(frame, m);
    const due = m.kind === 'reachUp' ? CHAIN_AT[m.lead] : m.kind === 'reach' ? LEDGE.chainAt : 1;
    if (m.t >= due && m.t < 1) this.chain(m, m.t - dt / m.duration < due);
    return step;
  }

  /** Starts the next move before this one settles. */
  private chain(m: Move, justDue: boolean): void {
    const next = this.chooseMove(m.to);
    if (!next || next === 'drop') return;
    // A captured reach sets out with his hands on their holds, so it waits for a move that leaves them there, and
    // takes over only before the last step has begun: asked for later, it follows when that foot is down.
    if (next.kind === 'reachUp' && (m.kind !== 'reachUp' || !justDue)) return;
    this.pose = m.to;
    this.setOut(next);
  }

  /** Takes `next` from where he is and at the speed he has. */
  private setOut(next: Move): void {
    this.take(next);
    const speed = next.kind === 'reachUp' ? this.velocity.sub(setOffVelocity(this.face, next)) : this.velocity;
    this.carry.start(frameOf(this.face, next).feet.multiplyScalar(-1).add(this.bodyNow), speed);
  }

  private output(frame: Frame, move?: Move): LedgeStep {
    if (this.dt > 0) this.velocity.copy(frame.feet).sub(this.bodyNow).divideScalar(this.dt);
    this.bodyNow = frame.feet.clone();
    this.handsNow = frame.wrists;
    const yaw = this.yawFrom !== null && move ? turn(this.yawFrom, this.yaw, move.kind === 'lower' ? move.t / LEDGE.lowerTurn : move.t) : this.yaw;
    const targets = this.targets(frame, yaw - this.yaw);
    return { position: frame.feet, yaw, anim: frame.anim, clipTime: frame.clipTime, targets, finished: frame.finished };
  }

  /** `turning`: how far he is still turned away from this wall, radians; his trunk turns with him. */
  private targets(frame: Frame, turning: number): LimbTargets | null {
    const { feet, wrists, pin, share, soles: placed } = frame;
    this.handOverSoles(pin === 'clip');
    if (pin === 'clip') return { handL: wrists.L, handR: wrists.R, share, wall: this.wall };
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

  /** Between a captured move and one posed by hand, the feet go on from where the other left them. */
  private handOverSoles(captured: boolean): void {
    if (captured === this.captured) return;
    this.captured = captured;
    const { L, R } = this.wall.soles;
    if (captured) {
      const planted = this.plant.soles;
      L.copy(planted.L);
      R.copy(planted.R);
    } else {
      this.plant.stand(-1, L);
      this.plant.stand(1, R);
    }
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
