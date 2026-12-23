// Scripted melee moves for the player's body: strikes (footwork that brings him to blade's length as the blow
// lands), the held block, the dodge roll and being driven back. Each is a PlayerAction; the combat system decides
// when to start them.
import type { Vector3 } from 'three';
import type { ActionStep, AnimName, PlayerAction } from '../core/types';

/** The front foot is down this long before the blade arrives, s. */
const PLANTED_BEFORE = 0.03;
/** Fastest he gives ground to a man who is too close to cut, m/s. */
const BACK_STEP = 2.5;

export interface StrikeSpec {
  anim: AnimName;
  /** Blade contact, s from the start of the swing; `onHit` fires then. */
  hitAt: number;
  duration: number;
  /** Facing to hold (re-read each frame so the strike tracks a moving target until it lands). */
  face: () => number;
  /** Metres still to cover to be at blade's length (negative: too close); re-read each frame. */
  gap: () => number;
  /** Fastest step of the swing, m/s. */
  stepSpeed: number;
  /** Runs in this long at `runSpeed` before the swing starts, s. */
  runIn?: number;
  runSpeed?: number;
  /** The point on his body that a cut is meant for, or null when there is nobody. */
  mark?: () => Vector3 | null;
  onHit: () => void;
}

/** The sword arm is drawn to the mark over the last `rise` s before contact, stays `hold` s and lets go over `fall` s. */
const DRAWN = { rise: 0.08, hold: 0.05, fall: 0.18 } as const;

/** How much the blade is drawn to its mark `since` s after contact (negative: before). */
export function drawnToMark(since: number): number {
  const k = since < 0 ? 1 + since / DRAWN.rise : 1 - (since - DRAWN.hold) / DRAWN.fall;
  const t = Math.min(1, Math.max(0, k));
  return t * t * (3 - 2 * t);
}

/** A strike: turns onto the target, steps to blade's length by contact, lands the blow, then recovers in place. */
export function strike(spec: StrikeSpec): PlayerAction {
  const { runIn = 0, runSpeed = 0 } = spec;
  let time = -runIn;
  let face = spec.face();
  let pending: (() => void) | null = spec.onHit;
  return {
    update(dt) {
      time += dt;
      if (pending) face = spec.face();
      if (pending && time >= spec.hitAt) {
        pending();
        pending = null;
      }
      const running = time < 0;
      const speed = running ? runSpeed : pending ? stepSpeed(spec.gap(), spec.hitAt - time, spec.stepSpeed) : 0;
      const weight = drawnToMark(time - spec.hitAt);
      const at = weight > 0 ? spec.mark?.() : null;
      const blade = at ? { at, weight } : undefined;
      return { position: null, drive: along(face, speed), face, anim: running ? 'run' : spec.anim, blade, done: time >= spec.duration };
    },
  };
}

/** Speed that covers `gap` just before the blade arrives, `left` s from now. */
export function stepSpeed(gap: number, left: number, most: number): number {
  return Math.min(most, Math.max(-BACK_STEP, gap / Math.max(left - PLANTED_BEFORE, 1 / 60)));
}

/** Holds the block while `held()` is true, turning to face `face()` when it has a value. */
export function block(held: () => boolean, face: () => number | undefined): PlayerAction {
  return {
    update() {
      return { position: null, face: face(), anim: 'block', done: !held() };
    },
  };
}

/** A quick roll along `yaw`. */
export function dodge(yaw: number, speed: number, duration: number): PlayerAction {
  let time = 0;
  return {
    update(dt): ActionStep {
      time += dt;
      return { position: null, drive: along(yaw, speed), face: yaw, anim: 'dodge', done: time >= duration };
    },
  };
}

/** Driven back `metres` along `yaw` by a blow, hardest at first, while `anim` plays. */
export function driven(anim: AnimName, yaw: number, metres: number, duration: number): PlayerAction {
  let time = 0;
  return {
    update(dt): ActionStep {
      time += dt;
      return { position: null, drive: along(yaw, easedSpeed(metres, time, duration)), anim, done: time >= duration };
    },
  };
}

/** Speed at `time` of a slide that covers `metres` in `duration` s and dies away evenly. */
export function easedSpeed(metres: number, time: number, duration: number): number {
  return ((2 * metres) / duration) * Math.max(0, 1 - time / duration);
}

function along(yaw: number, speed: number): { x: number; z: number } {
  return { x: Math.sin(yaw) * speed, z: Math.cos(yaw) * speed };
}
