// Hand-over-hand ledge climbing. Each hand grips a ledge row; moving up, one hand reaches for the
// next ledge while the body pulls up, then the other hand follows (leading hand alternates).
// Shimmying works the same way sideways. The parapet at the top is mantled over onto the roof.
// Outputs the body position, the grip/foot points for IK, and the base animation.
import { Vector3 } from 'three';
import { events } from '../core/events';
import type { AnimName, LimbTargets } from '../core/types';
import { facePoint, type LedgeFace, type LedgeRow, spanAt } from '../world/ledges';

export const LEDGE = {
  /** Hands sit this far above the feet while hanging; a standing body reaches this high. */
  hang: 1.95,
  standingReach: 2.15,
  /** Rows at most this far above the current one can be reached. */
  maxReach: 1.55,
  /** Body centre sits this far out beyond the grip line. */
  bodyOut: 0.3,
  handSpacing: 0.42,
  shimmyStep: 0.45,
  upTime: 0.75,
  fastUpTime: 0.5,
  shimmyTime: 0.42,
  mantleTime: 0.7,
  catchTime: 0.35,
  /** Mantle ends this far onto the roof. */
  mantleInset: 0.7,
} as const;

type Hand = 'L' | 'R';
interface Grip { row: number; u: number }
interface Pose { grips: Record<Hand, Grip>; bodyU: number; bodyRow: number }
interface Move {
  kind: 'catch' | 'reach' | 'mantle'; from: Pose; to: Pose; lead: Hand; t: number; duration: number; start: Vector3;
  /** Hands that have closed on their new grip during this move (for grip sounds). */
  gripped: Set<Hand>;
}

export interface LedgeStep {
  position: Vector3;
  yaw: number;
  anim: AnimName;
  /** Restart a one-shot animation (the mantle). */
  restart: boolean;
  targets: LimbTargets | null;
  /** Climbed over the top onto the roof. */
  finished: boolean;
}

export class LedgeClimb {
  private pose: Pose;
  private move: Move | null = null;
  private lead: Hand = 'R';

  constructor(readonly face: LedgeFace, row: number, u: number, from: Vector3) {
    this.pose = poseAt(row, u);
    this.move = {
      kind: 'catch', from: this.pose, to: this.pose, lead: 'R', t: 0, duration: LEDGE.catchTime, start: from.clone(), gripped: new Set(),
    };
  }

  get yaw(): number {
    return Math.atan2(-this.face.normal.x, -this.face.normal.z);
  }

  /** `up` / `down` / `side` (−1 left … +1 right, as seen facing the wall) come from the player's input. */
  update(dt: number, input: { up: boolean; down: boolean; side: number; fast: boolean }): LedgeStep | 'drop' {
    if (!this.move) {
      const next = this.chooseMove(input);
      if (next === 'drop') return 'drop';
      if (!next) return this.hanging();
      this.move = next;
      if (next.kind === 'mantle') return { ...this.output(this.pose), anim: 'climb', restart: true, targets: null };
    }
    return this.advance(dt);
  }

  /** Still on the wall: both hands on their grips, feet on the wall. */
  private hanging(): LedgeStep {
    const out = this.output(this.pose);
    const { L, R } = this.pose.grips;
    out.targets = { ...this.feet(out.position), handL: this.gripPoint(L), handR: this.gripPoint(R) };
    return out;
  }

  private chooseMove(input: { up: boolean; down: boolean; side: number; fast: boolean }): Move | 'drop' | null {
    const { rows } = this.face;
    const row = this.pose.bodyRow;
    const time = input.fast ? LEDGE.fastUpTime : LEDGE.upTime;
    if (input.up) {
      if (row === rows.length - 1) return this.makeMove('mantle', this.pose, LEDGE.mantleTime);
      const next = rows[row + 1];
      if (next.y - rows[row].y <= LEDGE.maxReach && spanAt(next, this.pose.bodyU) >= 0) {
        return this.makeMove('reach', poseAt(row + 1, this.pose.bodyU), time);
      }
    }
    if (input.down) {
      if (row === 0) return 'drop';
      if (spanAt(rows[row - 1], this.pose.bodyU) >= 0) return this.makeMove('reach', poseAt(row - 1, this.pose.bodyU), time);
    }
    if (input.side !== 0) {
      const u = this.pose.bodyU + Math.sign(input.side) * LEDGE.shimmyStep;
      if (withinSpan(rows[row], this.pose.bodyU, u)) return this.makeMove('reach', poseAt(row, u), LEDGE.shimmyTime);
    }
    return null;
  }

  /** The hand nearer the destination leads; for vertical moves hands alternate. */
  private makeMove(kind: Move['kind'], to: Pose, duration: number): Move {
    const sideways = to.bodyRow === this.pose.bodyRow && kind === 'reach';
    const lead: Hand = sideways ? (to.bodyU > this.pose.bodyU ? 'R' : 'L') : (this.lead = this.lead === 'L' ? 'R' : 'L');
    if (kind === 'mantle') events.emit('mantle', { at: this.bodyPoint(this.pose) });
    return { kind, from: this.pose, to, lead, t: 0, duration, start: this.bodyPoint(this.pose), gripped: new Set() };
  }

  private advance(dt: number): LedgeStep {
    const m = this.move!;
    m.t = Math.min(1, m.t + dt / m.duration);
    if (m.kind === 'mantle') return this.advanceMantle(m);
    const lead = smooth(Math.min(1, m.t / 0.55));
    const trail = smooth(Math.max(0, (m.t - 0.45) / 0.55));
    const body = smooth(m.t);
    const out = this.output(m.to);
    const grips = this.gripPoints(m, lead, trail);
    const from = m.kind === 'catch' ? m.start : this.bodyPoint(m.from);
    out.position = from.lerp(this.bodyPoint(m.to), body);
    out.targets = { ...this.feet(out.position), handL: grips.L, handR: grips.R };
    if (m.t >= 1) {
      this.pose = m.to;
      this.move = null;
    }
    return out;
  }

  /** Each hand travels from its old grip to its new one, lifting off the ledge mid-reach. */
  private gripPoints(m: Move, lead: number, trail: number): Record<Hand, Vector3> {
    const result = {} as Record<Hand, Vector3>;
    for (const hand of ['L', 'R'] as const) {
      const k = hand === m.lead ? lead : trail;
      const a = this.gripPoint(m.from.grips[hand]);
      const b = this.gripPoint(m.to.grips[hand]);
      const lift = Math.sin(Math.PI * k) * 0.12;
      result[hand] = a.lerp(b, k).addScaledVector(normalOf(this.face), lift);
      if (k >= 1 && !m.gripped.has(hand)) {
        m.gripped.add(hand);
        events.emit('grip', { at: result[hand].clone(), hand });
      }
    }
    return result;
  }

  private advanceMantle(m: Move): LedgeStep {
    const top = this.face.top;
    const start = this.bodyPoint(m.from);
    const end = new Vector3(...xyzOf(facePoint(this.face, m.from.bodyU, top, -LEDGE.mantleInset)));
    const rise = smooth(Math.min(1, m.t / 0.6));
    const over = smooth(Math.max(0, (m.t - 0.35) / 0.65));
    const position = new Vector3(
      start.x + (end.x - start.x) * over, start.y + (end.y - start.y) * rise, start.z + (end.z - start.z) * over,
    );
    const done = m.t >= 1;
    if (done) this.move = null;
    return { position, yaw: this.yaw, anim: 'climb', restart: false, targets: null, finished: done };
  }

  private output(pose: Pose): LedgeStep {
    const position = this.bodyPoint(pose);
    return { position, yaw: this.yaw, anim: 'hang', restart: false, targets: null, finished: false };
  }

  /** Feet against the wall below the hips when the wall is close enough; dangling under deep ledges. */
  private feet(body: Vector3): LimbTargets {
    const row = this.face.rows[this.pose.bodyRow];
    if (row.out > 0.2) return {};
    const u = body.x * this.face.along.x + body.z * this.face.along.z
      - (this.face.origin.x * this.face.along.x + this.face.origin.z * this.face.along.z);
    const y = body.y + 0.22;
    const foot = (du: number) => new Vector3(...xyzOf(facePoint(this.face, u + du, y, 0.1)));
    return { footL: foot(-0.13), footR: foot(0.13) };
  }

  private gripPoint(g: Grip): Vector3 {
    const row = this.face.rows[g.row];
    return new Vector3(...xyzOf(facePoint(this.face, g.u, row.y, row.out)));
  }

  /** Feet position of the hanging body for a pose. */
  private bodyPoint(pose: Pose): Vector3 {
    const row: LedgeRow = this.face.rows[pose.bodyRow];
    const p = facePoint(this.face, pose.bodyU, row.y - LEDGE.hang, row.out + LEDGE.bodyOut);
    return new Vector3(p.x, p.y, p.z);
  }
}

function poseAt(row: number, u: number): Pose {
  const half = LEDGE.handSpacing / 2;
  return { grips: { L: { row, u: u - half }, R: { row, u: u + half } }, bodyU: u, bodyRow: row };
}

/** A shimmy may not leave the span the body is on (balconies and corners stop it). */
function withinSpan(row: LedgeRow, fromU: number, toU: number): boolean {
  const span = spanAt(row, fromU);
  if (span < 0) return false;
  const [a, b] = row.spans[span];
  const half = LEDGE.handSpacing / 2;
  return toU - half >= a && toU + half <= b;
}

function normalOf(face: LedgeFace): Vector3 {
  return new Vector3(face.normal.x, 0, face.normal.z);
}

function xyzOf(p: { x: number; y: number; z: number }): [number, number, number] {
  return [p.x, p.y, p.z];
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}
