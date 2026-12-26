// Up over the parapet and onto the roof, and the same way backwards to let himself down again. The clips have his pose,
// and climbClips.ts when each hand and foot moves, where it holds and how his root goes (tools/clips/top.py). This puts
// all that on the face he hangs from.
import { Vector3 } from 'three';
import { MANTLE } from '../characters/motion/climbClips';
import { events } from '../core/events';
import { bodyOutOf } from '../world/ledgeRows';
import { facePoint, type LedgeFace } from '../world/ledges';
import type { Frame, Move } from './ledgeMoves';
import { ramp, ROOF_INSET } from './ledgePath';
import { type Hand, wristTarget } from './ledgePose';
import { EASE, holdShare, riseAt } from './reachUp';

const HANDS: readonly Hand[] = ['L', 'R'];
/** He is off the wall altogether from here on: the parapet and the roof are all there is to hold. */
const OFF_THE_WALL = Math.max(MANTLE.offWall.L, MANTLE.offWall.R);
/** Lowering, this share of the move takes him from where he stood to where the way over the top ends. */
const STEPPED = 0.26;
/** 0 before `at`, 1 from it, eased over the share of the clip just before. */
const landed = (t: number, at: number): number => ramp(t, at - EASE, at);

export function mantleFrame(face: LedgeFace, m: Move): Frame {
  const over = overTheTop(face, m, m.t, m.fromHands);
  for (const hand of HANDS) {
    if (m.t >= MANTLE.hands[hand][1] && !m.gripped.has(hand)) {
      m.gripped.add(hand);
      events.emit('grip', { at: over.wrists[hand].clone(), hand });
    }
  }
  return { ...over, anim: 'mantle', clipTime: m.t * MANTLE.duration, finished: m.t >= 1 };
}

/** Back over the parapet into a hang, from wherever near the edge he stood: the mantle backwards. */
export function lowerFrame(face: LedgeFace, m: Move): Frame {
  const hung = { L: wristTarget(face, m.to.grips.L), R: wristTarget(face, m.to.grips.R) };
  const over = overTheTop(face, m, 1 - m.t, hung);
  const there = ramp(m.t, 0, STEPPED);
  const spot = facePoint(face, m.to.bodyU, face.top, -ROOF_INSET);
  over.feet.addScaledVector(new Vector3().copy(m.fromPos).sub(spot), 1 - there);
  // His feet take their places on the roof only as he gets to them.
  const share = { ...over.share, footL: over.share.footL * there, footR: over.share.footR * there };
  return { ...over, share, anim: 'lowerOver', clipTime: m.t * MANTLE.duration, finished: false };
}

/** Where everything is at share `t` of the way up and over, from the hang with his wrists at `hung`. */
function overTheTop(face: LedgeFace, m: Move, t: number, hung: Record<Hand, Vector3>) {
  const row = face.rows[m.to.bodyRow];
  const out = bodyOutOf(row);
  // A place of the clip's: to his left, over the roof and toward the wall from where he hung. `along` runs to his right.
  const at = ([left, over, ahead]: readonly [number, number, number]): Vector3 => {
    const p = facePoint(face, m.to.bodyU - left, face.top + over, out - ahead);
    return new Vector3(p.x, p.y, p.z);
  };
  const rise = riseAt(MANTLE.rise, t) * (face.top - row.feet);
  const feet = at([0, row.feet - face.top + rise, riseAt(MANTLE.travel, t) * (out + ROOF_INSET)]).add(m.carry);
  const wrists = {} as Record<Hand, Vector3>;
  const soles: Partial<Record<Hand, Vector3>> = {};
  const share = { handL: 0, handR: 0, footL: 0, footR: 0 };
  for (const hand of HANDS) {
    const [off, on, gone] = MANTLE.hands[hand];
    // On the ledge he hangs from, or on the parapet; halfway between, its share is nothing and it changes its hold.
    wrists[hand] = t < (off + on) / 2 ? hung[hand].clone() : at(MANTLE.holds[`hand${hand}`]);
    share[`hand${hand}`] = t < gone ? holdShare([[off, on]], t) : 1 - ramp(t, gone, gone + EASE);
    const leaves = MANTLE.offWall[hand];
    const lands = MANTLE.lands[hand];
    if (t < leaves) {
      share[`foot${hand}`] = holdShare(MANTLE.steps[hand], t) * (1 - ramp(t, leaves - EASE, leaves));
    } else if (t > lands - EASE) {
      soles[hand] = at(MANTLE.holds[`foot${hand}`]);
      share[`foot${hand}`] = landed(t, lands);
    }
  }
  // The right foot stands on the parapet while the left one swings over.
  const [on, off] = MANTLE.onParapet;
  if (t > on - EASE && t < off + EASE) {
    soles.R = at(MANTLE.holds.perch);
    share.footR = landed(t, on) * (1 - ramp(t, off, off + EASE));
  }
  const pin = t < OFF_THE_WALL ? ('clip' as const) : ('over' as const);
  return { feet, wrists, soles, share, pin };
}
