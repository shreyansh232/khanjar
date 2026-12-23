// Hands and feet pinned to world points on top of the animation, and the torso hung between them: climbing, drawing a bow.
import { Object3D, Vector3 } from 'three';
import type { LimbTargets } from '../core/types';
import { findTorso, leanSpine, placePelvis, type Torso } from './bodyPose';
import { BladeArm } from './bladeArm';
import { type Limb, solveTwoBone } from './ik';
import type { Playback } from './motion/clipTable';
import { Palm } from './palm';

/** How fast the climber's torso pose blends in (when a hold is taken) and out (over the parapet: slower, so he straightens up rather than pops), per second. */
const BODY_POSE_IN = 9;
const BODY_POSE_OUT = 3.5;

/** How fast a limb goes onto its hold and off it again, per second. */
const HOLD_IN = 9;
const HOLD_OUT = 6;

/**
 * On a wall his knees and elbows point this way from hip and shoulder: up, out to the side, and ahead. Straight ahead they
 * would be in the stone; bent as the clip has them, they would flip over whenever a hand passes the shoulder.
 */
const ON_A_WALL = { knee: { up: 0.35, out: 0.8, ahead: 0.35 }, elbow: { up: -0.4, out: 0.6, ahead: -0.3 } } as const;

const LIMB_KEYS = ['handL', 'handR', 'footL', 'footR'] as const;
type LimbKey = (typeof LIMB_KEYS)[number];
const LIMB_BONES: Record<LimbKey, [string, string, string]> = {
  handL: ['upperarm_l', 'lowerarm_l', 'hand_l'],
  handR: ['upperarm_r', 'lowerarm_r', 'hand_r'],
  footL: ['thigh_l', 'calf_l', 'foot_l'],
  footR: ['thigh_r', 'calf_r', 'foot_r'],
};

const FORWARD = new Vector3();
const TARGET = new Vector3();
const PELVIS = new Vector3();
const CHEST = new Vector3();
const POLE = new Vector3();
const HOLD = new Vector3();
const JOINT = new Vector3();
const WALL_BEND = new Vector3();

const NOWHERE = [0, 0] as const;

/** One limb on its hold: how much of it, and where that is in the root's frame, for when it lets go. */
interface Grip { on: number; readonly at: Vector3 }

export class LimbPins {
  targets: LimbTargets | null = null;
  private readonly limbs: Partial<Record<LimbKey, Limb>> = {};
  private readonly grips = Object.fromEntries(LIMB_KEYS.map((key) => [key, { on: 0, at: new Vector3() }])) as Record<LimbKey, Grip>;
  private readonly torso: Torso | null;
  private readonly palms: Partial<Record<LimbKey, Palm>> = {};
  private readonly sword: BladeArm | null;
  private bodyWeight = 0;
  /** The torso targets last given, in the root's frame. */
  private readonly heldPelvis = new Vector3();
  private readonly heldChest = new Vector3();

  constructor(private readonly root: Object3D) {
    this.torso = findTorso(root);
    for (const key of LIMB_KEYS) {
      const [r, m, e] = LIMB_BONES[key].map((n) => root.getObjectByName(n));
      if (r && m && e) this.limbs[key] = { root: r, mid: m, end: e };
      const palm = e && key.startsWith('hand') ? Palm.of(e) : null;
      if (palm) this.palms[key] = palm;
    }
    this.sword = this.limbs.handR ? BladeArm.of(this.limbs.handR) : null;
  }

  /** The torso hangs from the hands. */
  get hangs(): boolean { return this.bodyWeight > 0; }

  /** The feet or the hips are spoken for (or only just let go): footing must leave them alone. */
  get holdsBody(): boolean {
    return this.bodyWeight > 0 || !!(this.targets?.footL || this.targets?.footR || this.targets?.pelvis);
  }

  /**
   * Bends the posed skeleton to the targets. `atEase` is false while a move has his sword arm; `aim` is how far that
   * move's cut turns to land.
   */
  apply(dt: number, atEase: boolean, aim?: Playback['aim']): void {
    this.sword?.bear(this.root, atEase && !this.targets?.handR, dt);
    const goal = this.targets?.pelvis && this.targets.chest && this.torso ? 1 : 0;
    const rate = goal > this.bodyWeight ? BODY_POSE_IN : BODY_POSE_OUT;
    this.bodyWeight += Math.sign(goal - this.bodyWeight) * Math.min(Math.abs(goal - this.bodyWeight), rate * dt);
    this.hangTorso();
    this.pinLimbs(dt);
    this.sword?.turn(this.root, aim ?? NOWHERE, this.targets?.aimed ?? 0, dt);
  }

  /**
   * Hips to the wall and the chest leaning into it, before the limbs are pinned. Once the targets are gone the
   * pose eases out around the root (so the body straightens as it moves on, instead of snapping upright).
   */
  private hangTorso(): void {
    const { torso, targets, root } = this;
    if (!torso) return;
    if (targets?.pelvis && targets.chest) {
      root.worldToLocal(this.heldPelvis.copy(targets.pelvis));
      root.worldToLocal(this.heldChest.copy(targets.chest));
    }
    if (this.bodyWeight <= 0) return;
    placePelvis(torso, root.localToWorld(PELVIS.copy(this.heldPelvis)), this.bodyWeight);
    leanSpine(torso, root.localToWorld(CHEST.copy(this.heldChest)), this.bodyWeight);
  }

  /** Every limb on its hold, on its way there or on its way off. */
  private pinLimbs(dt: number): void {
    const { root, targets } = this;
    const ahead = FORWARD.set(0, 0, 1).applyQuaternion(root.quaternion);
    for (const key of LIMB_KEYS) {
      const [grip, limb, target] = [this.grips[key], this.limbs[key], targets?.[key]];
      const wanted = target ? targets?.share?.[key] ?? targets?.ease ?? 1 : 0;
      grip.on = wanted > grip.on ? Math.min(wanted, grip.on + HOLD_IN * dt) : Math.max(wanted, grip.on - HOLD_OUT * dt);
      if (!limb || grip.on <= 0) continue;
      if (target) root.worldToLocal(grip.at.copy(target));
      const hold = root.localToWorld(HOLD.copy(grip.at));
      solveTwoBone(limb, limb.end.getWorldPosition(TARGET).lerp(hold, grip.on), this.bendOf(key, limb, ahead, grip.on));
      if (targets?.palm) this.palms[key]?.lay(targets.palm, ahead, grip.on);
    }
  }

  /**
   * The point its joint bends toward: elbows back and down, knees ahead; on a wall both go out to the side, as far as the
   * limb is `on` its hold, or the knee would jump there while the foot is still on its way.
   */
  private bendOf(key: LimbKey, limb: Limb, ahead: Vector3, on: number): Vector3 {
    const arm = key === 'handL' || key === 'handR';
    if (this.bodyWeight <= 0) {
      limb.mid.getWorldPosition(POLE).addScaledVector(ahead, arm ? -0.4 : 0.5).y += arm ? -0.3 : 0.1;
      return POLE;
    }
    const way = arm ? ON_A_WALL.elbow : ON_A_WALL.knee;
    const out = key === 'handL' || key === 'footL' ? way.out : -way.out;
    limb.root.getWorldPosition(JOINT);
    WALL_BEND.copy(ahead).multiplyScalar(way.ahead);
    WALL_BEND.x += ahead.z * out;
    WALL_BEND.z -= ahead.x * out;
    WALL_BEND.y += way.up;
    const own = limb.mid.getWorldPosition(POLE).sub(JOINT).normalize();
    return own.lerp(WALL_BEND.normalize(), on).add(JOINT);
  }
}
