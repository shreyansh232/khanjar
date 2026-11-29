// One animated character: a cloned rig plus an AnimationMixer with crossfading actions.
import { AnimationAction, AnimationClip, AnimationMixer, LoopOnce, LoopRepeat, Object3D } from 'three';
import type { AnimName, Character } from '../core/types';
import { BLADE_IN_HAND, BLADE_IN_SASH } from './template';

const DEFAULT_FADE = 0.2;
/** Locomotion cycles never play slower or faster than this, so they still read as walking/running. */
const MIN_STRIDE_SCALE = 0.55;
const MAX_STRIDE_SCALE = 2;

/** Ground speed (m/s) each locomotion clip implies at normal playback; 0 when unknown. */
export interface NaturalSpeeds {
  walk: number;
  run: number;
}

/**
 * Playback speed per animation. The stab is slowed so its blade lands ~0.3 s in; `hang` freezes
 * the climb-up clip on its first frame (hands on the hold); the roll is quickened to ~0.9 s.
 */
const TIME_SCALE: Partial<Record<AnimName, number>> = { stab: 0.9, climb: 1.3, hang: 0, roll: 1.6 };

export class AnimatedCharacter implements Character {
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<AnimName, AnimationAction>();
  private current: AnimationAction | null = null;
  private currentName: AnimName = 'idle';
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

  update(dt: number): void {
    this.mixer.update(dt);
  }

  private action(name: AnimName): AnimationAction {
    let action = this.actions.get(name);
    if (!action) {
      action = this.mixer.clipAction(this.clips[name]);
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
