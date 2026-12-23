// Hands and feet pinned to world points on top of the animation, and the torso hung between them: climbing, drawing a bow.
import { Object3D, Vector3 } from 'three';
import type { LimbTargets } from '../core/types';
import { findTorso, leanSpine, placePelvis, type Torso } from './bodyPose';
import { BladeArm } from './bladeArm';
import { type Limb, solveTwoBone } from './ik';
import { Palm } from './palm';

/** How fast the climber's torso pose blends in (when a hold is taken) and out (over the parapet: slower, so he straightens up rather than pops), per second. */
const BODY_POSE_IN = 9;
const BODY_POSE_OUT = 3.5;
/** How fast a hand finds its grip on an edge, 1/s. */
const GRIP_FOLLOW = 14;

const LIMB_KEYS = ['handL', 'handR', 'footL', 'footR'] as const;
const LIMB_BONES: Record<(typeof LIMB_KEYS)[number], [string, string, string]> = {
  handL: ['upperarm_l', 'lowerarm_l', 'hand_l'],
  handR: ['upperarm_r', 'lowerarm_r', 'hand_r'],
  footL: ['thigh_l', 'calf_l', 'foot_l'],
  footR: ['thigh_r', 'calf_r', 'foot_r'],
};

const FORWARD = new Vector3();
const TARGET = new Vector3();
const FROM = new Vector3();
const PELVIS = new Vector3();
const CHEST = new Vector3();
const POLE = new Vector3();

export class LimbPins {
  targets: LimbTargets | null = null;
  private readonly limbs: Partial<Record<(typeof LIMB_KEYS)[number], Limb>> = {};
  private readonly torso: Torso | null;
  private readonly palms: Partial<Record<(typeof LIMB_KEYS)[number], Palm>> = {};
  private readonly sword: BladeArm | null;
  /** How far each wrist is raised so that this hand's knuckles, not some other's, lie on the edge, m. */
  private readonly raised = { handL: 0, handR: 0 };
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

  /** The feet or the hips are spoken for (or only just let go): footing must leave them alone. */
  get holdsBody(): boolean {
    return this.bodyWeight > 0 || !!(this.targets?.footL || this.targets?.footR || this.targets?.pelvis);
  }

  /** Bends the posed skeleton to the targets. `atEase` is false while a move has his sword arm. */
  apply(dt: number, atEase: boolean): void {
    this.sword?.bear(this.root, atEase && !this.targets?.handR, dt);
    const goal = this.targets?.pelvis && this.targets.chest && this.torso ? 1 : 0;
    const rate = goal > this.bodyWeight ? BODY_POSE_IN : BODY_POSE_OUT;
    this.bodyWeight += Math.sign(goal - this.bodyWeight) * Math.min(Math.abs(goal - this.bodyWeight), rate * dt);
    this.hangTorso();
    if (this.targets) this.pinLimbs(this.targets, dt);
    if (this.targets?.blade) this.sword?.carry(this.targets.blade.at, this.targets.blade.weight);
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

  /** Elbows bend back and down, knees toward the wall the character faces. */
  private pinLimbs(targets: LimbTargets, dt: number): void {
    const forward = FORWARD.set(0, 0, 1).applyQuaternion(this.root.quaternion);
    const ease = targets.ease ?? 1;
    for (const key of LIMB_KEYS) {
      const target = targets[key];
      const limb = this.limbs[key];
      if (!target || !limb) continue;
      limb.mid.getWorldPosition(POLE);
      const arm = key === 'handL' || key === 'handR';
      const raised = arm ? this.raised[key] : 0;
      POLE.addScaledVector(forward, arm ? -0.4 : 0.5).y += arm ? -0.3 : 0.1;
      TARGET.copy(target).y += raised;
      solveTwoBone(limb, limb.end.getWorldPosition(FROM).lerp(TARGET, ease), POLE);
      if (arm) this.raised[key] += (this.short(limb.end, targets.knuckles) - raised) * (1 - Math.exp(-GRIP_FOLLOW * dt));
      if (targets.palm) this.palms[key]?.lay(targets.palm, ease);
    }
  }

  /** How much lower than `wanted` over the wrist this hand's knuckles are. */
  private short(hand: Object3D, wanted: number | undefined): number {
    const knuckle = wanted === undefined ? null : hand.getObjectByName(`middle_01${hand.name.slice(-2)}`);
    if (!knuckle || wanted === undefined) return 0;
    return wanted - (knuckle.getWorldPosition(TARGET).y - hand.getWorldPosition(FROM).y);
  }
}
