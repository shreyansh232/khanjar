// Getting onto something. An edge his hands can use: he reaches for it, pulls until his chest is over it, plants a foot on top and
// strides on. A lower one he strides up onto. The body follows a path through those stations; the clip gives the pose, and hands and
// feet are held to the stone.
import { Vector3 } from 'three';
import { MANTLE } from '../characters/motion/climbClips';
import { events } from '../core/events';
import type { LimbTargets, PlayerAction } from '../core/types';
import type { PlayerBody } from './body';
import type { Vec2 } from './locomotion';
import type { Vec3 } from './parkour';
import { type Key, Track } from './track';
import type { TopEdge } from './topEdge';

export const SCRAMBLE = {
  /** An edge lower than this over his soles is under his hands' reach: he strides up onto it, m. */
  handsFrom: 0.88,
  /** How long it takes with the hands: at the least, and so much more for every metre the edge is above his feet, s. */
  pullTime: 0.5,
  pullPerMetre: 0.24,
  /** The same for a stride up, and the share of it that is left when he comes flying. */
  strideTime: 0.3,
  stridePerMetre: 0.3,
  flying: 0.6,
  /** His hands reach an edge this high above his soles; for a higher one he jumps, m. */
  reach: 1.62,
  /** To one under this he stoops, knees bent, by this much at most, m. */
  stoopUnder: 1.12,
  stoop: 0.16,
  /** Heights of the edge above his soles: chest over it, and when the foot comes up onto it, m. */
  pulled: 0.95,
  stepped: 0.85,
  /** His middle keeps this far off the hands' line while he pulls, m. */
  off: 0.33,
  /** A run goes on out of it, but at this speed at most, m/s: the climb costs him the rest. */
  outSpeed: 4,
  outSlowest: 1.6,
} as const;

type LimbName = 'handL' | 'handR' | 'footL' | 'footR';
/** When a limb is on its hold, as fractions of the move: on its way, there, let go, free. */
type Hold = readonly [from: number, there: number, leave: number, free: number];

interface Way {
  anim: 'mantle' | 'climb';
  /** Moments of that clip over the move, s, for an edge `height` above his soles. */
  clip: (height: number) => readonly Key[];
  holds: Partial<Record<LimbName, Hold>>;
  /**
   * The foot that goes on top: up before the wall, over the edge and down behind it. Its ankle's distance from the hands'
   * line (out is before the wall) and its height over their edge, m; at `onTop` it is down.
   */
  footOff: readonly Key[];
  footOver: readonly Key[];
  onTop: number;
}

/** Stations of a pull: hands on the edge, pulled up, foot on top. */
const [GRIP, PULLED, STEPPED] = [0.2, 0.52, 0.68];
/**
 * The pull is shown by the way over a parapet (the mantle). The shares of that clip its stations show: on an edge at his
 * chest he presses straight up, one over his head he hangs from first; `from`, `to`: the heights of the two, m.
 */
const SHOWS = { chest: [0.4, 0.6, 0.72], overhead: [0.16, 0.55, 0.72], from: 1.1, to: 1.6 } as const;

function pressShown(height: number): Key[] {
  const up = smooth((height - SHOWS.from) / (SHOWS.to - SHOWS.from));
  const [grip, pulled, stepped] = SHOWS.chest.map((share, i) => share + (SHOWS.overhead[i] - share) * up);
  const keys: Key[] = [[0, grip - 0.1], [GRIP, grip], [PULLED, pulled], [STEPPED, stepped], [1, 1]];
  return keys.map(([t, share]) => [t, share * MANTLE.duration]);
}

const PULL: Way = {
  anim: 'mantle',
  clip: pressShown,
  holds: { handL: [0, 0.22, 0.66, 0.82], handR: [0.04, 0.25, 0.5, 0.68], footL: [0.02, 0.2, 0.3, 0.42], footR: [0.52, 0.66, 0.84, 0.96] },
  footOff: [[0.42, 0.3], [0.56, 0.24], [0.66, -0.25]],
  footOver: [[0.42, -0.45], [0.55, 0.08], [0.6, 0.16]],
  onTop: 0.67,
};
const STRIDE: Way = {
  anim: 'climb',
  clip: () => [[0, 0.06], [0.42, 0.25], [1, 0.62]],
  holds: { footR: [0, 0.3, 0.7, 0.92] },
  footOff: [[0, 0.4], [0.24, 0.2], [0.42, -0.25]],
  footOver: [[0, -0.3], [0.24, 0.12], [0.32, 0.16]],
  onTop: 0.45,
};

const ANKLE = 0.09;
/** The palm lies on the stone with the wrist this far over it. */
const WRIST = 0.045;
const HIP = 0.11;

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** How much of a limb belongs to its hold at `t` (0..1). */
function share(hold: Hold | undefined, t: number): number {
  if (!hold) return 0;
  const [from, there, leave, free] = hold;
  return Math.min(smooth((t - from) / (there - from)), 1 - smooth((t - leave) / (free - leave)));
}

export interface Start {
  /** His feet and how he moves, m and m/s. */
  from: Vec3;
  velocity: Vec3;
  inAir: boolean;
}

export class Scramble implements PlayerAction {
  private t = 0;
  private readonly time: number;
  private readonly way: Way;
  private readonly side: Vec2;
  private readonly up: Track;
  private readonly off: Track;
  private readonly along: Track;
  private readonly clip: Track;
  private readonly footOff: Track;
  private readonly footOver: Track;
  private readonly limbs: LimbTargets & { share: Record<LimbName, number> };
  private readonly gripped = new Set<LimbName>();

  /** Onto `edge` and on at `out`, m/s. */
  constructor(private readonly start: Start, private readonly edge: TopEdge, out: Vec2) {
    const { from, velocity, inAir } = start;
    const { grip, normal, landing, hands } = edge;
    const height = grip.y - from.y;
    const pulls = height >= SCRAMBLE.handsFrom;
    this.way = pulls ? PULL : STRIDE;
    this.time = pulls ? SCRAMBLE.pullTime + SCRAMBLE.pullPerMetre * height
      : (SCRAMBLE.strideTime + SCRAMBLE.stridePerMetre * height) * (inAir ? SCRAMBLE.flying : 1);
    // Facing the wall, his left.
    const side = { x: -normal.z, z: normal.x };
    this.side = side;
    const from2 = this.onWall(from);
    const to2 = this.onWall(landing);
    const [in2, out2] = [velocity, out].map((v) => ({
      off: (v.x * normal.x + v.z * normal.z) * this.time, along: (v.x * side.x + v.z * side.z) * this.time,
    }));
    this.up = new Track([[0, 0], ...(pulls ? pullUp(height, landing.y - from.y) : []), [1, landing.y - from.y]], velocity.y * this.time, 0);
    this.off = new Track([[0, from2.off], ...(pulls ? pullIn(from2.off) : []), [1, to2.off]], in2.off, out2.off);
    this.along = new Track([[0, from2.along], ...(pulls ? [[GRIP, 0], [STEPPED, 0]] as const : []), [1, to2.along]], in2.along, out2.along);
    this.clip = new Track(this.way.clip(height));
    this.footOff = new Track(this.way.footOff, 0, 0);
    this.footOver = new Track([...this.way.footOver, [this.way.onTop, landing.y + ANKLE - grip.y]], 0, 0);
    this.limbs = {
      handL: this.point(0, hands, WRIST), handR: this.point(0, -hands, WRIST),
      footL: this.point(SCRAMBLE.off + 0.08, HIP, ANKLE - height), footR: new Vector3(),
      palm: new Vector3(0, 1, 0), share: { handL: 0, handR: 0, footL: 0, footR: 0 },
      // The clip of the press has knees and elbows where they belong.
      posed: pulls,
    };
  }

  update(dt: number): ReturnType<PlayerAction['update']> {
    this.t += dt / this.time;
    const { edge: { normal }, limbs, way, start } = this;
    const t = Math.min(1, this.t);
    for (const name of ['handL', 'handR', 'footL', 'footR'] as const) limbs.share[name] = share(way.holds[name], t);
    // In the air he has no ground to push off from.
    if (start.inAir) limbs.share.footL = 0;
    this.hear('handL', 'L');
    this.hear('handR', 'R');
    limbs.footR!.copy(this.point(this.footOff.within(t), -HIP, this.footOver.within(t)));
    const { x, z } = this.point(this.off.at(this.t), this.along.at(this.t), 0);
    return {
      position: { x, y: start.from.y + this.up.at(t), z },
      face: Math.atan2(-normal.x, -normal.z), anim: way.anim, clipTime: this.clip.at(t), limbs, done: t >= 1,
    };
  }

  /** Where `p` is in plan, seen from the middle of the hands' grip: out from the wall, and along it to his left. */
  private onWall(p: Vec3): { off: number; along: number } {
    const { edge: { grip, normal }, side } = this;
    return { off: (p.x - grip.x) * normal.x + (p.z - grip.z) * normal.z, along: (p.x - grip.x) * side.x + (p.z - grip.z) * side.z };
  }

  /** The world point there, `over` the hands' edge. */
  private point(off: number, along: number, over: number): Vector3 {
    const { edge: { grip, normal }, side } = this;
    return new Vector3(grip.x + normal.x * off + side.x * along, grip.y + over, grip.z + normal.z * off + side.z * along);
  }

  /** The slap of a hand on the stone, once. */
  private hear(name: 'handL' | 'handR', hand: 'L' | 'R'): void {
    if (this.gripped.has(name) || this.limbs.share[name] < 1) return;
    this.gripped.add(name);
    events.emit('grip', { at: this.limbs[name]!.clone(), hand });
  }
}

/** Sets `body` off onto `edge`, running along `dir`; it comes out of it on the run. */
export function scramble(body: PlayerBody, edge: TopEdge, dir: Vec2): Scramble {
  const speed = Math.min(SCRAMBLE.outSpeed, Math.max(SCRAMBLE.outSlowest, body.groundSpeed));
  const out = { x: dir.x * speed, z: dir.z * speed };
  const move = new Scramble({ from: body.position.clone(), velocity: body.velocity.clone(), inAir: body.mode === 'air' }, edge, out);
  body.velocity.set(out.x, 0, out.z);
  return move;
}

/** How high his soles are at the stations of a pull, for an edge at `height` and a top at `rise` above where he began. */
function pullUp(height: number, rise: number): Key[] {
  const stoop = Math.max(-SCRAMBLE.stoop, Math.min(0, height - SCRAMBLE.stoopUnder));
  const reached = Math.max(stoop, height - SCRAMBLE.reach);
  const pulled = Math.min(rise, Math.max(reached, height - SCRAMBLE.pulled));
  const stepped = Math.min(rise, Math.max(pulled, height - SCRAMBLE.stepped));
  return [[GRIP, reached], [PULLED, pulled], [STEPPED, stepped]];
}

/** How far off the hands' line he is at the stations of a pull. */
function pullIn(off: number): Key[] {
  return [[GRIP, Math.max(SCRAMBLE.off - 0.03, Math.min(off, SCRAMBLE.off + 0.06))], [PULLED, SCRAMBLE.off], [STEPPED, SCRAMBLE.off * 0.55]];
}
