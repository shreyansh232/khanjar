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
/** Until this share of it he only walks there and turns, upright. */
const TURNED = 0.16;
/** His feet take their places on the roof and the parapet as he steps into the stride, shares of the way back. */
const PLACED = [0.04, 0.14] as const;
/** Going up, the clip runs this much faster than the move at its start and as much slower at its end. */
const HURRY = 0.3;
/**
 * How far a foot has taken its place on top, landing there at `at`. Not before the wall has let both go: held while the
 * wall is still his, a knee going over the edge is pushed out of stone it is only passing above, and snaps.
 */
const landed = (t: number, at: number): number => ramp(t, Math.max(at - EASE, OFF_THE_WALL), at);

export function mantleFrame(face: LedgeFace, m: Move): Frame {
  // The pull is quicker than the clip and the last steps slower: he is wanted on the roof.
  const t = m.t * (1 + HURRY * (1 - m.t));
  const over = overTheTop(face, m, t, m.fromHands);
  for (const hand of HANDS) {
    if (t >= MANTLE.hands[hand][1] && !m.gripped.has(hand)) {
      m.gripped.add(hand);
      events.emit('grip', { at: over.wrists[hand].clone(), hand });
    }
  }
  return { ...over, anim: 'mantle', clipTime: t * MANTLE.duration, finished: m.t >= 1 };
}

/** Back over the parapet into a hang, from wherever near the edge he stood: the mantle backwards. */
export function lowerFrame(face: LedgeFace, m: Move): Frame {
  const hung = { L: wristTarget(face, m.to.grips.L), R: wristTarget(face, m.to.grips.R) };
  // How far back along the way over he has come.
  const back = ramp(m.t, TURNED, 1);
  const over = overTheTop(face, m, 1 - back, hung);
  const there = ramp(m.t, 0, STEPPED);
  const spot = facePoint(face, m.to.bodyU, face.top, -ROOF_INSET);
  over.feet.addScaledVector(new Vector3().copy(m.fromPos).sub(spot), 1 - there);
  const placed = ramp(back, ...PLACED);
  const share = { ...over.share, footL: over.share.footL * placed, footR: over.share.footR * placed };
  return { ...over, share, anim: 'lowerOver', clipTime: back * MANTLE.duration, finished: false };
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
    } else if (t > Math.max(lands - EASE, OFF_THE_WALL)) {
      soles[hand] = at(MANTLE.holds[`foot${hand}`]);
      share[`foot${hand}`] = landed(t, lands);
    }
  }
  const pin = t < OFF_THE_WALL ? ('clip' as const) : ('over' as const);
  return { feet, wrists, soles, share, pin };
}
