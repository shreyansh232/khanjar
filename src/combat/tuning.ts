// Every melee number in one place: timings (seconds), distances (metres), damage (health points).
import type { Archetype } from '../core/events';
import type { Landing } from '../core/types';

export type { Archetype };
/** The two blades Arman carries. Events call the talwar 'sword'. */
export type PlayerWeapon = 'khanjar' | 'sword';

/** One blow: when it lands, where from, and what it does to a body. */
export interface StrikeStep {
  /** Blade contact, from the start of the move (matches the clip: characters/motion/clipTable.ts). */
  hitAt: number;
  /** Whole move; a buffered press starts the next step when it ends. */
  duration: number;
  damage: number;
  /** The blade bites best with the two bodies this far apart, m: footwork brings him there by contact. */
  contact: number;
  /** How far it drives a man back, m, and how much of that goes sideways (+ toward the striker's right). */
  drive: number;
  across: number;
  /** How hard it rocks him (1: a solid cut); above `HARD_BLOW` it staggers him. */
  force: number;
  /** Where it lands on him: the blade is turned there and he gives there. It comes from the side `across` leads away from. */
  on: Landing;
  /** Strain on a raised guard: at 1 in all it gives way. */
  strain: number;
}

export const PLAYER = {
  maxHealth: 100,
  /** Out of combat and unhurt this long, health refills at `regenRate` per second. */
  regenDelay: 5,
  regenRate: 14,
  /** Ground speed while circling in the fighting stance, m/s; slower backing away. */
  stanceSpeed: 1.9,
  stanceBackSpeed: 1.4,
  /** A strike goes for a locked man this near, m. */
  lungeRange: 3.4,
  /** Fastest step while the blade is on its way, and the run-in before it when that is not enough, m/s. */
  lungeSpeed: 8,
  runInSpeed: 7,
  /** A blade still bites with the bodies this much farther apart than its best distance, m. */
  slack: 0.55,
} as const;

/** The 3-step chains. The khanjar is quick and light; the talwar's third cut is the big one. */
export const CHAIN: Readonly<Record<PlayerWeapon, readonly StrikeStep[]>> = {
  sword: [
    { hitAt: 0.17, duration: 0.48, damage: 30, contact: 1.2, drive: 0.35, across: -0.5, force: 0.8, strain: 0.35, on: 'low' },
    { hitAt: 0.18, duration: 0.5, damage: 30, contact: 1.2, drive: 0.35, across: 0.6, force: 0.8, strain: 0.35, on: 'high' },
    { hitAt: 0.3, duration: 0.82, damage: 45, contact: 1.15, drive: 1.1, across: -0.3, force: 1.5, strain: 0.7, on: 'mid' },
  ],
  khanjar: [
    { hitAt: 0.17, duration: 0.34, damage: 22, contact: 0.95, drive: 0.15, across: 0.2, force: 0.6, strain: 0.2, on: 'mid' },
    { hitAt: 0.175, duration: 0.36, damage: 22, contact: 1.15, drive: 0.15, across: -0.4, force: 0.6, strain: 0.2, on: 'mid' },
    { hitAt: 0.18, duration: 0.46, damage: 34, contact: 1, drive: 0.6, across: -0.5, force: 1.1, strain: 0.4, on: 'high' },
  ],
};
/** A blow this forceful staggers a man instead of only rocking him. */
export const HARD_BLOW = 1;

/** A guard's two cuts as they arrive: the great one down on the head and shoulder, the answer to the body. */
export const GUARD_CUTS = {
  heavy: { on: 'high', fromLeft: true },
  answer: { on: 'mid', fromLeft: false },
} as const;

/**
 * The khanjar is the close, deadly blade: its chain of three lands in ~1 s, and it executes any enemy
 * who is staggered or below this share of his health. The talwar keeps the longer reach and harder
 * hits, but stays a slower, more deliberate weapon.
 */
export const KHANJAR_EXECUTE_SHARE = 0.35;

export const COMBO = {
  /**
   * One press that comes while he cannot strike (mid-cut, in another move, in the air, on a wall) is remembered this
   * long, s, and acts as soon as he can: the latest one only, so a mashed key gains nothing.
   */
  remembers: 0.45,
  /** After a step ends, a press within this time continues the chain; later presses restart it. */
  linkWindow: 0.35,
} as const;

export const MOVES = {
  /**
   * Counter: attack pressed while blocking, from `lead` before a blow lands until `grace` after. Out of a perfect parry it
   * kills; out of a plain block it takes `wound` off him and leaves him reeling for one more cut, and kills a man with no more than that left.
   */
  counter: { lead: 0.45, grace: 0.3, duration: 1.15, hitAt: 0.41, contact: 1, wound: 60, force: 1.6, drive: 0.6, on: 'mid' },
  /** Finishing a weakened enemy: a slower, certain killing cut. */
  finisher: { duration: 1.05, hitAt: 0.45, contact: 1.15, on: 'mid' },
  /** The khanjar's execution of a staggered or badly hurt enemy: a quick, certain stab. */
  quickKill: { duration: 0.6, hitAt: 0.18, contact: 0.85, on: 'mid' },
  /** The guard-breaking shove (kick / hilt strike): how far it drives a braced and a broken man, m. */
  shove: { duration: 0.5, hitAt: 0.19, contact: 0.8, drive: 0.7, breakDrive: 0.9 },
  /** The evasive roll; blows pass through between `invulnerableFrom` and `invulnerableTo`. */
  dodge: { duration: 0.55, speed: 5.5, invulnerableFrom: 0, invulnerableTo: 0.42 },
  /** Flinch after taking a blow: controls locked, driven back `push` m. A brute's takes longer to shake off. */
  hurt: { duration: 0.42, push: 0.5, bruteDuration: 0.75, brutePush: 1.1 },
  /** His blade met a raised one: the jolt back up his arm. */
  recoil: { duration: 0.3, push: 0.25 },
} as const;

/**
 * A block raised this short a time before the blow is a perfect parry, s: the attacker reels, wide open, and a counter
 * may follow for longer. An early block only turns the blow aside.
 */
export const PARRY = { window: 0.2, stagger: 1.1, counter: 0.6 } as const;

/** Every blow merely held off, not parried, strains the player's own guard; at 1 it gives way. It eases after a pause, s. */
export const HELD_OFF = { strain: 0.34, eases: 4 } as const;

/**
 * Guards read a rhythm: each strike at a man within `memory` s makes him this much likelier to block (or sidestep) the
 * next, up to `most` in all. From the `steels`rd on he takes it without letting go of his own blow and his guard holds
 * three times as long (`braced`). Past a whole chain (`knows`) a cut only grazes him (`graze` of its damage) and he cuts back
 * even when it lands. A pause resets it, and a man with nobody beside him learns only `alone` as fast.
 * Whoever blocks answers at once: a quick cut, `answer` s after the blades meet, its swing's clip started `swing` s
 * before the blow so that the blade is out as it lands. Only heavy men, whose blows break a block, do not. For
 * `handsFull` s after a cut at him he only defends himself, and does not come forward.
 */
export const READ = { each: 0.3, most: 0.88, memory: 1.3, alone: 0.5, steels: 3, braced: 0.35, knows: 4, graze: 0.5, answer: 0.38, swing: 0.15, handsFull: 0.9 } as const;

/**
 * Chain kills must be earned: a counter-kill or a kill nobody saw coming opens the chain, then the next `chained`
 * attacks on men close by and in front kill outright. Another guard starting his attack ends it.
 */
export const STREAK = {
  window: 3,
  chained: 1,
  range: 4.5,
  /** Half-angle of the aim cone, radians. */
  cone: (55 * Math.PI) / 180,
  /** Dash time across the gap before the killing blow, s (the turning cut's contact). */
  dash: 0.3,
  duration: 0.8,
} as const;

export interface ArchetypeStats {
  health: number;
  /** Telegraphed wind-up before the blow lands. */
  windup: number;
  /** Seconds from the start of this fighter's `heavy` clip to blade contact; the clip starts that long before the blow. */
  swingImpact: number;
  damage: number;
  /** Chance to raise a block against a talwar / khanjar strike while free to act. */
  block: Record<PlayerWeapon, number>;
  /** Chance to sidestep a strike instead. */
  dodge: number;
  /** Regular and agile blows can be countered; the brute's cannot. */
  counterable: boolean;
  /** The brute's blows smash through a raised block. */
  breaksBlock: boolean;
  /** The brute isn't flinched out of his wind-up by ordinary hits. */
  steady: boolean;
  /** Pause after a blow before the next fighter may attack. */
  recover: number;
  /** Seconds a broken guard leaves him open. */
  stagger: number;
  /** Speed closing in to strike, m/s. */
  approachSpeed: number;
}

export const ARCHETYPES: Readonly<Record<Archetype, ArchetypeStats>> = {
  regular: {
    health: 130, windup: 0.8, swingImpact: 0.7, damage: 15, block: { sword: 0.3, khanjar: 0.2 }, dodge: 0,
    counterable: true, breaksBlock: false, steady: false, recover: 0.6, stagger: 1.4, approachSpeed: 2.6,
  },
  agile: {
    health: 91, windup: 0.55, swingImpact: 0.51, damage: 10, block: { sword: 0.1, khanjar: 0.1 }, dodge: 0.45,
    counterable: true, breaksBlock: false, steady: false, recover: 0.4, stagger: 1.1, approachSpeed: 3.4,
  },
  brute: {
    health: 234, windup: 1.05, swingImpact: 0.7, damage: 30, block: { sword: 0.65, khanjar: 0.6 }, dodge: 0,
    counterable: false, breaksBlock: true, steady: true, recover: 0.9, stagger: 1.7, approachSpeed: 2.2,
  },
  /** A weak melee fighter: the archer would rather stand off and shoot (see RANGED). */
  archer: {
    health: 60, windup: 0.9, swingImpact: 0.7, damage: 8, block: { sword: 0.1, khanjar: 0.1 }, dodge: 0,
    counterable: true, breaksBlock: false, steady: false, recover: 0.8, stagger: 1.4, approachSpeed: 2.2,
  },
};

export const ENEMY = {
  /** Fighters wait their turn on a ring this far from the player, circling him this fast, m and m/s. */
  ringRadius: 2.9,
  circleSpeed: 1.1,
  /** They drift out of his front: at least this far round from where he faces, radians. */
  flank: 1.1,
  /** Now and then one steps in as if to strike, and back: seconds between, how long it lasts, how deep, m. */
  feintEvery: [3.5, 7] as const,
  feintTime: 0.8,
  feintDepth: 1,
  /** With their officer dead they fall back to this distance, m, and nobody attacks for this long, s. */
  shaken: 2.5,
  shakenRadius: 4.2,
  /** The attacker starts his wind-up from here, steps in to `contact` with the blow, and stops tracking `commit` s before it. */
  strikeDistance: 1.8,
  /** He comes on until he is this much inside it, gathering way and pulling up this fast, m and m/s². */
  settle: 0.15,
  gather: 10,
  pullUp: 25,
  /** Speed per metre still to go as he arrives, 1/s: he eases in instead of stepping and stopping. */
  easeIn: 12,
  contact: 1.2,
  lungeTime: 0.34,
  lungeSpeed: 4.2,
  commit: 0.2,
  /** A blow connects if the player is still within this distance and in front when it lands. */
  hitReach: 1.85,
  /** Pause between one fighter's blow and the next man's approach, s; shorter with three or more around him. */
  attackGap: [0.2, 0.6] as const,
  crowdGap: 0.65,
  /** How long a raised block is held, and how long strain on it takes to ease off. */
  blockHold: 0.8,
  strainEases: 2.5,
  /** Flinch after a hit that didn't kill: rocked, or staggered by a hard blow. */
  hurt: 0.42,
  hurtHard: 0.8,
  dodge: 0.45,
  /** A guard battered down opens him this long. */
  broken: 1,
  /** A blocked blow knocks the attacker back this long, leaving him open to a counter. */
  recoil: 0.5,
  /** Hits while staggered do this much more damage. */
  staggerDamage: 1.5,
} as const;

/** Game feel. */
export const FEEL = {
  hitStop: 0.05,
  hardHitStop: 0.09,
  /** Time scale during hit-stop and the slow-motion beat. */
  hitStopScale: 0.04,
  /** The slow-motion beat, and how long after the blow it starts: on a body already falling, s. */
  slowMo: 0.35,
  slowMoAfter: 0.3,
  slowMoScale: 0.3,
  /** How far each event jolts the camera, m, along the blow. */
  kickHit: 0.045,
  kickHard: 0.09,
  kickHurt: 0.12,
  kickBlock: 0.04,
  /** Size of the flash where a perfect parry catches the blade; a wind-up's glint is 1. */
  parryFlash: 2.4,
} as const;

/** Bows and thrown knives. Distances in metres, speeds in m/s, times in seconds. */
export const RANGED = {
  archer: {
    /** Shoots a player this far away (horizontally); closer and he backs off, then fights. */
    minRange: 6,
    maxRange: 40,
    /** Draw time: the readable telegraph. */
    draw: 1,
    /** Pause after a shot, from the loose to the next draw. */
    cooldown: 3.2,
    /** Looks away from the player this long before giving up a draw. */
    abortGrace: 0.35,
    /** Archers drawing at once, across the whole garrison. */
    maxDrawing: 2,
    /** Share of the player's velocity the aim leads by (1 = perfect: only a change of course escapes). */
    lead: 0.7,
    /** Cone half-angle of the shot's scatter, radians. */
    spread: 0.012,
    /** Within this the archer swings a blade instead. */
    meleeRange: 3.5,
    backOffSpeed: 2.4,
  },
  arrow: { speed: 35, gravity: 9.8, damage: 16, radius: 0.38, height: 1.7, stuckSeconds: 20, maxStuck: 48 },
  knife: {
    start: 3, max: 5, speed: 32, gravity: 4, range: 25,
    /** Half-angle of the soft-lock cone around the camera direction, radians. */
    cone: (25 * Math.PI) / 180,
    /** Damage to someone who is on guard (an unaware victim dies outright). */
    damage: 55,
    cooldown: 0.5,
    /** Walking this close to a lying knife picks it up; E reaches a little farther. */
    pickupRadius: 1.1,
    pickupReach: 2,
    /** A refilled cache is empty this long. */
    cacheRespawn: 60,
    /** Body radius and height used to hit a victim, m. */
    hitRadius: 0.45,
    hitHeight: 1.8,
  },
} as const;
