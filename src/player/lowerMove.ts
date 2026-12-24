// Lowering himself over a roof's edge, back first. Arms reach the parapet only from low down, so he stoops: one foot up on
// it, both hands down beside that foot, and only then does the other leg go over and find the wall. His weight always rests
// on something.
import { Vector3 } from 'three';
import { bodyOutOf, CLIMBER } from '../world/ledgeRows';
import { facePoint, type LedgeFace, uOf } from '../world/ledges';
import { type Bend, leanedShoulder, STANCE } from './climbPose';
import type { Frame, Move } from './ledgeMoves';
import { PARAPET_GRIP, ramp, ROOF_INSET } from './ledgePath';
import { type Hand, RIG, outAt, withinReach, wristTarget } from './ledgePose';

/** Moments of the move, as fractions of it. */
const LOWER = {
  /** Up to here he takes a last step to the edge, turning. */
  stepped: 0.26,
  /** His left foot finds its place on the roof, then the right one goes up onto the parapet. */
  left: [0.17, 0.27],
  right: [0.26, 0.38],
  /** He stoops until his hands have the parapet. */
  stoop: [0.26, 0.43],
  /** His left leg goes up, over the parapet and down to the wall. */
  legOver: [0.44, 0.52, 0.61],
  /** Then the right foot may leave the parapet for the wall; the left goes on down it with him, up to here. */
  rightOff: 0.61,
  leftOff: 0.92,
  /** His arms let him down, and he hangs straight again. */
  sinks: 0.56,
  straight: 0.85,
} as const;

/** Stooped over the parapet: his trunk leans this far, radians, and his hips are this much lower than standing, m. */
const STOOP = { lean: 1.38, sink: 0.43 } as const;
/** His right foot stands this far beside the middle of his hands, m. */
const ASIDE = 0.12;
/** The left stands on the roof close to the parapet and clears it by so much; it finds the wall this far below the roof and off the stone, and goes down it so much farther, m. */
const NEAR_EDGE = -0.36;
const CLEARS = 0.14;
const FINDS = { below: 0.3, out: 0.17, slides: 0.8 } as const;

/** Back over the parapet into a hang, from where he stood on the roof. */
export function lowerFrame(face: LedgeFace, m: Move): Frame {
  const { t, to } = m;
  const u = to.bodyU;
  const row = face.rows[to.bodyRow];
  // From where he stood to the edge, then out over it and down.
  const out = -ROOF_INSET + (bodyOutOf(row) + ROOF_INSET) * ramp(t, 0.15, LOWER.sinks);
  const y = face.top + (row.feet - face.top) * ramp(t, LOWER.sinks, 1);
  const from = 1 - ramp(t, 0, LOWER.stepped);
  const feet = at(face, u + (uOf(face, m.fromPos) - u) * from, y, out + (outAt(face, m.fromPos) + ROOF_INSET) * from).add(m.carry);

  const stoops = ramp(t, ...LOWER.stoop) * (1 - ramp(t, LOWER.sinks, LOWER.straight));
  const bend: Bend = { lean: STANCE.lean + (STOOP.lean - STANCE.lean) * stoops, sink: STOOP.sink * stoops };
  const share = { footL: ramp(t, ...LOWER.left), footR: ramp(t, ...LOWER.right) };
  return {
    feet, bend, share, wrists: hands(face, m, feet, bend), soles: soles(face, u, t),
    anim: t < LOWER.legOver[0] ? 'idle' : 'hang', pin: t < LOWER.stoop[0] ? 'none' : 'all', finished: false,
  };
}

/** Down onto the parapet, and from there to the holds he will hang by. */
function hands(face: LedgeFace, { t, to }: Move, feet: Vector3, bend: Bend): Record<Hand, Vector3> {
  const hanging = ramp(t, 0.75, 1);
  const half = CLIMBER.handSpacing / 2;
  const wrist = (hand: Hand): Vector3 => {
    const grip = at(face, to.bodyU + (hand === 'L' ? -half : half), face.top + PARAPET_GRIP.rise, PARAPET_GRIP.out);
    return withinReach(grip.lerp(wristTarget(face, to.grips[hand]), hanging), leanedShoulder(face, feet, uOf(face, feet), hand, bend));
  };
  return { L: wrist('L'), R: wrist('R') };
}

/** Where his ankles are while they do not yet look for holds by themselves. */
function soles(face: LedgeFace, u: number, t: number): Frame['soles'] {
  const top = face.top + PARAPET_GRIP.rise + RIG.ankle;
  const right = t < LOWER.rightOff ? at(face, u + ASIDE, top, PARAPET_GRIP.out) : undefined;
  const [lifts, high, down] = LOWER.legOver;
  if (t > LOWER.leftOff) return {};
  const stood = at(face, u - ASIDE, face.top + RIG.ankle, NEAR_EDGE);
  const over = at(face, u - ASIDE, top + CLEARS, PARAPET_GRIP.out);
  if (t < high) return { L: stood.lerp(over, ramp(t, lifts, high)), R: right };
  // Out past the parapet before it goes down.
  const out = PARAPET_GRIP.out + (FINDS.out - PARAPET_GRIP.out) * ramp(t, high - 0.03, down - 0.04);
  const y = top + CLEARS + (face.top - FINDS.below - top - CLEARS) * ramp(t, high, down) - FINDS.slides * ramp(t, down + 0.02, LOWER.leftOff);
  return { L: at(face, u - ASIDE, y, out), R: right };
}

function at(face: LedgeFace, u: number, y: number, out: number): Vector3 {
  const p = facePoint(face, u, y, out);
  return new Vector3(p.x, p.y, p.z);
}
