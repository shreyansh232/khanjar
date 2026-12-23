// Pure motion feel: how fast the body can turn and speed up, where its momentum carries it, how a run builds into a
// sprint, and the foot he plants to turn back. Gives running weight: arcs and plants instead of instant strafing.
import { MOVE, type Vec2, wrapAngle } from './locomotion';

/** Turn rate (rad/s) at ground speed `speed`: quick on the spot, wide arcs when running. */
export function turnRateAt(speed: number): number {
  const t = Math.min(1, speed / MOVE.runSpeed);
  return MOVE.turnRate + (MOVE.runTurnRate - MOVE.turnRate) * t;
}

/**
 * Direction the body actually travels: along its facing once it is moving fast, so turns curve;
 * along the input when slow or when asked to reverse (a quick turn-around).
 */
export function travelDirection(facingYaw: number, input: Vec2, speed: number): Vec2 {
  const wanted = Math.atan2(input.x, input.z);
  const reversing = Math.abs(wrapAngle(wanted - facingYaw)) > (3 * Math.PI) / 4;
  if (speed < MOVE.walkSpeed * 1.2 || reversing) return input;
  return { x: Math.sin(facingYaw), z: Math.cos(facingYaw) };
}

/** What his legs can give at ground speed `speed` on the way to `top`, m/s²: a hard first push, little left near the top. */
export function driveAccel(speed: number, top: number): number {
  return MOVE.accel * (1 - MOVE.accelFade * Math.min(1, speed / Math.max(top, 0.1)));
}

/** Share of his speed he runs at while his body faces `off` radians away from where he wants to go. */
export function turnFirst(off: number): number {
  const t = Math.min(1, Math.max(0, (off - MOVE.turnFirstFrom) / (MOVE.turnFirstAt - MOVE.turnFirstFrom)));
  return 1 + (MOVE.turnFirst - 1) * t;
}

/** What carries over from one stride to the next: the run-up to a sprint, and a foot planted to turn back. */
export class Momentum {
  private straight = 0;
  private planted = false;

  /** Top speed of a run right now: a jog, or as much of a sprint as he has built up by running straight. */
  runSpeed(dt: number, running: boolean, speed: number, turning: number): number {
    const steady = running && speed > MOVE.runSpeed * 0.85 && Math.abs(turning) < MOVE.sprintTurn;
    this.straight = steady ? this.straight + dt : Math.max(0, this.straight - dt * 4);
    const built = Math.min(1, Math.max(0, (this.straight - MOVE.sprintAfter) / MOVE.sprintBuild));
    return MOVE.runSpeed + (MOVE.sprintSpeed - MOVE.runSpeed) * built;
  }

  /** True while he brakes on a planted foot because `input` points back against his run. */
  plants(velocity: Vec2, input: Vec2): boolean {
    const speed = Math.hypot(velocity.x, velocity.z);
    const against = (input.x !== 0 || input.z !== 0)
      && Math.abs(wrapAngle(Math.atan2(input.x, input.z) - Math.atan2(velocity.x, velocity.z))) > MOVE.plantAngle;
    if (!against || speed < MOVE.walkSpeed * 0.8) this.planted = false;
    else if (speed > MOVE.plantSpeed) this.planted = true;
    if (this.planted) this.straight = 0;
    return this.planted;
  }
}
