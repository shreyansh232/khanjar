// Decides the pose of one body: which clip plays, what the legs do meanwhile, how a jump is shaped by its speed.
// Every change of motion is hidden behind an inertial blend, so any move can start in the middle of any other.
import type { AnimName } from '../../core/types';
import type { ClipName } from '../variants';
import type { BakedClip } from './bakedClip';
import { PLAYBACK, rateAt, STANCE, SWORD_ARM, UPPER_BODY } from './clipTable';
import { FightStance } from './fightStance';
import { type Footfall, GaitBlend, smoothstep } from './gaits';
import { Inertia } from './inertia';
import { Pose } from './pose';

/** How the body travels in its own frame, m/s. */
export interface Travel { left: number; ahead: number; up: number }

/** The clips one kind of character moves with, sampled once and shared. */
export interface MoveSet {
  clip(name: ClipName): BakedClip;
  of(anim: AnimName): ClipName;
  /** How fast he shifts about in his fighting stance, as a share of another man's: a heavy one is slow. */
  stancePace?: number;
}

/** What a body is doing with its feet: on them, or thrown about by the clip (a roll, a fall, a climb). */
export type Footing = 'standing' | 'none';

/** Faster than the first on guard he begins to stride, by the second he walks or runs outright, m/s; taken up at this rate, 1/s. */
const HURRIED = { from: 2.8, full: 3.3, follow: 8 } as const;
/** His legs are back in the fighting stance this long after a swing lets them go, s of its clip. */
const SETTLE = 0.35;
/** His sword arm comes this far back on guard after it, of the way: the clip leaves it flung out wide. */
const ARM_BACK = 0.8;
/** One motion under three names: a standing body with as much of the stride laid over it as he travels. */
const STRIDE: ReadonlySet<AnimName> = new Set(['idle', 'walk', 'run']);
const GAITS: ReadonlySet<AnimName> = new Set([...STRIDE, 'guard', 'sneak']);
const AIRBORNE: ReadonlySet<AnimName> = new Set(['jump', 'fall']);
/** How fast his pose in the air follows how fast he rises or drops, 1/s: a hand on a ledge stops his fall in one frame, his legs take longer. */
const RISE_FOLLOW = 22;
const OFF_HIS_FEET: ReadonlySet<AnimName> = new Set([
  'jump', 'fall', 'roll', 'dodge', 'die', 'knockback', 'climb', 'hang', 'hangFree', 'reachUpR', 'reachUpL', 'reachDownR', 'reachDownL', 'mantle', 'lowerOver',
  'shimmyR', 'shimmyL', 'shimmyFreeR', 'shimmyFreeL', 'vaultR', 'vaultL', 'vaultHandR', 'vaultHandL',
]);
/** An inertial blend reads as long as a crossfade when it is given this much more time. */
const BLEND_PER_FADE = 1.5;
/** Moving faster than this cuts a finished blow's recovery short, m/s. */
const WALKS_OFF = 0.6;
/** Where in the jump clip each vertical speed belongs: [m/s, clip seconds]. */
const JUMP_ARC: ReadonlyArray<readonly [up: number, time: number]> = [[8.6, 0.12], [0, 0.55], [-8, 1.2]];
/** A jump on the run is a bound: his legs keep this share of the stride, turning over this much slower, between these speeds, m/s. */
const BOUND = { share: 0.8, pace: 0.3, from: 2, full: 4.5 } as const;
/** Falling faster than this, his limbs start to flail; by the second value it is all he does, m/s. */
const FLAIL = [8, 13] as const;

export class Animator {
  /** The pose on screen, before posture and footing are added. */
  readonly pose = new Pose();
  private readonly before = new Pose();
  private readonly next = new Pose();
  private readonly layer = new Pose();
  private readonly strode = new Pose();
  private readonly inertia = new Inertia();
  private readonly gait: GaitBlend;
  private readonly stance: FightStance;
  /** How far he has broken from a fighter's steps into a stride, 0..1. */
  private hurried = 0;
  private current: AnimName = 'idle';
  private clip: BakedClip;
  private time = 0;
  private once = false;
  private moment: number | null = null;
  /** How fast he rises (or drops) as his pose in the air shows it, m/s; null before he is in the air. */
  private rise: number | null = null;
  /** How far the stride stands above the fighting stance laid over it, in the pose's own unit. */
  private above = 0;
  /** The stance asked for while a blow's recovery still plays. */
  private waiting: { name: AnimName; fade: number } | null = null;
  /** Seconds the change made since the last frame blends over; null when nothing changed. */
  private change: number | null = 0;
  private lastDt = 0;

  constructor(private readonly moves: MoveSet, stature: number, private readonly footfall: (foot: Footfall) => void) {
    this.gait = new GaitBlend((name) => moves.clip(name), moves.of('walk'), stature);
    this.clip = moves.clip(moves.of('idle'));
    this.stance = new FightStance((name) => moves.clip(name), moves.stancePace);
  }

  get name(): AnimName { return this.current; }

  /** Where in the stride his legs are, or were when they stopped stepping (0: the left foot lands). */
  get stridePhase(): number { return this.gait.at; }

  stepFrom(phase: number): void {
    this.gait.enter(phase);
  }

  get footing(): Footing { return OFF_HIS_FEET.has(this.current) ? 'none' : 'standing'; }

  /** His back is kept from bowing as deep as the clip has it. */
  get upright(): boolean {
    const { upright, stoops } = PLAYBACK[this.current] ?? {};
    return upright === true || (this.footing === 'standing' && !stoops);
  }
  /** Standing or going about, with no move or blow that has his head. */
  get aboutHisWay(): boolean { return GAITS.has(this.current); }
  /** Walking, running or standing, his guard down. */
  get striding(): boolean { return STRIDE.has(this.current); }
  /** Free to look about: he is not in the middle of a move that needs his whole body. */
  get atEase(): boolean {
    const { overLegs, reels, travels } = PLAYBACK[this.current] ?? {};
    return GAITS.has(this.current) || !!overLegs || !!reels || !!travels;
  }

  /** The clip itself starts and stops him, lean and all. */
  get travels(): boolean { return PLAYBACK[this.current]?.travels === true; }

  /** Driven by a blow: where he goes is not his own doing. */
  get reeling(): boolean { return PLAYBACK[this.current]?.reels === true; }

  /** How far his hips should sink so that he steps about in his fighting stance, in the pose's own unit. */
  get crouch(): number { return this.above; }

  /** His legs are a fighter's, to step as one does (see fightSteps.ts). */
  get fighting(): boolean {
    const { overLegs, reels, settles = Infinity } = PLAYBACK[this.current] ?? {};
    const onGuard = this.current === 'guard' || overLegs || reels;
    return (!!onGuard && this.hurried < 0.5) || this.stance.gathers || this.time > settles + SETTLE / 2;
  }

  /** A blow that will play as `into` is due in `left` s of a wind-up of `of` s. Told every frame of the wind-up. */
  gather(left: number, of: number, into: AnimName): void {
    this.stance.due(left, of, this.moves.of(into));
  }

  play(name: AnimName, once: boolean, fade: number): void {
    if (!once && name === this.current) {
      this.waiting = null;
      return;
    }
    if (!once && GAITS.has(name) && PLAYBACK[this.current]?.recovers && !this.finished) this.waiting = { name, fade };
    else this.start(name, once, fade);
  }

  update(dt: number, travel: Travel): void {
    if (this.waiting && (this.finished || Math.hypot(travel.left, travel.ahead) > WALKS_OFF)) {
      this.start(this.waiting.name, false, this.waiting.fade);
    }
    this.time = this.moment ?? this.time + dt * rateAt(PLAYBACK[this.current]?.rate, this.time);
    this.moment = null;
    this.stance.advance(dt);
    this.compose(dt, travel);
    if (this.footing === 'standing') this.stance.gather(this.next);
    // Nothing has been on screen before the first frame, so there is nothing to blend from.
    const blend = this.lastDt > 0 ? this.change : 0;
    if (this.change !== null) this.inertia.begin(this.pose, this.before, this.next, this.lastDt, blend ?? 0);
    this.change = null;
    this.inertia.apply(this.next, dt);
    this.before.copy(this.pose);
    this.pose.copy(this.next);
    this.lastDt = dt;
  }

  /** For the coming frame, this moment of the clip instead of the next one. */
  show(moment: number): void {
    this.moment = moment;
  }

  private start(name: AnimName, once: boolean, fade: number): void {
    const strideOn = STRIDE.has(this.current) && STRIDE.has(name);
    if (!AIRBORNE.has(this.current)) this.rise = null;
    this.current = name;
    this.once = once;
    if (strideOn) return;
    this.clip = this.moves.clip(this.moves.of(name));
    this.time = PLAYBACK[name]?.from ?? 0;
    this.waiting = null;
    this.change = fade * BLEND_PER_FADE;
  }

  private get finished(): boolean {
    return this.time >= (PLAYBACK[this.current]?.to ?? this.clip.duration);
  }

  private compose(dt: number, travel: Travel): void {
    const { next, layer } = this;
    this.above = 0;
    if (AIRBORNE.has(this.current)) {
      this.fly(travel, dt);
      return;
    }
    const { overLegs, reels, settles, shows = 1 } = PLAYBACK[this.current] ?? {};
    const held = Math.min(this.time, PLAYBACK[this.current]?.to ?? Infinity);
    const onGuard = this.current === 'guard' || !!overLegs || !!reels;
    const base = STRIDE.has(this.current) ? this.moves.clip(this.moves.of('idle')) : this.clip;
    base.sample(held, !this.once, next);
    this.gait.creeping = this.current === 'sneak';
    if (!onGuard && !GAITS.has(this.current)) {
      this.gait.rest();
      if (settles !== undefined) this.settle(smoothstep((this.time - settles) / SETTLE));
      return;
    }
    if (!onGuard) {
      this.gait.apply(next, travel.left, travel.ahead, dt, this.footfall);
      return;
    }
    // Under a raised guard or a wound his legs are those of the stance, and the clip has him from the waist up.
    layer.copy(next);
    this.moves.clip(this.moves.of('guard')).sample(this.stance.time, true, next);
    this.stance.lay(next, 1, this.current === 'guard');
    if (reels) this.gait.rest();
    else this.hurry(dt, travel);
    if (this.current !== 'guard') next.blend(layer, shows, UPPER_BODY);
  }

  /** Comes back on guard after a great cut, `share` of the way: hips, legs, trunk and both arms. */
  private settle(share: number): void {
    if (share <= 0) return;
    this.moves.clip(this.moves.of('guard')).sample(this.stance.time, true, this.layer);
    this.next.blend(this.layer, share * ARM_BACK, SWORD_ARM);
    this.stance.lay(this.next, share, true);
  }

  /** On guard he steps as a fighter does; only a man in a hurry strides, his arms and back still on guard. */
  private hurry(dt: number, { left, ahead }: Travel): void {
    const wanted = smoothstep((Math.hypot(left, ahead) - HURRIED.from) / (HURRIED.full - HURRIED.from));
    this.hurried += (wanted - this.hurried) * (1 - Math.exp(-HURRIED.follow * dt));
    if (this.hurried < 0.01) {
      this.gait.rest();
      return;
    }
    const strode = this.strode.copy(this.next);
    this.gait.apply(strode, left, ahead, dt, this.footfall);
    this.above = Math.max(0, strode.pelvis[2] - this.next.pelvis[2]) * this.hurried;
    strode.blend(this.next, 1, STANCE);
    this.next.blend(strode, this.hurried);
  }

  /** The jump clip read by how fast he rises or drops: gathered at the push, tucked at the top, reaching for the ground. */
  private fly({ up: now, left, ahead }: Travel, dt: number): void {
    const up = this.rise === null ? now : this.rise + (now - this.rise) * (1 - Math.exp(-RISE_FOLLOW * dt));
    this.rise = up;
    const at = JUMP_ARC.findIndex(([speed]) => up >= speed);
    const to = at < 0 ? JUMP_ARC.length - 1 : Math.max(1, at);
    const [[u0, t0], [u1, t1]] = [JUMP_ARC[to - 1], JUMP_ARC[to]];
    const k = Math.min(1, Math.max(0, (up - u0) / (u1 - u0)));
    this.moves.clip(this.moves.of('jump')).sample(t0 + (t1 - t0) * k, false, this.next);
    const bound = BOUND.share * smoothstep((Math.hypot(left, ahead) - BOUND.from) / (BOUND.full - BOUND.from));
    if (bound > 0) {
      this.layer.copy(this.next);
      this.gait.apply(this.layer, left, ahead, dt * BOUND.pace, () => undefined);
      this.next.blend(this.layer, bound);
    } else {
      this.gait.rest();
    }
    const flail = smoothstep((-up - FLAIL[0]) / (FLAIL[1] - FLAIL[0]));
    if (flail <= 0) return;
    this.moves.clip(this.moves.of('fall')).sample(this.time, true, this.layer);
    this.next.blend(this.layer, flail);
  }
}
