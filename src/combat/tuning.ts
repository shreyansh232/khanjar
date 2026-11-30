// Every melee number in one place: timings (seconds), distances (metres), damage (health points).
import type { Archetype } from '../core/events';

export type { Archetype };
/** The two blades Arman carries. Events call the talwar 'sword'. */
export type PlayerWeapon = 'khanjar' | 'sword';

export interface StrikeStep {
  /** Blade contact, from the start of the move. */
  hitAt: number;
  /** Whole move; a buffered press starts the next step when it ends. */
  duration: number;
  damage: number;
  /** Forward drive while lunging at a target out of arm's reach, m/s. */
  lunge: number;
}

export const PLAYER = {
  maxHealth: 100,
  /** Out of combat and unhurt this long, health refills at `regenRate` per second. */
  regenDelay: 5,
  regenRate: 14,
  /** Ground speed while circling in the fighting stance, m/s. */
  stanceSpeed: 1.3,
  /** Arm's reach of a strike, and how far a lunge closes in on a locked target. */
  reach: { khanjar: 1.7, sword: 2.1 },
  lungeRange: 3.2,
} as const;

/** The 3-step chains. The khanjar is quick and light; the talwar's third cut is the big one. */
export const CHAIN: Readonly<Record<PlayerWeapon, readonly StrikeStep[]>> = {
  sword: [
    { hitAt: 0.15, duration: 0.42, damage: 30, lunge: 6 },
    { hitAt: 0.18, duration: 0.46, damage: 30, lunge: 6 },
    { hitAt: 0.3, duration: 0.7, damage: 45, lunge: 6 },
  ],
  khanjar: [
    { hitAt: 0.16, duration: 0.34, damage: 22, lunge: 6 },
    { hitAt: 0.12, duration: 0.3, damage: 22, lunge: 6 },
    { hitAt: 0.14, duration: 0.38, damage: 34, lunge: 6 },
  ],
};

/**
 * The khanjar is the close, deadly blade: its chain of three lands in ~1 s, and it executes any enemy
 * who is staggered or below this share of his health. The talwar keeps the longer reach and harder
 * hits, but stays a slower, more deliberate weapon.
 */
export const KHANJAR_EXECUTE_SHARE = 0.35;

export const COMBO = {
  /** A press this close to the end of a step is queued for the next one. */
  bufferWindow: 0.3,
  /** After a step ends, a press within this time continues the chain; later presses restart it. */
  linkWindow: 0.35,
} as const;

export const MOVES = {
  /** Counter-kill: attack pressed while blocking, from `lead` before a blow lands until `grace` after. */
  counter: { lead: 0.45, grace: 0.15, duration: 1.05, hitAt: 0.42 },
  /** Finishing a weakened enemy: a slower, certain killing cut. */
  finisher: { duration: 1.0, hitAt: 0.45 },
  /** The khanjar's execution of a staggered or badly hurt enemy: a quick, certain stab. */
  quickKill: { duration: 0.55, hitAt: 0.18 },
  /** The guard-breaking shove (kick / hilt strike). */
  shove: { duration: 0.55, hitAt: 0.22, reach: 1.9 },
  /** The evasive roll; blows pass through between `invulnerableFrom` and `invulnerableTo`. */
  dodge: { duration: 0.55, speed: 5.5, invulnerableFrom: 0, invulnerableTo: 0.42 },
  /** Flinch after taking a blow: controls locked, pushed back. */
  hurt: { duration: 0.45, pushSpeed: 3.4 },
  /** A blow on a raised block still rocks the player back a little. */
  blockRecoil: { duration: 0.28, pushSpeed: 1.4 },
} as const;

/** Black-flag-style chain kills: after a kill, the next attack on someone nearby and in front kills outright. */
export const STREAK = {
  window: 3,
  range: 5.5,
  /** Half-angle of the aim cone, radians. */
  cone: (55 * Math.PI) / 180,
  /** Dash time across the gap before the killing blow, s. */
  dash: 0.24,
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
    health: 100, windup: 0.75, swingImpact: 0.7, damage: 15, block: { sword: 0.3, khanjar: 0.2 }, dodge: 0,
    counterable: true, breaksBlock: false, steady: false, recover: 0.6, stagger: 1.4, approachSpeed: 2.6,
  },
  agile: {
    health: 70, windup: 0.45, swingImpact: 0.34, damage: 10, block: { sword: 0.1, khanjar: 0.1 }, dodge: 0.45,
    counterable: true, breaksBlock: false, steady: false, recover: 0.4, stagger: 1.1, approachSpeed: 3.4,
  },
  brute: {
    health: 180, windup: 1.05, swingImpact: 0.7, damage: 30, block: { sword: 0.65, khanjar: 0.6 }, dodge: 0,
    counterable: false, breaksBlock: true, steady: true, recover: 0.9, stagger: 1.7, approachSpeed: 2.2,
  },
  /** A weak melee fighter: the archer would rather stand off and shoot (see RANGED). */
  archer: {
    health: 60, windup: 0.9, swingImpact: 0.7, damage: 8, block: { sword: 0.1, khanjar: 0.1 }, dodge: 0,
    counterable: true, breaksBlock: false, steady: false, recover: 0.8, stagger: 1.4, approachSpeed: 2.2,
  },
};

export const ENEMY = {
  /** Fighters wait their turn on a ring this far from the player. */
  ringRadius: 2.8,
  /** The attacker steps in to this distance before winding up. */
  strikeDistance: 1.5,
  /** A blow connects if the player is still within this distance and in front when it lands. */
  hitReach: 2.3,
  /** Pause between one fighter's attack and the next fighter's wind-up. */
  attackGap: [0.6, 1.4] as const,
  /** How long a raised block is held. */
  blockHold: 0.8,
  /** Flinch after a hit that didn't kill. */
  hurt: 0.4,
  dodge: 0.45,
  /** A blocked blow knocks the attacker back this long, leaving him open to a counter. */
  recoil: 0.5,
  /** Hits while staggered do this much more damage. */
  staggerDamage: 1.5,
} as const;

/** Game feel. */
export const FEEL = {
  hitStop: 0.06,
  /** Time scale during hit-stop and the slow-motion beat. */
  hitStopScale: 0.04,
  slowMo: 0.55,
  slowMoScale: 0.3,
  /** Camera shake amplitude per event, m. */
  shakeHit: 0.06,
  shakeKill: 0.12,
  shakeHurt: 0.14,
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
