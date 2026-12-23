// Transitions without crossfades. When the motion changes, the gap between the pose on screen and the new one is
// kept and dies away on its own, still carrying the speed the limbs had: no pops, no half-and-half poses, and a new
// transition can start in the middle of another.
import { BONE_COUNT, type Pose } from './pose';

/** The gap has died away once every part of it is under this (radians, or metres for the pelvis). */
const SETTLED = 1e-3;
/** A gap this wide or a limb this fast is a cut (a teleport, a restart), not a movement to carry over. */
const MAX_SPEED = 25;

export class Inertia {
  /** Per bone, the rotation still owed as an axis scaled by its angle, and how fast it changes; the pelvis comes last. */
  private readonly gap = new Float32Array(BONE_COUNT * 3 + 3);
  private readonly rate = new Float32Array(BONE_COUNT * 3 + 3);
  private sharpness = 0;
  private active = false;

  /** The motion changed: `shown` and `before` are the last two poses on screen, `dt` apart; `next` is the new motion's. */
  begin(shown: Pose, before: Pose, next: Pose, dt: number, seconds: number): void {
    if (seconds <= 0) {
      this.active = false;
      return;
    }
    for (let b = 0; b < BONE_COUNT; b++) {
      between(next.rotations, shown.rotations, b * 4, this.gap, b * 3);
      if (dt > 0) between(before.rotations, shown.rotations, b * 4, this.rate, b * 3);
    }
    const p = BONE_COUNT * 3;
    for (let i = 0; i < 3; i++) {
      this.gap[p + i] = shown.pelvis[i] - next.pelvis[i];
      this.rate[p + i] = shown.pelvis[i] - before.pelvis[i];
    }
    for (let i = 0; i < this.rate.length; i++) {
      this.rate[i] = dt > 0 ? Math.max(-MAX_SPEED, Math.min(MAX_SPEED, this.rate[i] / dt)) : 0;
    }
    // A critically damped spring is within 2 % of home after about 5.8 / sharpness seconds.
    this.sharpness = 5.8 / seconds;
    this.active = true;
  }

  /** Lets the gap die away for `dt` and adds what is left of it to `pose`. */
  apply(pose: Pose, dt: number): void {
    if (!this.active) return;
    const decay = Math.exp(-this.sharpness * dt);
    let widest = 0;
    for (let i = 0; i < this.gap.length; i++) {
      const pull = this.rate[i] + this.gap[i] * this.sharpness;
      this.gap[i] = (this.gap[i] + pull * dt) * decay;
      this.rate[i] = (this.rate[i] - pull * this.sharpness * dt) * decay;
      widest = Math.max(widest, Math.abs(this.gap[i]));
    }
    this.active = widest > SETTLED;
    for (let b = 0; b < BONE_COUNT; b++) turn(pose.rotations, b * 4, this.gap, b * 3);
    for (let i = 0; i < 3; i++) pose.pelvis[i] += this.gap[BONE_COUNT * 3 + i];
  }
}

/** The rotation from `a` to `b` (both at `q`), written to `out` at `o` as an axis scaled by the angle. */
function between(a: Float32Array, b: Float32Array, q: number, out: Float32Array, o: number): void {
  const [ax, ay, az, aw] = [-a[q], -a[q + 1], -a[q + 2], a[q + 3]];
  const [bx, by, bz, bw] = [b[q], b[q + 1], b[q + 2], b[q + 3]];
  let x = bw * ax + bx * aw + by * az - bz * ay;
  let y = bw * ay - bx * az + by * aw + bz * ax;
  let z = bw * az + bx * ay - by * ax + bz * aw;
  const w = bw * aw - bx * ax - by * ay - bz * az;
  if (w < 0) [x, y, z] = [-x, -y, -z];
  const sin = Math.sqrt(x * x + y * y + z * z);
  const scale = sin < 1e-6 ? 2 : (2 * Math.atan2(sin, Math.abs(w))) / sin;
  out[o] = x * scale;
  out[o + 1] = y * scale;
  out[o + 2] = z * scale;
}

/** Turns the quaternion at `q[i..]` by the scaled axis at `v[j..]` (applied before it, in the parent's frame). */
function turn(q: Float32Array, i: number, v: Float32Array, j: number): void {
  const angle = Math.sqrt(v[j] * v[j] + v[j + 1] * v[j + 1] + v[j + 2] * v[j + 2]);
  if (angle < 1e-6) return;
  const s = Math.sin(angle / 2) / angle;
  const [ax, ay, az, aw] = [v[j] * s, v[j + 1] * s, v[j + 2] * s, Math.cos(angle / 2)];
  const [bx, by, bz, bw] = [q[i], q[i + 1], q[i + 2], q[i + 3]];
  q[i] = aw * bx + ax * bw + ay * bz - az * by;
  q[i + 1] = aw * by - ax * bz + ay * bw + az * bx;
  q[i + 2] = aw * bz + ax * by - ay * bx + az * bw;
  q[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
