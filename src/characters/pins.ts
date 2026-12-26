// Hands and feet pinned to world points on top of the animation, and the torso hung between them: climbing, drawing a bow.
import { Object3D, Quaternion, Vector3 } from 'three';
import type { LimbTargets, Span } from '../core/types';
import { findTorso, leanSpine, placePelvis, type Torso } from './bodyPose';
import { BladeArm } from './bladeArm';
import { type Limb, solveTwoBone } from './ik';
import { type Joint, solveClear, standingPole, wallPole } from './limbBend';
import { Palm } from './palm';
import { Planted } from './planted';
import { Release } from './release';

/** How fast the climber's torso pose blends in (when a hold is taken) and out (over the parapet: slower, so he straightens up rather than pops), per second. */
const BODY_POSE_IN = 9;
const BODY_POSE_OUT = 3.5;

/** How fast a limb goes onto its hold and off it again, per second. */
const HOLD_IN = 9;
const HOLD_OUT = 6;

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
const HOLD = new Vector3();
const ANKLE = new Vector3();
const HANGS_FROM = new Vector3();
const AS_POSED = new Quaternion();
const PARENT = new Quaternion();

/** One limb on its hold: how much of it, and where that is, in the root's frame for when it lets go and in the world. */
interface Grip { on: number; readonly at: Vector3; readonly stood: Vector3 }

/** A sole the climb's wall is placing; `taken` while it is. */
interface Sole extends Planted { taken: boolean }
const sole = (): Sole => Object.assign(new Planted(), { taken: false });

export class LimbPins {
  targets: LimbTargets | null = null;
  private readonly limbs: Partial<Record<LimbKey, Limb>> = {};
  private readonly joints: Partial<Record<LimbKey, Joint>> = {};
  private readonly grips = Object.fromEntries(LIMB_KEYS.map((key) => [key, { on: 0, at: new Vector3(), stood: new Vector3() }])) as Record<LimbKey, Grip>;
  private readonly torso: Torso | null;
  private readonly palms: Partial<Record<LimbKey, Palm>> = {};
  private readonly soles: Partial<Record<LimbKey, Sole>> = { footL: sole(), footR: sole() };
  private readonly releases = Object.fromEntries(LIMB_KEYS.map((key) => [key, new Release()])) as Record<LimbKey, Release>;
  /** Shoulder to wrist and hip to ankle, measured when first wanted. */
  private readonly lengths: Partial<Record<LimbKey, number>> = {};
  private readonly sword: BladeArm | null;
  private bodyWeight = 0;
  /** The torso targets last given, in the root's frame. */
  private readonly heldPelvis = new Vector3();
  private readonly heldChest = new Vector3();

  constructor(private readonly root: Object3D) {
    this.torso = findTorso(root);
    for (const key of LIMB_KEYS) {
      const [r, m, e] = LIMB_BONES[key].map((n) => root.getObjectByName(n));
      if (r && m && e) {
        const limb = { root: r, mid: m, end: e };
        this.limbs[key] = limb;
        this.joints[key] = { limb, arm: key === 'handL' || key === 'handR', left: key === 'handL' || key === 'footL' };
      }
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

  /** A cut under way is no longer turned onto its man: a blow has landed on him. */
  dropCut(): void {
    this.sword?.drop();
  }

  /** What his drawn blade reaches. */
  span(): Span | null {
    return this.sword?.span() ?? null;
  }

  /** His blade has met another's at `at`. */
  meet(at: Vector3): void {
    this.sword?.meet(this.root, at);
  }

  /**
   * Bends the posed skeleton to the targets. `atEase` is false while a move has his sword arm, and `striding` that
   * nothing but his walk or run has his arms.
   */
  apply(dt: number, atEase: boolean, striding = false): void {
    this.sword?.carry(striding && !this.targets?.handR, dt);
    this.sword?.bear(this.root, atEase && !this.targets?.handR, dt);
    const goal = this.targets?.pelvis && this.targets.chest && this.torso ? 1 : 0;
    const rate = goal > this.bodyWeight ? BODY_POSE_IN : BODY_POSE_OUT;
    this.bodyWeight += Math.sign(goal - this.bodyWeight) * Math.min(Math.abs(goal - this.bodyWeight), rate * dt);
    this.hangTorso();
    this.pinLimbs(dt);
    this.sword?.seek(this.root, this.targets?.cut, dt);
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
    const wall = targets?.wall;
    const ahead = FORWARD.set(0, 0, 1).applyQuaternion(root.quaternion);
    for (const key of LIMB_KEYS) {
      const [grip, limb, share] = [this.grips[key], this.limbs[key], targets?.share?.[key]];
      const planted = this.footOn(key, limb, share, dt);
      const target = targets?.[key] ?? planted;
      const wanted = target ? share ?? targets?.ease ?? 1 : 0;
      // A clip's climb times its limbs itself, as long as they can reach; another move may time them too.
      if (wall && share !== undefined) grip.on = limb && target ? this.inReach(key, limb, target, wanted, dt) : wanted;
      else if (targets?.firm && share !== undefined) grip.on = wanted;
      else grip.on = wanted > grip.on ? Math.min(wanted, grip.on + HOLD_IN * dt) : Math.max(wanted, grip.on - HOLD_OUT * dt);
      if (!limb) continue;
      if (grip.on > 0) {
        if (target) root.worldToLocal(grip.at.copy(target));
        const hold = root.localToWorld(HOLD.copy(grip.at));
        grip.stood.copy(hold);
        this.bend(this.joints[key]!, limb.end.getWorldPosition(TARGET).lerp(hold, grip.on), ahead, grip.on);
        if (targets?.palm) this.palms[key]?.lay(targets.palm, ahead, grip.on);
      }
      if (!wall) continue;
      wall.on[key] = grip.on;
      if (key === 'footL' || key === 'footR') limb.end.getWorldPosition(wall.soles[key === 'footL' ? 'L' : 'R']);
    }
  }

  private inReach(key: LimbKey, { root, mid, end }: Limb, hold: Vector3, share: number, dt: number): number {
    const from = root.getWorldPosition(HANGS_FROM);
    const length = (this.lengths[key] ??= from.distanceTo(mid.getWorldPosition(TARGET)) + TARGET.distanceTo(end.getWorldPosition(ANKLE)));
    return this.releases[key].of(share, from.distanceTo(hold), length, dt);
  }

  /** Where the climb's wall stands this foot, when the move gives it a share and no place of its own. */
  private footOn(key: LimbKey, limb: Limb | undefined, share: number | undefined, dt: number): Vector3 | undefined {
    const sole = this.soles[key];
    if (!sole) return undefined;
    const wall = this.targets?.wall;
    if (!wall || !limb || share === undefined || this.targets?.[key]) {
      sole.taken = false;
      return undefined;
    }
    limb.end.getWorldPosition(ANKLE);
    if (!sole.taken) {
      const grip = this.grips[key];
      // Where it stood, not where that has been carried since by the root.
      sole.take(grip.on > 0 ? grip.stood : ANKLE);
      sole.taken = true;
    }
    return sole.hold(wall, ANKLE, share, dt);
  }

  /**
   * Bends the limb to `goal`. On a clip's move the joint bends as the clip has it and the hand or sole keeps its
   * turn; a torso posed by hand takes its joints with it for as long as it shows.
   */
  private bend(joint: Joint, goal: Vector3, ahead: Vector3, on: number): void {
    const { limb } = joint;
    const wall = this.targets?.wall;
    const forced = this.bodyWeight * on;
    if (!wall && !this.targets?.posed) {
      solveTwoBone(limb, goal, this.bodyWeight > 0 ? wallPole(joint, ahead, forced) : standingPole(joint, ahead));
      return;
    }
    limb.end.getWorldQuaternion(AS_POSED);
    if (wall) solveClear(joint, goal, wallPole(joint, ahead, forced), wall, ahead);
    else solveTwoBone(limb, goal, wallPole(joint, ahead, forced));
    limb.end.parent!.getWorldQuaternion(PARENT).invert();
    limb.end.quaternion.copy(PARENT.multiply(AS_POSED));
    limb.end.updateMatrixWorld(true);
  }
}
