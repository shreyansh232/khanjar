// Chooses where a scene's camera stands. Every setup tries many places around the people in it, likes the ones a
// camera operator would (three-quarter face, eye level, long lens, same side of the line as the shot before), then
// takes the best that really has a clear view of every face. Pure geometry: tested without a browser.
import { MathUtils, Vector3 } from 'three';
import type { Face, Limb } from './performer';
import type { Space } from './space';

/** Height of a head from chin to crown, m: shot sizes are measured in heads. */
const HEAD = 0.24;
/** Room a lens needs around it, m; and the least it can do with when nothing else works. */
const LENS_ROOM = 0.28;
const TIGHT_ROOM = 0.12;
const NEAREST = 0.55;
/** Nobody's arm, leg or back closer to the lens than this, m: it would fill the picture. */
export const ELBOW_ROOM = 0.42;
/** A place on the wrong side of the line between two people is worth this much of one on the right side. */
const CROSSED = 0.25;
/** Below this a view is a compromise, and tighter lens room is tried too. */
const GOOD = 0.3;
/** Someone who does not belong in the picture is in it. */
const INTRUDER = 0.12;
/** The sun reaches a face with nothing over it for this far, m. */
const OPEN_AIR = 5;
/** A lens looking down more steeply than this has the ground behind the face, never the sky. */
const LOOKING_DOWN = -0.16;
/** What a view is still worth with the sun straight behind the face; and with the sky behind it. */
const BACKLIT = 0.5;
const AGAINST_SKY = 0.6;
const UP = new Vector3(0, 1, 0);

export interface Placing {
  readonly pos: Vector3;
  readonly look: Vector3;
  readonly fov: number;
}

export interface Picked extends Placing {
  /** 0..1: how good the setup is; 0 means some face could not be seen at all. */
  readonly score: number;
  /** 0..1: how much can be seen of the face that shows least, whatever else speaks against the view. */
  readonly seen: number;
  /** Which side of the line between the two people it stands on (0: no line to keep). */
  readonly side: number;
  /** 0..1: how much of the light is behind the face instead of on it; what a fill lamp has to make up for. */
  readonly shade: number;
}

/** What stands around the scene and in it. */
export interface Surroundings {
  readonly space: Space;
  /** Everyone who could block a view, by the face they belong to. */
  readonly people: ReadonlyMap<Face, readonly Limb[]>;
  /** The floor they are on: no camera goes under it. */
  readonly floor: number;
  readonly aspect: number;
  /** How far the lens stays from everyone, m; `ELBOW_ROOM` when absent. */
  readonly berth?: number;
  /** Where someone is about to come down, and from where: the lens stays as far from that as from people. */
  readonly fall?: Pick<Limb, 'a' | 'b'>;
  /** Toward the sun; absent when there is none. */
  readonly sun?: Vector3;
  /** Whether there is nothing but sky from a point in a direction; absent under a roof. */
  readonly sky?: (from: Vector3, toward: Vector3) => boolean;
  /** Faces that have no business in this picture. */
  readonly without?: readonly Face[];
}

/** The line two people make, and the side of it earlier shots were taken from (0: free to choose). */
export interface Line { readonly from: Vector3; readonly to: Vector3; readonly side: number }

export interface SingleBrief {
  readonly subject: Face;
  /** How much of the frame's height the head fills. */
  readonly size: number;
  readonly line?: Line;
  /** He wears a helmet with a mail curtain: past three-quarters there is little to see of him but mail. */
  readonly helmet?: boolean;
}

export interface TwoBrief {
  readonly subjects: readonly [Face, Face];
  /** How much of the frame's height a head should fill, on average. */
  readonly size: number;
  readonly line?: Line;
}

interface Candidate extends Placing { readonly prior: number }

/** From the middle of a face to the top of the turban, m; and the letterbox bars, as a share of half the screen's height. */
const CROWN = 0.2;
const BARS = 0.78;
/** The pair sits this far above the middle of the frame, as a share of half its height; not where one of them kneels high over the other. */
const HEADROOM = 0.14;

const LENSES = [[36, 1], [28, 0.95], [46, 0.88]] as const;
const HEIGHTS = [[2, 1], [-10, 0.95], [-24, 0.85], [-40, 0.7], [14, 0.95], [30, 0.8], [48, 0.7], [68, 0.6]] as const;
/** A man on his back is looked at from above: a lens near the floor has his chest and his shawl before his mouth. */
const HEIGHTS_OVER_A_FALLEN_MAN = [[32, 1], [42, 0.95], [24, 0.85], [54, 0.7], [68, 0.5], [14, 0.4], [2, 0.2]] as const;
const SIZES = [[1, 1], [0.78, 0.9], [1.3, 0.85], [0.58, 0.7], [1.7, 0.6]] as const;
const TURNS = 24;
/** Share of the frame kept free for the creep and the hand-held sway. */
const DRIFT = 0.07;
/** How far in the view is checked again, as a share of the camera's distance. */
const CREEP = 0.08;
/** People breathe and shift during a shot: a view passes everyone but its subject with this much to spare, m. */
const SPARE = 0.05;
/** The edge of a head as the lens sees it, from the middle of the face, m; and what a view is worth with all of it covered. */
const RIM = 0.1;
/** Farther round than this, degrees, is behind him. */
const PROFILE = 90;
/** A face that looks up this steeply belongs to a man on his back. */
const TO_THE_SKY = 0.5;
/** What such a view is still worth when the face of the man bending over him is turned away. */
const BENT_OVER = 0.04;
const GRAZED = 0.2;

/** One face, close or medium. */
export function pickSingle(brief: SingleBrief, around: Surroundings): Picked {
  const { subject, size, line, helmet = false } = brief;
  const candidates: Candidate[] = [];
  for (const [fov, lens] of LENSES) {
    for (const [scale, sizing] of SIZES) {
      const distance = HEAD / (2 * size * scale * Math.tan(MathUtils.degToRad(fov / 2)));
      if (distance < NEAREST) continue;
      for (const [height, level] of onHisBack(subject) ? HEIGHTS_OVER_A_FALLEN_MAN : HEIGHTS) {
        for (let i = 0; i < TURNS; i++) {
          const pos = orbit(subject.at, distance, (i / TURNS) * Math.PI * 2, height);
          const prior = lens * sizing * level * facing(subject, pos, helmet) * keepsLine(line, pos);
          candidates.push({ pos, look: leadRoom(subject, pos, fov, around.aspect), fov, prior });
        }
      }
    }
  }
  return best(candidates, [subject], around, line, framed);
}

/** Both faces in one frame. */
export function pickTwo(brief: TwoBrief, around: Surroundings): Picked {
  const { subjects, size, line } = brief;
  const [a, b] = subjects;
  const middle = a.at.clone().add(b.at).multiplyScalar(0.5);
  const fallen = onHisBack(a) || onHisBack(b);
  const headroom = fallen ? 0 : HEADROOM;
  const candidates: Candidate[] = [];
  for (const [fov, lens] of LENSES) {
    for (const [scale, sizing] of SIZES) {
      const distance = HEAD / (2 * size * scale * Math.tan(MathUtils.degToRad(fov / 2)));
      for (const [height, level] of fallen ? HEIGHTS_OVER_A_FALLEN_MAN : HEIGHTS) {
        for (let i = 0; i < TURNS; i++) {
          const pos = orbit(middle, distance, (i / TURNS) * Math.PI * 2, height);
          const faces = facingBoth(a, b, pos);
          const look = middle.clone().addScaledVector(UP, -distance * Math.tan(MathUtils.degToRad(fov / 2)) * headroom);
          candidates.push({ pos, look, fov, prior: lens * sizing * level * faces * keepsLine(line, pos) });
        }
      }
    }
  }
  return best(candidates, subjects, around, line, framedWhole);
}

/** Tries candidates best-first and stops as soon as nothing left could beat the one in hand. */
function best(candidates: Candidate[], subjects: readonly Face[], around: Surroundings, line: Line | undefined, fits: typeof framed): Picked {
  candidates.sort((p, q) => q.prior - p.prior);
  const sunlit = subjects.map((s) => !!around.sun && around.space.clear(s.at, s.at.clone().addScaledVector(around.sun, OPEN_AIR)));
  let chosen: Candidate = candidates[0];
  let score = 0;
  let shade = 0;
  let inView = 0;
  for (const [room, worth] of [[LENS_ROOM, 1], [TIGHT_ROOM, 0.5]] as const) {
    for (const c of candidates) {
      if (c.prior * worth <= score) break;
      if (c.pos.y < around.floor + 0.2 || !subjects.every((s) => fits(s, c, around.aspect, DRIFT))) continue;
      const seen = Math.min(...subjects.map((s) => visibility(s, c.pos, around, SPARE)));
      if (c.prior * worth * seen ** 3 <= score) continue;
      // The camera creeps in during the shot: the view must hold at the end of the move as well.
      const later = Math.min(seen, ...subjects.map((s) => visibility(s, CREPT.copy(c.pos).lerp(c.look, CREEP), around, SPARE)));
      const unlit = Math.max(...subjects.map((s, i) => shadeOn(s, c.pos, around, sunlit[i])));
      const intruded = around.without?.some((f) => pictured(f, c, around.aspect));
      const rim = Math.min(...subjects.map((s) => rimClear(s, c.pos, around.space)));
      const worthHere = c.prior * worth * later ** 3 * (1 - unlit) * (intruded ? INTRUDER : 1) * (GRAZED + (1 - GRAZED) * rim);
      if (worthHere <= score || crowded(c.pos, around) || !around.space.fits(c.pos, room)) continue;
      chosen = c;
      score = worthHere;
      shade = unlit;
      inView = later;
    }
    if (score >= GOOD) break;
  }
  return { pos: chosen.pos, look: chosen.look, fov: chosen.fov, score, seen: inView, side: line ? sideOf(line, chosen.pos) : 0, shade };
}

/**
 * 0..1: how much of a face can be seen from `eye`, tested at its middle, brow, chin and both cheeks. Everyone else must
 * be `spare` out of the way, m.
 */
export function visibility(face: Face, eye: Vector3, around: Surroundings, spare = 0): number {
  const across = new Vector3().crossVectors(face.up, face.dir).normalize();
  const points = [[0, 0], [0, 0.045], [0, -0.055], [0.05, 0], [-0.05, 0]]
    .map(([x, y]) => face.at.clone().addScaledVector(across, x).addScaledVector(face.up, y).addScaledVector(face.dir, 0.02));
  const seen = points.filter((p) => around.space.clear(eye, p) && !blockedByPeople(face, eye, p, around.people, spare));
  return seen.length / points.length;
}

/** 0..1: how much of the rim of a head is clear of the set. A view that skims the edge of a bed loses the face as the camera drifts. */
function rimClear(face: Face, eye: Vector3, space: Space): number {
  const right = new Vector3().subVectors(face.at, eye).cross(UP).setLength(RIM);
  const up = new Vector3().crossVectors(right, new Vector3().subVectors(face.at, eye)).setLength(RIM);
  const rim = [right, up, right.clone().negate(), up.clone().negate()].map((off) => face.at.clone().add(off));
  return rim.filter((p) => space.clear(eye, p)).length / rim.length;
}

/** 0 with the light on the side of the face the lens sees, up to 1 for a black shape against a bright sky. */
export function shadeOn(face: Face, eye: Vector3, { sky, sun }: Surroundings, sunlit: boolean): number {
  const away = new Vector3().subVectors(face.at, eye).normalize();
  const bright = away.y > LOOKING_DOWN && !!sky?.(face.at, away);
  const behind = sun && sunlit ? Math.max(0, away.x * sun.x + away.z * sun.z) / Math.max(1e-6, Math.hypot(sun.x, sun.z) * Math.hypot(away.x, away.z)) : 0;
  return 1 - (1 - (1 - BACKLIT) * behind) * (bright ? AGAINST_SKY : 1);
}

/** Whether any of a head would show, even at the edge. */
function pictured(face: Face, placing: Placing, aspect: number): boolean {
  const { x, y, depth } = project(face.at, placing, aspect);
  return depth > 0 && Math.abs(x) < 1.1 && Math.abs(y) < 1.1;
}

function crowded(eye: Vector3, { people, fall, berth = ELBOW_ROOM }: Surroundings): boolean {
  if (fall && segmentDistance(eye, eye, fall.a, fall.b) < berth) return true;
  return [...people.values()].some((limbs) => limbs.some((l) => segmentDistance(eye, eye, l.a, l.b) < l.radius + berth));
}

function blockedByPeople(face: Face, eye: Vector3, point: Vector3, people: Surroundings['people'], spare: number): boolean {
  for (const [owner, limbs] of people) {
    for (const limb of limbs) {
      if (owner === face && limb.head) continue;
      if (segmentDistance(eye, point, limb.a, limb.b) < limb.radius + (owner === face ? 0 : spare)) return true;
    }
  }
  return false;
}

/**
 * How well a face reads from `eye`: best at three-quarters, fair in profile, nothing from behind; and from about its own
 * height rather than from over the brow, where the turban begins to cover the eyes at some forty degrees.
 */
export function facing(face: Face, eye: Vector3, helmet = false): number {
  const to = TO_EYE.subVectors(eye, face.at).normalize();
  const over = MathUtils.radToDeg(Math.asin(MathUtils.clamp(to.dot(face.up), -1, 1)));
  const angle = MathUtils.radToDeg(face.dir.angleTo(to));
  return (helmet ? pastTheMail(angle) : turned(angle)) * brow(over, onHisBack(face) ? -64 : -45);
}

/** Whether there is more of his cheek and turban to see from `eye` than of his face. */
export const turnedFrom = (face: Face, eye: Vector3): boolean => MathUtils.radToDeg(face.dir.angleTo(TO_EYE.subVectors(eye, face.at))) >= PROFILE;

export const onHisBack = (face: Face): boolean => face.dir.y > TO_THE_SKY;

/** Whoever bends over a man on the floor looks away from any lens that sees that man's face: the picture is the fallen man's. */
function facingBoth(a: Face, b: Face, eye: Vector3): number {
  const [first, second] = onHisBack(b) ? [b, a] : [a, b];
  if (!onHisBack(first)) return Math.sqrt(facing(a, eye) * facing(b, eye));
  return facing(first, eye) * MathUtils.lerp(BENT_OVER, 1, facing(second, eye));
}

function turned(angle: number): number {
  if (angle < 14) return 0.75;
  if (angle < 50) return 1;
  if (angle < 78) return 0.8;
  if (angle < PROFILE) return 0.4;
  return 0.02;
}

/** Between the two sides of a mail curtain, which covers the cheeks. */
function pastTheMail(angle: number): number {
  if (angle < 38) return 1;
  if (angle < 55) return 0.6;
  return 0.05;
}

/** `under`: from farther below than this, degrees, there is only chin to see. A man on his back holds his head up, and shows more. */
function brow(over: number, under: number): number {
  if (over < under) return 0.4;
  if (over < 12) return 1;
  if (over < 25) return 0.8;
  if (over < 38) return 0.35;
  return 0.05;
}

/**
 * A face is framed when it sits inside the safe picture: clear of the edges and the letterbox bars, with `spare` of
 * the frame left over for the camera's own drift.
 */
export function framed(face: Face, placing: Placing, aspect: number, spare = 0): boolean {
  const { x, y, depth } = project(face.at, placing, aspect);
  return depth > 0 && Math.abs(x) < 0.8 - spare && Math.abs(y) < 0.62 - spare;
}

/** Framed, turban and all: in a picture of two people a head cut off by the edge is the first thing one sees. */
function framedWhole(face: Face, placing: Placing, aspect: number, spare = 0): boolean {
  const { x, y } = project(CROWNED.copy(face.at).addScaledVector(face.up, CROWN), placing, aspect);
  return framed(face, placing, aspect, spare) && Math.abs(x) < 1 - spare && Math.abs(y) < BARS - spare;
}

/** Where a point lands in the picture: x and y from -1 to 1, and its distance along the lens. */
export function project(point: Vector3, { pos, look, fov }: Placing, aspect: number): { x: number; y: number; depth: number } {
  const ahead = new Vector3().subVectors(look, pos).normalize();
  const right = new Vector3().crossVectors(ahead, UP).normalize();
  const up = new Vector3().crossVectors(right, ahead);
  const to = new Vector3().subVectors(point, pos);
  const depth = to.dot(ahead);
  const half = Math.max(1e-6, depth) * Math.tan(MathUtils.degToRad(fov / 2));
  return { x: to.dot(right) / (half * aspect), y: to.dot(up) / half, depth };
}

export function sideOf(line: Pick<Line, 'from' | 'to'>, eye: Vector3): number {
  const across = (line.to.x - line.from.x) * (eye.z - line.from.z) - (line.to.z - line.from.z) * (eye.x - line.from.x);
  return Math.sign(across);
}

function keepsLine(line: Line | undefined, eye: Vector3): number {
  return !line || line.side === 0 || sideOf(line, eye) === line.side ? 1 : CROSSED;
}

/** The point `distance` from `center`, `turn` radians round and `height` degrees up. */
function orbit(center: Vector3, distance: number, turn: number, height: number): Vector3 {
  const up = MathUtils.degToRad(height);
  const flat = Math.cos(up) * distance;
  return new Vector3(center.x + Math.sin(turn) * flat, center.y + Math.sin(up) * distance, center.z + Math.cos(turn) * flat);
}

/** Aims so the face sits a little high in the frame with open space ahead of its gaze. */
function leadRoom(face: Face, eye: Vector3, fov: number, aspect: number): Vector3 {
  const ahead = new Vector3().subVectors(face.at, eye);
  const half = ahead.length() * Math.tan(MathUtils.degToRad(fov / 2));
  const right = ahead.normalize().cross(UP).normalize();
  const gaze = Math.sign(right.dot(face.dir)) || 1;
  return face.at.clone().addScaledVector(right, gaze * half * aspect * 0.2).addScaledVector(UP, -half * 0.06);
}

/** Shortest distance between the segments p1→q1 and p2→q2. */
export function segmentDistance(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3): number {
  D1.subVectors(q1, p1);
  D2.subVectors(q2, p2);
  R.subVectors(p1, p2);
  const a = D1.lengthSq(), e = D2.lengthSq(), f = D2.dot(R), c = D1.dot(R), b = D1.dot(D2);
  const denominator = a * e - b * b;
  let s = denominator > 1e-9 ? MathUtils.clamp((b * f - c * e) / denominator, 0, 1) : 0;
  const t = e > 1e-9 ? MathUtils.clamp((b * s + f) / e, 0, 1) : 0;
  s = a > 1e-9 ? MathUtils.clamp((b * t - c) / a, 0, 1) : 0;
  return R.copy(p1).addScaledVector(D1, s).distanceTo(TO_EYE.copy(p2).addScaledVector(D2, t));
}

const CREPT = new Vector3();
const CROWNED = new Vector3();
const D1 = new Vector3();
const D2 = new Vector3();
const R = new Vector3();
const TO_EYE = new Vector3();
