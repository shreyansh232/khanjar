// A tiny typed event bus for things that happen in the world, so systems such as audio and
// effects can react without the gameplay code knowing about them. Payload positions are world space.
// Add new events here with a clear name and payload; emitters and listeners share these types.

/** Why a guard who saw the player, or what he did, took against him. */
export type AlertReason = 'seen' | 'running' | 'roof' | 'climbing' | 'trespassing' | 'killing';

export interface Point { x: number; y: number; z: number }

export interface GameEvents {
  /** Player movement. `surface` is what was stood on: street, roof, plank or prop. */
  jump: { at: Point };
  /** `speed`: downward, at impact. `cushion`: what broke the fall (a hard one with 'none' hurts). */
  land: { at: Point; speed: number; surface: Surface; cushion?: 'none' | 'roll' | 'controlled' | 'soft' };
  roll: { at: Point };
  vault: { at: Point };
  /** A hand closed on a ledge while climbing (one per hand placement). */
  grip: { at: Point; hand: 'L' | 'R' };
  mantle: { at: Point };
  /** Mission flow. */
  missionState: { state: 'title' | 'stalk' | 'escape' | 'complete' | 'failed' };
  // Combat. Enemy archetypes: 'regular' | 'brute' (heavy, can't be countered) | 'agile' (dodges) | 'archer' (shoots).
  /** A blade (or fist) starts moving. `combo` is the step of the player's chain (1–3); 0 for enemy blows. */
  swing: { at: Point; weapon: Weapon; by: 'player' | 'guard'; combo: number };
  /** An enemy starts a telegraphed attack; the blow lands `seconds` later. `at` is the attacker. */
  windup: { at: Point; archetype: Archetype; seconds: number };
  /** A blow connected. `remaining` is the victim's health left (0 when lethal). */
  hit: {
    at: Point; weapon: Weapon; lethal: boolean; victim: 'guard' | 'civilian' | 'target' | 'player';
    damage: number; remaining: number;
  };
  /** Someone died. `stealth`: an unseen kill (unaware victim or drop attack). `streak`: kills in the current chain. */
  kill: {
    at: Point; victim: 'guard' | 'civilian' | 'target'; stealth: boolean; how: KillKind; weapon: Weapon; streak: number;
  };
  /** A guard raised his blade against the player's strike. */
  block: { at: Point; by: 'guard'; archetype: Archetype };
  /** The player's raised block turned an enemy blow aside (`broken`: a brute smashed through it anyway; `perfect`: raised at the last moment). */
  parry: { at: Point; weapon: Weapon; broken: boolean; perfect?: boolean };
  /** The player caught a blow and turned it into a counter, which `kills` or lays the man open. */
  counter: { at: Point; weapon: Weapon; archetype: Archetype; kills?: boolean };
  /** The player's shove (kick / hilt strike) landed; `staggered` when it broke a guard open. */
  guardBreak: { at: Point; archetype: Archetype; staggered: boolean };
  /** A dodge: the player's evasive roll, or an agile guard sidestepping a strike. */
  dodge: { at: Point; by: 'player' | 'guard' };
  /** The player took damage; `health` left out of `max` (0: dead). */
  playerHurt: { at: Point; damage: number; health: number; max: number };
  /** The player drew the other blade (`drawn`: in hand now, false when only selected while sheathed). */
  weaponSwitch: { at: Point; weapon: 'khanjar' | 'sword'; drawn: boolean };
  /** Open fighting began (a guard closed in on the player) / ended. */
  combatStart: { at: Point; enemies: number };
  combatEnd: { at: Point; outcome: 'won' | 'escaped' | 'died' };
  /** A guard spotted the player (`sight`), heard a shout, or saw a killing or its body. `at` is the guard. `reason`: what gave the player away. */
  alert: { at: Point; cause: 'sight' | 'shout' | 'body'; reason?: AlertReason };
  /** An alerted guard calls out to others within earshot. `at` is the shouter. */
  shout: { at: Point };
  /** A hunting guard gave up the chase. `at` is the guard. */
  lostTrail: { at: Point };
  /** A civilian panicked at a fight or a body. Throttled: one per scare. */
  civilianScream: { at: Point };
  // Ranged. Archers draw (the telegraph: `stage` 'start' then 'full'), loose, and the arrow ends somewhere.
  arrowDraw: { at: Point; stage: 'start' | 'full'; seconds: number };
  arrowLoose: { at: Point };
  /** An arrow in flight came within earshot of the player (its whoosh). */
  arrowNear: { at: Point };
  /** An arrow ended its flight: in the player, turned by a block, through a roll, or into the world. */
  arrowHit: { at: Point; target: 'player' | 'blocked' | 'dodged' | 'wall' | 'ground' };
  /** The player threw a knife (`at` is the hand). */
  throw: { at: Point };
  /** A thrown knife ended its flight: `lethal` when it killed. */
  knifeHit: { at: Point; target: 'guard' | 'civilian' | 'target' | 'wall' | 'ground'; lethal: boolean };
  /** The player picked knives up; `count` is what he carries now. */
  knifePickup: { at: Point; count: number };
  // Story. Play is frozen between start and end (audio can duck under the scene).
  cutsceneStart: { scene: CutsceneId };
  cutsceneEnd: { scene: CutsceneId; skipped: boolean };
  /** A scene, or the level, asks for a sound: a bank of audio/banks.ts, or `music:<phrase>` of the score (`music:` alone: let it go), or how much of the `world` stays audible (`gain`). */
  sceneCue: { sound: string; at?: Point; gain?: number; rate?: number };
  /** Play stopped or resumed (pause menu, lost focus): the world is frozen while `paused`. */
  pause: { paused: boolean };
  /** A foot touched the ground (`speed`: ground speed, m/s; `by`: whose). */
  footstep: { at: Point; surface: Surface; speed: number; by: 'player' | 'npc' };
}

/** The in-engine scenes: the opening, the pigeon over the qila, meeting the mark, his last words, and the report at the safehouse. */
export type CutsceneId = 'prologue' | 'pigeon' | 'seal' | 'target' | 'kill' | 'ending';
/** How a kill happened, for presentation (sound, camera). */
export type KillKind = 'stealth' | 'drop' | 'strike' | 'counter' | 'finisher' | 'streak';
export type Archetype = 'regular' | 'brute' | 'agile' | 'archer';
export type Surface = 'street' | 'roof' | 'plank' | 'prop';
export type Weapon = 'khanjar' | 'sword' | 'fists';
type Listener<K extends keyof GameEvents> = (payload: GameEvents[K]) => void;

class EventBus {
  private readonly listeners = new Map<keyof GameEvents, Set<Listener<never>>>();

  on<K extends keyof GameEvents>(name: K, listener: Listener<K>): () => void {
    const set = this.listeners.get(name) ?? new Set();
    set.add(listener as Listener<never>);
    this.listeners.set(name, set);
    return () => set.delete(listener as Listener<never>);
  }

  emit<K extends keyof GameEvents>(name: K, payload: GameEvents[K]): void {
    for (const listener of this.listeners.get(name) ?? []) (listener as Listener<K>)(payload);
  }
}

/** The game's single event bus. */
export const events = new EventBus();
