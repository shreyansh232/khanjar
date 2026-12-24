// What a living body adds to any clip: it leans into its own acceleration, gives under a landing, rocks when struck,
// looks at what matters, and breathes harder after a sprint. Worked out as small turns of the pelvis, spine and head.
import { Quaternion, Vector3 } from 'three';
import { boneIndex, type Pose } from './pose';

export const POSTURE = {
  /** Lean per m/s² of acceleration, rad, and its cap; the hips sink a little too, m per m/s². */
  leanPerAccel: 0.012,
  maxLean: 0.24,
  sinkPerAccel: 0.0025,
  /** The same when he checks himself: he sits back against his own speed, further than he leans into a start. */
  brakeLean: 0.024,
  maxBrakeLean: 0.36,
  brakeSink: 0.0035,
  accelFollow: 9,
  /** A trunk tipped further than this keeps only a share of the rest, rad: the sword clips bow deeper than a man on guard. */
  upright: 0.42,
  bowKept: 0.25,
  /** How fast his weight comes onto his feet and off them, 1/s. */
  settle: 14,
  /** How far he turns to look, rad (sideways, up or down), and how fast. */
  lookSide: 1.25,
  lookTilt: 0.5,
  lookFollow: 6,
  /** The clips hang his head: his face may point this far below what he looks at, and is lifted by at most `headRise`, rad. */
  bowedHead: 0.07,
  headRise: 0.75,
  /** The knees give this much per m/s of landing speed, m, and at most this. */
  givePerImpact: 0.031,
  maxGive: 0.36,
  /** Stepping about on guard he keeps this share of his stance's depth, up to the first speed; from the second on he runs upright, m/s. */
  stanceKept: 0.8,
  stanceUntil: [1.8, 4],
  /** Springs: how quickly he straightens after a landing and after a blow, 1/s, and how much the latter rebounds. */
  giveSpring: 10,
  flinchSpring: 15,
  flinchDamping: 0.45,
  /** A blow of force 1 bends the chest by this at once, rad, so that the frame of contact shows it, and gives it this turning speed, rad/s. */
  flinchJolt: 0.12,
  flinchKick: 7,
  maxFlinch: 0.6,
  /** The knees give this much under a blow of force 1, m, and at most that; a part of it at once. */
  flinchGive: 0.05,
  maxFlinchGive: 0.08,
  giveJolt: 0.25,
  /** Running faster than this tires him, m/s; seconds to be winded, and to get his breath back. */
  tiringSpeed: 4,
  windedAfter: 6,
  restedAfter: 9,
  /** Breaths per second and chest movement, rad: at rest and winded. */
  breathRate: [0.24, 0.7],
  breathDepth: [0.008, 0.04],
} as const;

/**
 * Share of each turn the bones from the pelvis up to the head take: lean is all pelvis, so the whole body tips.
 * `rise` brings a bowed trunk up, and the head back down so that he still looks where the clip had him look.
 */
const CHAIN = [
  { bone: boneIndex('pelvis'), flinch: 0.12, look: 0, breath: 0, rise: 0.35 },
  { bone: boneIndex('spine_01'), flinch: 0.25, look: 0.08, breath: 0.4, rise: 0.4 },
  { bone: boneIndex('spine_02'), flinch: 0.3, look: 0.1, breath: 0, rise: 0.35 },
  { bone: boneIndex('spine_03'), flinch: 0.33, look: 0.14, breath: -1, rise: 0.2 },
  { bone: boneIndex('neck_01'), flinch: -0.2, look: 0.3, breath: 0.3, rise: -0.6 },
  { bone: boneIndex('Head'), flinch: -0.35, look: 0.38, breath: 0.3, rise: -0.5 },
] as const;

const TURN = new Vector3();
const AXIS = new Vector3();
const LEAN = new Quaternion();
const DELTA = new Quaternion();
const OWN = new Quaternion();
const PARENT = new Quaternion();
const INVERSE = new Quaternion();
const TRUNK = new Vector3();
const RISE = new Vector3();
const FACE = new Vector3();
const SHOULDERS = new Quaternion();
const [NECK, HEAD] = [boneIndex('neck_01'), boneIndex('Head')];

export interface Bearing {
  standing: boolean;
  upright: boolean;
  headFree: boolean;
  /** How much lower than the clip his stance has him, in the pose's unit. */
  crouch?: number;
}

/** All vectors are in the character's own frame: +Z ahead, +X to his left, +Y up. */
export class Posture {
  private readonly accel = new Vector3();
  private readonly flinch = new Vector3();
  private readonly flinchRate = new Vector3();
  /** How much of him his feet carry, 0..1. */
  private weight = 1;
  /** How far his back is kept from bowing as the clip has it, 0..1. */
  private straight = 1;
  private crouch = 0;
  private give = 0;
  private giveRate = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  /** How far he, and not the clip, has his head, 0..1. */
  private attention = 0;
  private winded = 0;
  private breath = Math.random();
  private readonly frameInverse: Quaternion;

  /**
   * `frame`: the pelvis's parent in the character's frame; `unit`: metres per unit of the pose's pelvis position;
   * `spine`: where each bone from spine_01 to neck_01 sits on the one below it; `face`: the way he faces, in the head's own frame.
   */
  constructor(
    private readonly frame: Quaternion, private readonly unit: number, private readonly spine: readonly Vector3[], private readonly face: Vector3,
  ) {
    this.frameInverse = frame.clone().invert();
  }

  /** A blow of `force` (1: a solid cut) pushing toward `push` (unit, own frame). */
  strike(push: Vector3, force: number): void {
    // Tipping toward the push, and a twist when it comes from the side.
    TURN.set(push.z, push.x * 0.6, -push.x).multiplyScalar(force);
    this.flinch.addScaledVector(TURN, POSTURE.flinchJolt);
    this.flinchRate.addScaledVector(TURN, POSTURE.flinchKick);
    const depth = Math.min(POSTURE.maxFlinchGive, POSTURE.flinchGive * force);
    this.give -= depth * POSTURE.giveJolt;
    this.bend(depth);
  }

  /** Lands at `impact` m/s. */
  land(impact: number): void {
    this.bend(Math.min(POSTURE.maxGive, impact * POSTURE.givePerImpact));
  }

  /** His knees give by `depth` m and straighten again. */
  private bend(depth: number): void {
    this.giveRate -= depth * POSTURE.giveSpring * Math.E;
  }

  /**
   * `accel` in m/s² and `look` (null: straight ahead), both in his own frame. `standing` is false for a body that is
   * not carrying its own weight (falling, rolling, dead), `upright` for a back that may bow as deep as the clip has it;
   * `headFree` while no move or blow has his head.
   */
  update(dt: number, accel: Vector3, speed: number, look: Vector3 | null, { standing, upright, headFree, crouch = 0 }: Bearing): void {
    this.attention += ((headFree ? 1 : 0) - this.attention) * (1 - Math.exp(-POSTURE.lookFollow * dt));
    this.weight += ((standing ? 1 : 0) - this.weight) * (1 - Math.exp(-POSTURE.settle * dt));
    this.straight += ((upright ? 1 : 0) - this.straight) * (1 - Math.exp(-POSTURE.settle * dt));
    const [walks, runs] = POSTURE.stanceUntil;
    const kept = POSTURE.stanceKept * Math.min(1, Math.max(0, (runs - speed) / (runs - walks)));
    this.crouch += (crouch * kept - this.crouch) * (1 - Math.exp(-POSTURE.settle * dt));
    this.accel.lerp(accel, 1 - Math.exp(-POSTURE.accelFollow * dt));
    this.turnHead(dt, look);
    // Small fixed steps keep the stiff springs steady through long frames.
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) this.spring(Math.min(left, 1 / 120));
    const tiring = speed > POSTURE.tiringSpeed ? dt / POSTURE.windedAfter : -dt / POSTURE.restedAfter;
    this.winded = Math.min(1, Math.max(0, this.winded + tiring));
    this.breath = (this.breath + dt * mix(POSTURE.breathRate, this.winded)) % 1;
  }

  /** Adds it all to `pose`. */
  apply(pose: Pose): void {
    const inhale = Math.sin(this.breath * 2 * Math.PI) * mix(POSTURE.breathDepth, this.winded);
    this.rise(pose);
    this.lean(pose);
    PARENT.copy(this.frame);
    for (const { bone, flinch, look, breath, rise } of CHAIN) {
      if (bone === NECK) SHOULDERS.copy(PARENT);
      TURN.copy(this.flinch).multiplyScalar(flinch);
      TURN.y += this.lookYaw * look;
      TURN.x += this.lookPitch * look * Math.cos(this.lookYaw) + inhale * breath;
      TURN.z -= this.lookPitch * look * Math.sin(this.lookYaw);
      TURN.addScaledVector(RISE, rise);
      turnBone(pose, bone, TURN);
    }
    this.liftFace(pose);
  }

  /** Brings a face that hangs below what he looks at up to it, half in the neck. PARENT is the head's frame. */
  private liftFace(pose: Pose): void {
    FACE.copy(this.face).applyQuaternion(PARENT);
    const flat = Math.hypot(FACE.x, FACE.z);
    const low = Math.atan2(-FACE.y, flat) - this.lookPitch - POSTURE.bowedHead;
    if (low <= 0 || flat < 0.1) return;
    TURN.set(-FACE.z, 0, FACE.x).multiplyScalar((Math.min(low, POSTURE.headRise) * this.attention) / 2 / flat);
    PARENT.copy(SHOULDERS);
    turnBone(pose, NECK, TURN);
    turnBone(pose, HEAD, TURN);
  }

  /** Works out the turn (RISE) that brings a trunk the clip bows too far back up. */
  private rise(pose: Pose): void {
    TRUNK.set(0, 0, 0);
    PARENT.copy(this.frame);
    this.spine.forEach((offset, i) => {
      PARENT.multiply(OWN.fromArray(pose.rotations, CHAIN[i].bone * 4));
      TRUNK.add(AXIS.copy(offset).applyQuaternion(PARENT));
    });
    const flat = Math.hypot(TRUNK.x, TRUNK.z);
    const over = Math.atan2(flat, TRUNK.y) - POSTURE.upright;
    if (over <= 0 || flat < 1e-6) RISE.set(0, 0, 0);
    else RISE.set(-TRUNK.z / flat, 0, TRUNK.x / flat).multiplyScalar(over * (1 - POSTURE.bowKept) * this.straight);
  }

  /** Tips the whole body about its feet into the acceleration, and lowers the hips under a landing. */
  private lean(pose: Pose): void {
    const flat = Math.hypot(this.accel.x, this.accel.z);
    const back = flat > 1e-3 ? Math.max(0, -this.accel.z / flat) : 0;
    const perAccel = mix([POSTURE.leanPerAccel, POSTURE.brakeLean], back);
    const angle = Math.min(mix([POSTURE.maxLean, POSTURE.maxBrakeLean], back), flat * perAccel) * this.weight;
    if (flat > 1e-3) LEAN.setFromAxisAngle(AXIS.set(this.accel.z / flat, 0, -this.accel.x / flat), angle);
    else LEAN.identity();
    const { pelvis, rotations } = pose;
    const at = AXIS.fromArray(pelvis).applyQuaternion(this.frame).applyQuaternion(LEAN);
    const sink = Math.min(0.08, flat * mix([POSTURE.sinkPerAccel, POSTURE.brakeSink], back)) - Math.max(-POSTURE.maxGive, this.give);
    at.y -= (sink / this.unit + this.crouch) * this.weight;
    at.applyQuaternion(this.frameInverse).toArray(pelvis);
    OWN.fromArray(rotations, 0);
    DELTA.copy(this.frameInverse).multiply(LEAN).multiply(this.frame).multiply(OWN).toArray(rotations, 0);
  }

  private turnHead(dt: number, look: Vector3 | null): void {
    const k = 1 - Math.exp(-POSTURE.lookFollow * dt);
    let [yaw, pitch] = [0, 0];
    if (look) {
      const side = Math.atan2(look.x, look.z);
      // What is behind him he does not crane his neck for.
      const ahead = Math.abs(side) < 2.2;
      yaw = ahead ? clamp(side, POSTURE.lookSide) : 0;
      pitch = ahead ? clamp(-Math.atan2(look.y, Math.hypot(look.x, look.z)), POSTURE.lookTilt) : 0;
    }
    this.lookYaw += (yaw - this.lookYaw) * k;
    this.lookPitch += (pitch - this.lookPitch) * k;
  }

  private spring(dt: number): void {
    const { giveSpring: g, flinchSpring: f, flinchDamping } = POSTURE;
    this.giveRate -= (this.give * g * g + this.giveRate * 2 * g) * dt;
    this.give += this.giveRate * dt;
    this.flinchRate.addScaledVector(this.flinch, -f * f * dt).multiplyScalar(1 - 2 * flinchDamping * f * dt);
    this.flinch.addScaledVector(this.flinchRate, dt).clampLength(0, POSTURE.maxFlinch);
  }
}

/** Turns one bone by the scaled axis `turn` (character frame). PARENT is the frame above it, and moves on to the next bone. */
function turnBone(pose: Pose, bone: number, turn: Vector3): void {
  const at = bone * 4;
  OWN.fromArray(pose.rotations, at);
  const angle = turn.length();
  if (angle > 1e-5) {
    DELTA.setFromAxisAngle(AXIS.copy(turn).divideScalar(angle), angle);
    OWN.premultiply(PARENT).premultiply(DELTA).premultiply(INVERSE.copy(PARENT).invert());
    OWN.toArray(pose.rotations, at);
  }
  PARENT.multiply(OWN);
}

function mix([from, to]: readonly [number, number], k: number): number {
  return from + (to - from) * k;
}

function clamp(value: number, limit: number): number {
  return Math.min(limit, Math.max(-limit, value));
}
