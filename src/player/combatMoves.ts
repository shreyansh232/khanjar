// Scripted melee moves for the player's body: strikes (footwork that brings him to blade's length as the blow
// lands), the held block, the dodge roll and being driven back. Each is a PlayerAction; the combat system decides
// when to start them.
import type { Vector3 } from 'three';
import type { ActionStep, AnimName, PlayerAction } from '../core/types';

/** The front foot is down this long before the blade arrives, s. */
const PLANTED_BEFORE = 0.03;
/** A step shorter than this is none to throw himself into, m. */
export const LONG_STEP = 0.25;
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
  /** The point of the man in front of him that the blade is to cross, while there is one. */
  cutsAt?: () => Vector3;
  onHit: () => void;
}

/** A cut turns onto its man over the last `rise` s before contact, stays `hold` s and lets go over `fall` s. */
const AIM = { rise: 0.08, hold: 0.05, fall: 0.18 } as const;

/** How much a cut is turned onto its man `since` s after contact (negative: before). */
export function aimedAt(since: number): number {
  const k = since < 0 ? 1 + since / AIM.rise : 1 - (since - AIM.hold) / AIM.fall;
  const t = Math.min(1, Math.max(0, k));
  return t * t * (3 - 2 * t);
}

/** A strike: turns onto the target, steps to blade's length by contact, lands the blow, then recovers in place. */
export function strike(spec: StrikeSpec): PlayerAction {
  const { runIn = 0, runSpeed = 0 } = spec;
  let time = -runIn;
  let face = spec.face();
  let pending: (() => void) | null = spec.onHit;
  const lunges = spec.gap() > LONG_STEP;
  /** Followed until the blade lands; then the blade stays on the spot it was going for. */
  let at: Vector3 | undefined;
  return {
    update(dt) {
      time += dt;
      if (pending) {
        face = spec.face();
        at = spec.cutsAt?.();
      }
      if (pending && time >= spec.hitAt) {
        pending();
        pending = null;
      }
      const running = time < 0;
      const speed = running ? runSpeed : pending ? stepSpeed(spec.gap(), spec.hitAt - time, spec.stepSpeed) : 0;
      const weight = aimedAt(time - spec.hitAt);
      const cut = at && weight > 0 ? { at, weight } : undefined;
      const lunge = lunges && pending ? { ...stillToGo(spec.gap() - speed * dt, spec.hitAt - time), into: spec.anim } : undefined;
      return { position: null, drive: along(face, speed), face, anim: running ? 'run' : spec.anim, cut, lunge, done: time >= spec.duration };
    },
  };
}

/** Speed that covers `gap` just before the blade arrives, `left` s from now. */
export function stepSpeed(gap: number, left: number, most: number): number {
  return Math.min(most, Math.max(-BACK_STEP, gap / Math.max(left - PLANTED_BEFORE, 1 / 60)));
}

/** What is left of a step into a blow that lands in `left` s: `gap` m, and the time until the front foot has to be down. */
export function stillToGo(gap: number, left: number): { metres: number; left: number } {
  return { metres: Math.max(0, gap), left: left - PLANTED_BEFORE };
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
