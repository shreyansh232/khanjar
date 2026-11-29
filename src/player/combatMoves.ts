// Scripted melee moves for the player's body: strikes (with a lunge to close the gap), the held block,
// the dodge roll and the flinch. Each is a PlayerAction; the combat system decides when to start them.
import type { ActionStep, AnimName, PlayerAction } from '../core/types';

export interface StrikeSpec {
  anim: AnimName;
  /** Blade contact, s from the start; `onHit` fires then. */
  hitAt: number;
  duration: number;
  /** Facing to hold (re-read each frame so the strike tracks a moving target). */
  face: () => number;
  /** Forward speed until contact, m/s (0: strike in place). */
  lunge: number;
  onHit: () => void;
}

/** A strike: turns onto the target, lunges until contact, lands the blow, then recovers in place. */
export function strike(spec: StrikeSpec): PlayerAction {
  let time = 0;
  let pending: (() => void) | null = spec.onHit;
  return {
    update(dt) {
      time += dt;
      if (pending && time >= spec.hitAt) {
        pending();
        pending = null;
      }
      const face = spec.face();
      const lunging = time < spec.hitAt && spec.lunge > 0;
      const drive = lunging ? along(face, spec.lunge) : undefined;
      return { position: null, drive, face, anim: spec.anim, done: time >= spec.duration };
    },
  };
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
  return timed('dodge', duration, along(yaw, speed), yaw);
}

/** Rocked by a blow: pushed back along `pushYaw` while the flinch plays. */
export function flinch(anim: AnimName, pushYaw: number, speed: number, duration: number): PlayerAction {
  return timed(anim, duration, along(pushYaw, speed));
}

function timed(anim: AnimName, duration: number, drive: { x: number; z: number }, face?: number): PlayerAction {
  let time = 0;
  return {
    update(dt): ActionStep {
      time += dt;
      return { position: null, drive, face, anim, done: time >= duration };
    },
  };
}

function along(yaw: number, speed: number): { x: number; z: number } {
  return { x: Math.sin(yaw) * speed, z: Math.cos(yaw) * speed };
}
