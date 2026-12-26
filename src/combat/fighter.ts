// Pure melee state of one enemy: health, the telegraphed attack (wind-up → blow → recovery),
// blocking and dodging the player's strikes, flinching, and a broken guard. Movement is the caller's job.
import {
  ARCHETYPES, type Archetype, type ArchetypeStats, ENEMY, HARD_BLOW, KHANJAR_EXECUTE_SHARE, MOVES, PARRY, type PlayerWeapon,
  READ,
} from './tuning';

export type FighterState =
  | 'ready' | 'windup' | 'recover' | 'recoil' | 'block' | 'dodge' | 'hurt' | 'stagger' | 'seized' | 'dead';

export interface IncomingStrike {
  weapon: PlayerWeapon;
  damage: number;
  /** Killing counters, finishers, chain kills and stealth kills can't be defended against. */
  certain?: boolean;
  /** A counter that only wounds: it goes through any guard and leaves him reeling. */
  opens?: boolean;
  /** How hard it rocks him (1 and up staggers), and its strain on a raised guard. */
  force?: number;
  strain?: number;
  /** Nobody fights beside him: hard-pressed, he reads the player more slowly. */
  alone?: boolean;
}

/** `broken`: he had his blade up, and the blow battered it down. */
export type StrikeResult = 'blocked' | 'broken' | 'dodged' | 'hit' | 'killed';
export type ShoveResult = 'staggered' | 'shoved' | 'shrugged';

/** States in which the fighter can still raise a block or sidestep. */
const CAN_DEFEND: ReadonlySet<FighterState> = new Set(['ready', 'block']);

export class EnemyFighter {
  state: FighterState = 'ready';
  health: number;
  private timer = 0;
  private sinceBlocked = Infinity;
  /** The last block that turned him aside was a perfect parry. */
  private parried = false;
  /** How long after the last block a counter still catches him, s. */
  private counterFor: number = MOVES.counter.grace;
  /** Strain on his guard so far, 0..1, and how long since the last blow on it. */
  private strain = 0;
  private sinceStrained = Infinity;
  /** Strikes at him lately, and how long since the last. */
  private pressed = 0;
  private sincePressed = Infinity;
  /** The wind-up under way is the quick answer to a blow he blocked. */
  answering = false;

  constructor(readonly archetype: Archetype, private readonly rand: () => number = Math.random) {
    this.health = this.stats.health;
  }

  get stats(): ArchetypeStats {
    return ARCHETYPES[this.archetype];
  }

  get alive(): boolean {
    return this.state !== 'dead';
  }

  /** Mid-attack: winding up, recovering from the blow, or knocked back by a block. Holds the attack turn. */
  get attacking(): boolean {
    return this.state === 'windup' || this.state === 'recover' || this.state === 'recoil';
  }

  /** The player is cutting at him right now: he defends himself first, and leaves the next blow to his friends. */
  get underTheBlade(): boolean {
    return this.sincePressed <= READ.handsFull;
  }

  /** A counter begun now would kill him, by a blade that has been up for `blockedFor` s: he is parried, or about to be, or has little left. */
  fallsToCounter(blockedFor: number): boolean {
    const perfect = this.state === 'windup' ? blockedFor + this.timer <= PARRY.window : this.parried;
    return perfect || this.health <= MOVES.counter.wound;
  }

  /** The first lesson says "Then strike", so while it stands a counter fells him, however early the blade went up. */
  easeForLesson(): void {
    if (this.stats.counterable) this.health = Math.min(this.health, MOVES.counter.wound);
  }

  /** Seconds until the blow lands while winding up; Infinity otherwise. */
  get windupLeft(): number {
    return this.state === 'windup' ? this.timer : Infinity;
  }

  /** A counter pressed now would catch this blow (about to land, or just turned aside by a block). */
  get counterable(): boolean {
    if (!this.stats.counterable) return false;
    if (this.state === 'windup') return this.timer <= MOVES.counter.lead;
    return (this.state === 'recoil' || this.state === 'stagger') && this.sinceBlocked <= this.counterFor;
  }

  /**
   * Not defending, and either low enough that `damage` finishes him or (khanjar only) open to an execution:
   * staggered, or an ordinary fighter below the execute share of his health.
   */
  finishable(damage: number, weapon: PlayerWeapon = 'sword'): boolean {
    if (!this.alive || this.state === 'block' || this.state === 'dodge') return false;
    if (this.health <= this.scaled(damage)) return true;
    if (weapon !== 'khanjar') return false;
    return this.state === 'stagger' || (!this.stats.steady && this.health <= this.stats.health * KHANJAR_EXECUTE_SHARE);
  }

  reset(): void {
    this.state = 'ready';
    this.health = this.stats.health;
    this.timer = 0;
    this.strain = this.pressed = 0;
    this.parried = false;
    this.answering = false;
    this.sinceBlocked = this.sinceStrained = this.sincePressed = Infinity;
  }

  /** Starts the telegraphed wind-up (only from 'ready'). */
  beginAttack(): boolean {
    if (this.state !== 'ready') return false;
    this.answering = false;
    this.enter('windup', this.stats.windup);
    return true;
  }

  /** Straight from a block, or from the last of too many cuts, into a quick cut back; false for a man too heavy for it. */
  answer(): boolean {
    const trades = this.state === 'hurt' && this.pressed >= READ.knows;
    if (this.stats.breaksBlock || (this.state !== 'block' && !trades)) return false;
    this.answering = true;
    this.enter('windup', READ.answer);
    return true;
  }

  /** He has left the fight: a blow half swung is dropped, or it would land unannounced when he came back to it. */
  standDown(): void {
    if (this.attacking) this.state = 'ready';
  }

  /** Advances timers; returns 'impact' on the frame the blow lands. */
  step(dt: number): 'impact' | null {
    this.sinceBlocked += dt;
    this.sinceStrained += dt;
    this.sincePressed += dt;
    if (this.state === 'ready' || this.state === 'seized' || this.state === 'dead') return null;
    this.timer -= dt;
    if (this.timer > 0) return null;
    if (this.state === 'windup') {
      this.enter('recover', this.stats.recover);
      return 'impact';
    }
    this.state = 'ready';
    return null;
  }

  /** The player turned the blow aside: knocked back and briefly open to a counter. A `perfect` parry leaves him reeling. */
  blocked(perfect = false): void {
    if (perfect) this.enter('stagger', PARRY.stagger);
    else this.enter('recoil', ENEMY.recoil);
    this.parried = perfect;
    this.counterFor = perfect ? PARRY.counter : MOVES.counter.grace;
    this.sinceBlocked = 0;
  }

  receive(strike: IncomingStrike): StrikeResult {
    if (!this.alive) return 'killed';
    if (strike.certain) return this.die();
    if (strike.opens) return this.laidOpen(strike.damage);
    this.pressed = this.sincePressed > READ.memory ? 1 : this.pressed + (strike.alone ? READ.alone : 1);
    this.sincePressed = 0;
    if (CAN_DEFEND.has(this.state)) {
      const defence = this.defend(strike.weapon, strike.strain ?? 0);
      if (defence) return defence;
    }
    this.health -= this.scaled(strike.damage);
    if (this.health <= 0) return this.die();
    const keepsSwinging = this.state === 'windup' && (this.stats.steady || this.answering || this.reads);
    const hard = (strike.force ?? 0) >= HARD_BLOW;
    if (!keepsSwinging && this.state !== 'stagger') this.enter('hurt', hard ? ENEMY.hurtHard : ENEMY.hurt);
    return 'hit';
  }

  private laidOpen(damage: number): StrikeResult {
    this.health -= damage;
    if (this.health <= 0) return this.die();
    this.enter('stagger', this.stats.stagger);
    return 'hit';
  }

  /** The guard break: smashes a raised block (or a brute's stance, even mid-swing) open; otherwise a push. */
  shove(): ShoveResult {
    if (!this.alive || this.state === 'seized') return 'shrugged';
    const bruteOpening = this.stats.steady && (this.state === 'ready' || this.state === 'windup');
    if (this.state === 'block' || bruteOpening) {
      this.enter('stagger', this.stats.stagger);
      return 'staggered';
    }
    if (this.stats.steady) return 'shrugged';
    this.enter('hurt', ENEMY.hurt);
    return 'shoved';
  }

  /** Caught in a counter or finisher: frozen until the killing blow lands. */
  seize(): void {
    if (this.alive) this.state = 'seized';
  }

  /** The blow he was caught for never came: he is back on his guard. */
  letGo(): void {
    if (this.state === 'seized') this.state = 'ready';
  }

  kill(): void {
    this.die();
  }

  /** He has the measure of the player's rhythm. */
  private get reads(): boolean {
    return this.pressed >= READ.steels;
  }

  private defend(weapon: PlayerWeapon, strain: number): StrikeResult | null {
    if (this.state === 'block') return this.takeOnGuard(strain);
    const roll = this.rand();
    const { dodge, block } = this.stats;
    const read = Math.max(0, Math.min(READ.most - dodge - block[weapon], (this.pressed - 1) * READ.each));
    const slip = dodge > 0 ? dodge + read : 0;
    if (roll < slip) {
      this.enter('dodge', ENEMY.dodge);
      return 'dodged';
    }
    if (roll < dodge + block[weapon] + read) {
      return this.takeOnGuard(strain);
    }
    return null;
  }

  /** The blow meets his blade: each one strains his guard until it is battered down. */
  private takeOnGuard(strain: number): StrikeResult {
    this.strain = (this.sinceStrained > ENEMY.strainEases ? 0 : this.strain) + strain * (this.reads ? READ.braced : 1);
    this.sinceStrained = 0;
    if (this.strain < 1) {
      this.enter('block', ENEMY.blockHold);
      return 'blocked';
    }
    this.strain = 0;
    this.enter('stagger', ENEMY.broken);
    return 'broken';
  }

  private scaled(damage: number): number {
    if (this.state === 'stagger') return damage * ENEMY.staggerDamage;
    return this.pressed >= READ.knows && this.sincePressed <= READ.memory ? damage * READ.graze : damage;
  }

  private die(): StrikeResult {
    this.state = 'dead';
    this.health = 0;
    return 'killed';
  }

  private enter(state: FighterState, seconds: number): void {
    this.state = state;
    this.timer = seconds;
  }
}
