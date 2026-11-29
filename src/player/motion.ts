// Pure motion feel: how fast the body can turn at a given speed, where its momentum carries it,
// and how far it leans into a turn. Gives running weight: arcs instead of instant strafing.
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

/** Sideways lean (radians, + leans right) from the turning rate and speed, smoothed toward by the caller. */
export function bankFor(turnRate: number, speed: number): number {
  const lean = -turnRate * speed * MOVE.bankPerTurnSpeed;
  return Math.max(-MOVE.maxBank, Math.min(MOVE.maxBank, lean));
}
