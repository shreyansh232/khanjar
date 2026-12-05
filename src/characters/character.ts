// One animated character: a cloned rig plus an AnimationMixer with crossfading actions.
import { AnimationAction, AnimationClip, AnimationMixer, AnimationUtils, LoopOnce, LoopRepeat, Object3D } from 'three';
import { Vector3 } from 'three';
import type { AnimName, Character, LimbTargets } from '../core/types';
import { findTorso, leanSpine, placePelvis, type Torso } from './bodyPose';
import { type Limb, solveTwoBone } from './ik';
import { BLADE_IN_HAND, BLADE_IN_SASH } from './template';

const DEFAULT_FADE = 0.2;
/** How fast the climber's torso pose blends in (when a hold is taken) and out (over the parapet: slower, so he straightens up rather than pops), per second. */
const BODY_POSE_IN = 9;
const BODY_POSE_OUT = 3.5;
/** Locomotion cycles never play slower or faster than this, so they still read as walking/running. */
const MIN_STRIDE_SCALE = 0.55;
const MAX_STRIDE_SCALE = 2;

/** Ground speed (m/s) each locomotion clip implies at normal playback; 0 when unknown. */
export interface NaturalSpeeds {
  walk: number;
  run: number;
}

/**
 * Playback speed per animation. The stab is slowed so its blade lands ~0.3 s in; `hang` is a slow
 * breathing stance under the IK-placed arms and feet; the roll is quickened to ~0.9 s. Melee timings
 * here are matched by combat/tuning.ts (blade contact frames): the heavy blow is slowed into a readable
 * wind-up, the long third cut and the dodge roll are quickened.
 */
const TIME_SCALE: Partial<Record<AnimName, number>> = {
  stab: 0.9, climb: 1.3, hang: 0.5, roll: 1.6, slash3: 2, heavy: 0.5, finisher: 1.3, jab: 1.3, cross: 1.2,
  shove: 1.2, stagger: 0.75, dodge: 2.2,
};
/** Clips cut short (seconds of clip) so that playing them once holds their key pose: the raised block. */
const CLIP_END: Partial<Record<AnimName, number>> = { block: 0.4 };

export class AnimatedCharacter implements Character {
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<AnimName, AnimationAction>();
  private current: AnimationAction | null = null;
  private currentName: AnimName = 'idle';
  private targets: LimbTargets | null = null;
  private readonly limbs: Partial<Record<keyof LimbTargets, Limb>>;
  private readonly torso: Torso | null;
  private bodyWeight = 0;
  /** The torso targets last given, in the root's frame. */
  private readonly heldPelvis = new Vector3();
  private readonly heldChest = new Vector3();
  private readonly bladeInHand: Object3D | undefined;
  private readonly bladeInSash: Object3D | undefined;

  constructor(
    readonly root: Object3D,
    private readonly clips: Readonly<Record<AnimName, AnimationClip>>,
    private readonly natural: NaturalSpeeds,
  ) {
    this.mixer = new AnimationMixer(root);
    this.bladeInHand = root.getObjectByName(BLADE_IN_HAND);
    this.bladeInSash = root.getObjectByName(BLADE_IN_SASH);
    this.limbs = findLimbs(root);
    this.torso = findTorso(root);
    this.play('idle', { fade: 0 });
  }

  play(name: AnimName, opts: { once?: boolean; fade?: number } = {}): void {
    const next = this.action(name);
    const once = opts.once ?? false;
    if (next === this.current && !once) return;
    next.reset();
    next.setLoop(once ? LoopOnce : LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.play();
    const fade = opts.fade ?? DEFAULT_FADE;
    if (this.current && this.current !== next && fade > 0) next.crossFadeFrom(this.current, fade, false);
    else if (this.current && this.current !== next) this.current.stop();
    this.current = next;
    this.currentName = name;
    this.showBlade(name === 'stab');
  }

  matchSpeed(metersPerSecond: number): void {
    const name = this.currentName;
    if ((name !== 'walk' && name !== 'run') || !this.current) return;
    const natural = this.natural[name];
    if (natural <= 0 || metersPerSecond <= 0.05) return;
    const scale = metersPerSecond / natural;
    this.current.timeScale = Math.min(MAX_STRIDE_SCALE, Math.max(MIN_STRIDE_SCALE, scale));
  }

  setLimbTargets(targets: LimbTargets | null): void {
    this.targets = targets;
  }

  update(dt: number): void {
    this.mixer.update(dt);
    const posed = !!this.targets?.pelvis && !!this.targets.chest && !!this.torso;
    const goal = posed ? 1 : 0;
    const rate = goal > this.bodyWeight ? BODY_POSE_IN : BODY_POSE_OUT;
    this.bodyWeight += Math.sign(goal - this.bodyWeight) * Math.min(Math.abs(goal - this.bodyWeight), rate * dt);
    this.root.updateMatrixWorld(true);
    if (this.targets) this.applyIK(this.targets);
    else this.applyTorso(null);
  }

  /**
   * Hips to the wall and the chest leaning into it, before the limbs are pinned. Once the targets are gone the
   * pose eases out around the root (so the body straightens as it moves on, instead of snapping upright).
   */
  private applyTorso(targets: LimbTargets | null): void {
    if (!this.torso) return;
    if (targets?.pelvis && targets.chest) {
      this.root.worldToLocal(this.heldPelvis.copy(targets.pelvis));
      this.root.worldToLocal(this.heldChest.copy(targets.chest));
    }
    if (this.bodyWeight <= 0) return;
    placePelvis(this.torso, this.root.localToWorld(POSE_PELVIS.copy(this.heldPelvis)), this.bodyWeight);
    leanSpine(this.torso, this.root.localToWorld(POSE_CHEST.copy(this.heldChest)), this.bodyWeight);
  }

  /** Elbows bend back and down, knees toward the wall the character faces. */
  private applyIK(targets: LimbTargets): void {
    this.applyTorso(targets);
    const forward = FORWARD.set(0, 0, 1).applyQuaternion(this.root.quaternion);
    for (const key of LIMB_KEYS) {
      const target = targets[key];
      const limb = this.limbs[key];
      if (!target || !limb) continue;
      limb.mid.getWorldPosition(POLE);
      const arm = key === 'handL' || key === 'handR';
      POLE.addScaledVector(forward, arm ? -0.4 : 0.5).y += arm ? -0.3 : 0.1;
      solveTwoBone(limb, target, POLE);
    }
  }

  private action(name: AnimName): AnimationAction {
    let action = this.actions.get(name);
    if (!action) {
      action = this.mixer.clipAction(trimmed(this.clips[name], CLIP_END[name]));
      action.timeScale = TIME_SCALE[name] ?? 1;
      this.actions.set(name, action);
    }
    return action;
  }

  private showBlade(drawn: boolean): void {
    if (this.bladeInHand) this.bladeInHand.visible = drawn;
    if (this.bladeInSash) this.bladeInSash.visible = !drawn;
  }
}

/** `clip` ending at `end` seconds (the whole clip when `end` is undefined). */
function trimmed(clip: AnimationClip, end: number | undefined): AnimationClip {
  if (end === undefined) return clip;
  const fps = 30;
  return AnimationUtils.subclip(clip, `${clip.name}_to${end}`, 0, Math.round(end * fps), fps);
}

const FORWARD = new Vector3();
const POSE_PELVIS = new Vector3();
const POSE_CHEST = new Vector3();
const POLE = new Vector3();
const LIMB_KEYS = ['handL', 'handR', 'footL', 'footR'] as const;
const LIMB_BONES: Record<(typeof LIMB_KEYS)[number], [string, string, string]> = {
  handL: ['upperarm_l', 'lowerarm_l', 'hand_l'],
  handR: ['upperarm_r', 'lowerarm_r', 'hand_r'],
  footL: ['thigh_l', 'calf_l', 'foot_l'],
  footR: ['thigh_r', 'calf_r', 'foot_r'],
};

function findLimbs(root: Object3D): Partial<Record<keyof LimbTargets, Limb>> {
  const limbs: Partial<Record<keyof LimbTargets, Limb>> = {};
  for (const key of LIMB_KEYS) {
    const [r, m, e] = LIMB_BONES[key].map((n) => root.getObjectByName(n));
    if (r && m && e) limbs[key] = { root: r, mid: m, end: e };
  }
  return limbs;
}
