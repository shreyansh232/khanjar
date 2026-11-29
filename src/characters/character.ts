// One animated character: a cloned rig plus an AnimationMixer with crossfading actions.
import { AnimationAction, AnimationClip, AnimationMixer, LoopOnce, LoopRepeat, Object3D } from 'three';
import type { AnimName, Character } from '../core/types';
import { BLADE_IN_HAND, BLADE_IN_SASH } from './template';

const DEFAULT_FADE = 0.2;

/** Playback speed per animation. The stab is slowed so its blade lands ~0.3 s in. */
const TIME_SCALE: Partial<Record<AnimName, number>> = { stab: 0.9, climb: 0.8 };

export class AnimatedCharacter implements Character {
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<AnimName, AnimationAction>();
  private current: AnimationAction | null = null;
  private readonly bladeInHand: Object3D | undefined;
  private readonly bladeInSash: Object3D | undefined;

  constructor(readonly root: Object3D, private readonly clips: Readonly<Record<AnimName, AnimationClip>>) {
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
    this.showBlade(name === 'stab');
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
