// A body that no longer holds itself up: joints as points kept at bone's length from each other, falling the way it
// was struck onto whatever ground is there. It starts from the pose on screen, still braced, and goes slack as it drops.
import { Object3D, Vector3 } from 'three';
import type { GroundAt } from './feet';
import { LimpPose } from './limpPose';

/** True inside something solid (a wall, a cart). */
export type SolidAt = (x: number, y: number, z: number) => boolean;

/** The way of the blow that killed him (world, ground plane, unit) and its force; 1 is a solid cut. */
export interface Push { x: number; z: number; force: number }

export const LIMP = {
  gravity: 9.8,
  step: 1 / 120,
  passes: 8,
  /** Speed a blow of force 1 gives each part, m/s: it takes him high, so he goes over rather than sliding back. */
  shove: { chest: 1.5, hips: 0.7, limbs: 0.3 },
  /** He carries over at most this much of the speed the clip gave each part, m/s. */
  carries: 2.5,
  /** His arms hold their bend for this long, weakening, s; his knees go almost at once, so he drops where he was struck. */
  braced: { arms: 0.55, legs: 0.15 },
  bracing: 0.35,
  /** Share of its sliding speed a part keeps per step on the ground, and of its fall when it lands. */
  slide: 0.72,
  bounce: 0.12,
  /** Air, clothes and stiff joints take this much of all movement, 1/s. */
  damping: 0.7,
  /** Slower than this for this long, he lies still and is no longer worked out, m/s and s; or after this long at most. */
  still: 0.06,
  settle: 0.35,
  most: 6,
} as const;

/** Points of the body: a bone (or the crown of the head), how far flesh reaches round it, m, and its weight. */
const POINTS = [
  ['pelvis', 0.11, 3], ['spine_03', 0.12, 3], ['neck_01', 0.07, 1.5], ['Head', 0.1, 1.5], ['crown', 0.09, 1],
  ...['l', 'r'].flatMap((s) => [
    [`upperarm_${s}`, 0.07, 1], [`lowerarm_${s}`, 0.045, 0.6], [`hand_${s}`, 0.035, 0.4],
    [`thigh_${s}`, 0.1, 1.5], [`calf_${s}`, 0.06, 1], [`foot_${s}`, 0.06, 0.8],
  ] as const),
] as ReadonlyArray<readonly [name: string, radius: number, weight: number]>;

const TRUNK = ['pelvis', 'spine_03', 'neck_01', 'upperarm_l', 'upperarm_r', 'thigh_l', 'thigh_r'];
const LIMBS = [['upperarm', 'lowerarm', 'hand'], ['thigh', 'calf', 'foot']];
/** Limbs fold no tighter than this share of their length, and these pairs come no nearer to each other, m. */
const FOLD = 0.4;
const APART: ReadonlyArray<readonly [string, string, number]> = [
  ['calf_l', 'calf_r', 0.14], ['foot_l', 'foot_r', 0.12], ['crown', 'spine_03', 0.27],
  ['calf_l', 'spine_03', 0.35], ['calf_r', 'spine_03', 0.35], ['hand_l', 'spine_03', 0.17], ['hand_r', 'spine_03', 0.17],
];

/** `least`: only pushes apart. `arms` and `legs`: the bend of a limb, which weakens as he goes slack. */
interface Link { a: number; b: number; length: number; kind: 'bone' | 'trunk' | 'least' | Limb }
type Limb = keyof typeof LIMP.braced;

const GAP = new Vector3();
const STIFF: Record<Link['kind'], number> = { bone: 1, trunk: 0.6, least: 0.8, arms: LIMP.bracing, legs: LIMP.bracing };

export class LimpBody {
  private readonly at: Vector3[] = [];
  private readonly was: Vector3[] = [];
  private readonly links: Link[] = [];
  private readonly pose: LimpPose;
  private time = 0;
  private quiet = 0;
  private spare = 0;
  /** Where his shoulders are held, while they are in somebody's hands. */
  private grip: Vector3 | null = null;
  private readonly middle = new Vector3();

  /** `before` holds where `jointsOf` had the joints `dt` seconds ago: he falls with the movement he had. */
  constructor(root: Object3D, before: ReadonlyMap<string, Vector3>, dt: number, push: Push,
    private readonly ground: GroundAt, private readonly solid: SolidAt) {
    const now = jointsOf(root);
    for (const [name] of POINTS) {
      const at = now.get(name)!;
      const speed = at.clone().sub(before.get(name) ?? at).divideScalar(dt).clampLength(0, LIMP.carries);
      const share = name === 'spine_03' || name === 'neck_01' || name === 'Head' || name === 'crown' || name.startsWith('upperarm')
        ? LIMP.shove.chest : name === 'pelvis' || name.startsWith('thigh') ? LIMP.shove.hips : LIMP.shove.limbs;
      speed.x += push.x * push.force * share;
      speed.z += push.z * push.force * share;
      this.at.push(at.clone());
      this.was.push(at.clone().addScaledVector(speed, -LIMP.step));
    }
    this.tie();
    this.pose = new LimpPose(root, (name) => this.at[indexOf(name)]);
  }

  /** Lies still: nothing about him changes any more. */
  get settled(): boolean {
    return !this.grip && (this.quiet > LIMP.settle || this.time > LIMP.most);
  }

  get hips(): Vector3 { return this.at[indexOf('pelvis')]; }
  /** Between his shoulders. */
  get shoulders(): Vector3 { return this.middle.addVectors(this.at[indexOf('upperarm_l')], this.at[indexOf('upperarm_r')]).multiplyScalar(0.5); }

  /** Takes his shoulders in hand at `at`, followed as it moves, and the rest of him drags after; null lets him go. */
  hold(at: Vector3 | null): void {
    this.grip = at;
    this.quiet = 0;
    // Long dead or just down, he is dead weight from here: no limb holds its own bend.
    this.time = LIMP.braced.arms;
  }

  update(dt: number): void {
    if (this.settled) return;
    this.spare = Math.min(this.spare + dt, 0.1);
    for (; this.spare >= LIMP.step; this.spare -= LIMP.step) this.step();
    this.pose.apply();
  }

  private step(): void {
    this.time += LIMP.step;
    let fastest = 0;
    const keep = Math.exp(-LIMP.damping * LIMP.step);
    this.at.forEach((p, i) => {
      const old = this.was[i];
      GAP.subVectors(p, old).multiplyScalar(keep);
      old.copy(p);
      p.add(GAP);
      p.y -= LIMP.gravity * LIMP.step * LIMP.step;
    });
    const firm = { arms: this.firmness('arms'), legs: this.firmness('legs') };
    for (let pass = 0; pass < LIMP.passes; pass++) {
      for (const link of this.links) this.pull(link, firm);
      if (this.grip) this.carryShoulders(this.grip);
    }
    this.at.forEach((p, i) => {
      this.rest(p, this.was[i], POINTS[i][1]);
      fastest = Math.max(fastest, p.distanceTo(this.was[i]) / LIMP.step);
    });
    this.quiet = fastest < LIMP.still ? this.quiet + LIMP.step : 0;
  }

  /** Both shoulders about the hands, as broad as he is. */
  private carryShoulders(hands: Vector3): void {
    const [left, right] = [this.at[indexOf('upperarm_l')], this.at[indexOf('upperarm_r')]];
    GAP.subVectors(right, left).multiplyScalar(0.5);
    left.copy(hands).sub(GAP);
    right.copy(hands).add(GAP);
  }

  /** How firmly he still holds the bend of a limb: 1 at the blow, 0 when it is dead weight. */
  private firmness(limb: Limb): number {
    return Math.max(0, 1 - this.time / LIMP.braced[limb]) ** 2;
  }

  /** Keeps one part out of the ground and out of walls. */
  private rest(p: Vector3, old: Vector3, radius: number): void {
    // Stopped by a wall he slides along it; what was inside it already must be free to fall and to come out.
    if (this.solid(p.x, p.y, p.z) && !this.solid(old.x, p.y, old.z)) {
      if (!this.solid(old.x, p.y, p.z)) p.x = old.x;
      else if (!this.solid(p.x, p.y, old.z)) p.z = old.z;
      else p.set(old.x, p.y, old.z);
    }
    const floor = this.ground(p.x, p.z, p.y) + radius;
    if (p.y >= floor) return;
    const drop = p.y - old.y;
    p.y = floor;
    old.y = floor + Math.min(0, drop) * LIMP.bounce;
    old.x = p.x - (p.x - old.x) * LIMP.slide;
    old.z = p.z - (p.z - old.z) * LIMP.slide;
  }

  private pull({ a, b, length, kind }: Link, firm: Record<Limb, number>): void {
    const [p, q] = [this.at[a], this.at[b]];
    GAP.subVectors(q, p);
    const now = GAP.length();
    if (now < 1e-5 || (kind === 'least' && now >= length)) return;
    const stiff = STIFF[kind] * (kind === 'arms' || kind === 'legs' ? firm[kind] : 1);
    const [wa, wb] = [1 / POINTS[a][2], 1 / POINTS[b][2]];
    GAP.multiplyScalar(((now - length) / now) * stiff / (wa + wb));
    p.addScaledVector(GAP, wa);
    q.addScaledVector(GAP, -wb);
  }

  private tie(): void {
    const link = (a: string, b: string, kind: Link['kind'], length?: number): void => {
      const [i, j] = [indexOf(a), indexOf(b)];
      this.links.push({ a: i, b: j, kind, length: length ?? this.at[i].distanceTo(this.at[j]) });
    };
    TRUNK.forEach((a, i) => TRUNK.slice(i + 1).forEach((b) => link(a, b, 'trunk')));
    for (const [a, b, metres] of APART) link(a, b, 'least', metres);
    link('Head', 'spine_03', 'trunk');
    for (const side of ['l', 'r']) {
      for (const [root, mid, end] of LIMBS.map((limb) => limb.map((bone) => `${bone}_${side}`))) {
        const reach = this.at[indexOf(root)].distanceTo(this.at[indexOf(mid)]) + this.at[indexOf(mid)].distanceTo(this.at[indexOf(end)]);
        link(root, end, 'least', reach * FOLD);
        const limb = root.startsWith('thigh') ? 'legs' : 'arms';
        link(root, end, limb);
        link(mid, 'pelvis', limb);
        link(mid, 'spine_03', limb);
        link(root, mid, 'bone');
        link(mid, end, 'bone');
      }
    }
    link('neck_01', 'Head', 'bone');
    link('Head', 'crown', 'bone');
  }
}

/** Where every point of the body is now (world). Its matrices must be up to date. */
export function jointsOf(root: Object3D): Map<string, Vector3> {
  const joints = new Map<string, Vector3>();
  for (const [name] of POINTS) {
    const bone = root.getObjectByName(name);
    if (bone) joints.set(name, bone.getWorldPosition(new Vector3()));
  }
  const [neck, head] = [joints.get('neck_01')!, joints.get('Head')!];
  joints.set('crown', head.clone().addScaledVector(GAP.subVectors(head, neck).normalize(), 0.13));
  return joints;
}

function indexOf(name: string): number {
  return POINTS.findIndex(([point]) => point === name);
}
