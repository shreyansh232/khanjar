// The moves a climber makes between holds, as pure frames: where the body and wrists are at progress t.
// An upward reach and a step sideways are played from clips (reachUp.ts, shimmy.ts), and so is a reach down
// (reachUp.ts); a reach onto the chhajja moves one hand then the other; the mantle pulls over the parapet, and lowering goes the other way (lowerMove.ts); a leap crosses a gap in a
// row; a wrap goes round a corner.
import { Vector3 } from 'three';
import { events } from '../core/events';
import type { AnimName, LimbTargets } from '../core/types';
import { CLIMBER } from '../world/ledgeRows';
import { type LedgeFace, facePoint, uOf } from '../world/ledges';
import { type Bend, leanedShoulder } from './climbPose';
import { bodyPath, mantlePath, PARAPET_GRIP, ramp, smooth } from './ledgePath';
import { lowerFrame } from './lowerMove';
import { reachDownFrame, reachUpFrame } from './reachUp';
import { shimmyFrame } from './shimmy';
import { type Hand, type Pose, bodyPoint, withinReach, wristTarget } from './ledgePose';

export type MoveKind = 'catch' | 'reach' | 'reachUp' | 'shimmy' | 'mantle' | 'lower' | 'leap' | 'wrap';

export interface Move {
  kind: MoveKind;
  to: Pose;
  lead: Hand;
  t: number;
  duration: number;
  /** How fast `t` runs against the clock, and which way: a step sideways can be taken back. */
  rate: number;
  /** A step sideways: where his ankles set out from and where they will stand. */
  soles?: { from: Record<Hand, Vector3>; to: Record<Hand, Vector3> };
  fromPos: Vector3;
  fromHands: Record<Hand, Vector3>;
  /** The body passes the chhajja's level, so it goes round the lip. */
  cross: boolean;
  /** Hands that have closed on their new grip during this move (for grip sounds). */
  gripped: Set<Hand>;
  /** How far he still is from this move's own path, having come into it out of another, m. */
  carry: Vector3;
  /** How far and which way the body swings out at mid-move: clear of a balcony, or of a building's corner, m. */
  swing: Vector3;
}

/**
 * Which limbs the IK pins: everything, the hands only (feet free), nothing (the stance settles on its own), or what a
 * clip climb's `share` names, with the body left as the clip has it.
 */
export type Pin = 'all' | 'hands' | 'none' | 'legs-follow' | 'clip';

export interface Frame {
  feet: Vector3;
  wrists: Record<Hand, Vector3>;
  anim: AnimName;
  /** The moment of the clip to show, s, for a move played by its clip; the clip runs by itself when absent. */
  clipTime?: number;
  pin: Pin;
  /** Where his ankles are when they are on something else than a hold, or on their way there. */
  soles?: Partial<Record<Hand, Vector3>>;
  /** How far each limb belongs to its place yet; altogether, when left out. */
  share?: LimbTargets['share'];
  /** How he bends, when not as a climber hangs. */
  bend?: Bend;
  /** The move is over (mantled onto the roof). */
  finished: boolean;
}

/** How far the body sags on its arms at the start of an upward reach, m. */
const PULL_SAG = 0.07;
const HANDS: readonly Hand[] = ['L', 'R'];
const NORMAL = new Vector3();

/** Once the body is over the parapet the soles, then the hands, stop being pinned. */
const OVER = { feet: 0.5, hands: 0.75 } as const;

export function frameOf(face: LedgeFace, m: Move): Frame {
  switch (m.kind) {
    case 'mantle': return mantleFrame(face, m);
    case 'lower': return lowerFrame(face, m);
    case 'leap': return leapFrame(face, m);
    case 'reachUp': return reachUpFrame(face, m);
    case 'shimmy': return shimmyFrame(face, m);
    default: return reachFrame(face, m);
  }
}

function reachFrame(face: LedgeFace, m: Move): Frame {
  const toFeet = bodyPoint(face, m.to);
  const feet = bodyPath(face, m.fromPos, toFeet, m.t, m.cross).addScaledVector(m.swing, Math.sin(Math.PI * m.t)).add(m.carry);
  // A catch is a jump: up and over, then the arms take the weight with a small dip.
  if (m.kind === 'catch') feet.y += 0.18 * Math.sin(Math.PI * m.t) - 0.05 * Math.sin(Math.PI * ramp(m.t, 0.75, 1));
  // A pull: the body sags on the arms as the reach starts, then drives up past the hold.
  if (m.kind === 'reach' && toFeet.y > m.fromPos.y) feet.y -= PULL_SAG * Math.sin(Math.PI * Math.min(1, m.t * 1.3));
  if (m.kind === 'reach' && !m.cross && toFeet.y < m.fromPos.y) return reachDownFrame(face, m);
  const wrists = handPath(face, m, feet);
  const anim: AnimName = m.kind === 'catch' && m.t < 0.5 ? 'jump' : 'hang';
  return { feet, wrists, anim, pin: 'all', finished: false };
}

/** Each wrist travels from where it was to its new grip, lifting off the ledge mid-reach, never beyond arm's length. */
function handPath(face: LedgeFace, m: Move, feet: Vector3): Record<Hand, Vector3> {
  const result = {} as Record<Hand, Vector3>;
  const normal = NORMAL.set(face.normal.x, 0, face.normal.z);
  for (const hand of HANDS) {
    const k = handProgress(m, hand);
    const lift = m.kind === 'catch' ? 0 : Math.sin(Math.PI * k) * 0.1;
    const wrist = m.fromHands[hand].clone().lerp(wristTarget(face, m.to.grips[hand]), k).addScaledVector(normal, lift);
    result[hand] = withinReach(wrist, leanedShoulder(face, feet, uOf(face, feet), hand));
    if (k >= 1 && !m.gripped.has(hand)) {
      m.gripped.add(hand);
      events.emit('grip', { at: result[hand].clone(), hand });
    }
  }
  return result;
}

function handProgress(m: Move, hand: Hand): number {
  if (m.kind === 'catch') return ramp(m.t, hand === 'L' ? 0 : 0.08, hand === 'L' ? 0.45 : 0.55);
  if (m.kind === 'leap') return ramp(m.t, 0.45, 0.85);
  if (m.kind === 'wrap') return ramp(m.t, hand === m.lead ? 0.1 : 0.35, hand === m.lead ? 0.65 : 0.9);
  return hand === m.lead ? ramp(m.t, 0, 0.55) : ramp(m.t, 0.45, 1);
}

/** A leap along the row: the body arcs out from the wall and across, the legs tucked, the hands stretching ahead. */
function leapFrame(face: LedgeFace, m: Move): Frame {
  const toFeet = bodyPoint(face, m.to);
  const feet = m.fromPos.clone().lerp(toFeet, smooth(m.t)).add(m.carry);
  const swing = Math.sin(Math.PI * m.t);
  feet.addScaledVector(m.swing, swing).y += 0.35 * swing;
  const wrists = handPath(face, m, feet);
  return { feet, wrists, anim: m.t < 0.7 ? 'jump' : 'hang', pin: 'legs-follow', finished: false };
}

/** Up over the parapet, from a hang onto the roof. */
function mantleFrame(face: LedgeFace, m: Move): Frame {
  const { t, to: { bodyU: u } } = m;
  const feet = mantlePath(face, u, t).add(m.carry);
  const half = CLIMBER.handSpacing / 2;
  const top = face.top + PARAPET_GRIP.rise;
  const settle = ramp(t, 0, 0.25);
  const wrists = {} as Record<Hand, Vector3>;
  HANDS.forEach((hand, i) => {
    const grip = facePoint(face, u + (i === 0 ? -half : half), top, PARAPET_GRIP.out);
    const target = m.fromHands[hand].clone().lerp(new Vector3(grip.x, grip.y, grip.z), settle);
    wrists[hand] = withinReach(target, leanedShoulder(face, feet, uOf(face, feet), hand));
  });
  const pin: Pin = t < OVER.feet ? 'all' : t < OVER.hands ? 'hands' : 'none';
  const anim: AnimName = t < OVER.feet ? 'hang' : 'idle';
  return { feet, wrists, anim, pin, finished: t >= 1 };
}

export function wristsHanging(face: LedgeFace, pose: Pose): Record<Hand, Vector3> {
  return { L: wristTarget(face, pose.grips.L), R: wristTarget(face, pose.grips.R) };
}

export function newMove(kind: MoveKind, to: Pose, lead: Hand, duration: number, from: Vector3, hands: Record<Hand, Vector3>): Move {
  if (kind === 'mantle') events.emit('mantle', { at: from.clone() });
  return {
    kind, to, lead, duration, t: 0, rate: 1, cross: false, gripped: new Set(), carry: new Vector3(), swing: new Vector3(),
    fromPos: from.clone(), fromHands: { L: hands.L.clone(), R: hands.R.clone() },
  };
}
