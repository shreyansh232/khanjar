import { describe, expect, it } from 'vitest';
import { EnemyFighter } from './fighter';
import { ARCHETYPES, CHAIN, ENEMY, MOVES, PARRY, READ } from './tuning';

/** Rolls that never defend (1) or always pick the first defence (0). */
const never = (): number => 0.999;
const always = (): number => 0;

function stepFor(f: EnemyFighter, seconds: number, dt = 0.01): number {
  let impacts = 0;
  for (let t = 0; t < seconds - 1e-9; t += dt) if (f.step(dt) === 'impact') impacts++;
  return impacts;
}

describe('EnemyFighter attack', () => {
  it('winds up, lands one blow, recovers and is ready again', () => {
    const f = new EnemyFighter('regular', never);
    expect(f.beginAttack()).toBe(true);
    expect(f.attacking).toBe(true);
    expect(stepFor(f, ARCHETYPES.regular.windup - 0.05)).toBe(0);
    expect(stepFor(f, 0.1)).toBe(1);
    stepFor(f, ARCHETYPES.regular.recover + 0.05);
    expect(f.state).toBe('ready');
    expect(f.attacking).toBe(false);
  });

  it('is counterable only in the last moments of the wind-up', () => {
    const f = new EnemyFighter('regular', never);
    f.beginAttack();
    expect(f.counterable).toBe(false);
    stepFor(f, ARCHETYPES.regular.windup - MOVES.counter.lead + 0.02);
    expect(f.counterable).toBe(true);
  });

  it('stays counterable briefly after a blocked blow', () => {
    const f = new EnemyFighter('regular', never);
    f.beginAttack();
    stepFor(f, ARCHETYPES.regular.windup + 0.01);
    f.blocked();
    expect(f.counterable).toBe(true);
    stepFor(f, MOVES.counter.grace + 0.02);
    expect(f.counterable).toBe(false);
  });

  it('falls to a counter out of a perfect parry, whether the blow has met the blade or is about to', () => {
    const parried = new EnemyFighter('regular', never);
    parried.beginAttack();
    parried.blocked(true);
    expect(parried.fallsToCounter(PARRY.window)).toBe(true);
    const coming = new EnemyFighter('regular', never);
    coming.beginAttack();
    stepFor(coming, ARCHETYPES.regular.windup - PARRY.window + 0.05);
    expect(coming.fallsToCounter(0.02)).toBe(true);
    expect(coming.fallsToCounter(0.3)).toBe(false);
  });

  it('survives a counter out of a plain block, reeling long enough for one more cut', () => {
    const f = new EnemyFighter('regular', never);
    f.beginAttack();
    f.blocked();
    expect(f.fallsToCounter(0.5)).toBe(false);
    f.seize();
    expect(f.receive({ weapon: 'sword', damage: MOVES.counter.wound, opens: true })).toBe('hit');
    expect(f.health).toBe(ARCHETYPES.regular.health - MOVES.counter.wound);
    stepFor(f, MOVES.counter.duration - MOVES.counter.hitAt + CHAIN.sword[0].hitAt + 0.1);
    expect(f.state).toBe('stagger');
    expect(f.fallsToCounter(0.5)).toBe(false);
  });

  it.each(['regular', 'agile'] as const)('falls to any counter while the first lesson stands (%s)', (kind) => {
    const f = new EnemyFighter(kind, never);
    f.beginAttack();
    f.easeForLesson();
    expect(f.fallsToCounter(0.5)).toBe(true);
    const brute = new EnemyFighter('brute', never);
    brute.easeForLesson();
    expect(brute.health).toBe(ARCHETYPES.brute.health);
  });

  it('a brute can never be countered', () => {
    const f = new EnemyFighter('brute', never);
    f.beginAttack();
    stepFor(f, ARCHETYPES.brute.windup - 0.05);
    expect(f.counterable).toBe(false);
  });
});

describe('EnemyFighter defence', () => {
  it('takes four to six plain hits in a row to kill a regular guard', () => {
    const f = new EnemyFighter('regular', never);
    expect(f.receive({ weapon: 'sword', damage: 30 })).toBe('hit');
    expect(f.state).toBe('hurt');
    let cuts = 1;
    for (; f.alive && cuts < 10; cuts++) {
      stepFor(f, ENEMY.hurt + 0.01);
      f.receive({ weapon: 'sword', damage: 30 });
    }
    expect(cuts).toBeGreaterThanOrEqual(4);
    expect(cuts).toBeLessThanOrEqual(6);
  });

  it('blocks when the roll says so, and keeps blocking while the block is held', () => {
    const f = new EnemyFighter('regular', always);
    expect(f.receive({ weapon: 'sword', damage: 30 })).toBe('blocked');
    expect(f.receive({ weapon: 'sword', damage: 30 })).toBe('blocked');
    expect(f.health).toBe(ARCHETYPES.regular.health);
  });

  it('the agile fighter sidesteps', () => {
    const f = new EnemyFighter('agile', always);
    expect(f.receive({ weapon: 'sword', damage: 30 })).toBe('dodged');
  });

  it('cannot defend while winding up, and a hit interrupts a regular wind-up', () => {
    const f = new EnemyFighter('regular', always);
    f.beginAttack();
    expect(f.receive({ weapon: 'khanjar', damage: 18 })).toBe('hit');
    expect(f.attacking).toBe(false);
  });

  it('a brute keeps swinging through hits', () => {
    const f = new EnemyFighter('brute', always);
    f.beginAttack();
    f.receive({ weapon: 'sword', damage: 30 });
    expect(f.state).toBe('windup');
  });

  it('certain strikes kill outright', () => {
    const f = new EnemyFighter('brute', always);
    expect(f.receive({ weapon: 'khanjar', damage: 1, certain: true })).toBe('killed');
  });
});

describe('EnemyFighter under pressure', () => {
  const heavy = { weapon: 'sword', damage: 30, strain: 0.6 } as const;

  it('a raised guard is battered down by blow after blow, unless it gets a rest', () => {
    const f = new EnemyFighter('regular', always);
    expect(f.receive(heavy)).toBe('blocked');
    expect(f.receive(heavy)).toBe('broken');
    expect(f.state).toBe('stagger');
    const rested = new EnemyFighter('regular', always);
    rested.receive(heavy);
    stepFor(rested, ENEMY.strainEases + 0.1);
    expect(rested.receive(heavy)).toBe('blocked');
  });

  it('a hard blow keeps him reeling longer than a light one', () => {
    const f = new EnemyFighter('regular', never);
    f.receive({ weapon: 'sword', damage: 30, force: 1.5 });
    stepFor(f, ENEMY.hurt + 0.05);
    expect(f.state).toBe('hurt');
    stepFor(f, ENEMY.hurtHard - ENEMY.hurt);
    expect(f.state).toBe('ready');
  });

  it('a perfect parry leaves him open longer, to a counter too', () => {
    const f = new EnemyFighter('regular', never);
    f.beginAttack();
    f.blocked(true);
    expect(f.state).toBe('stagger');
    stepFor(f, PARRY.counter - 0.05);
    expect(f.counterable).toBe(true);
    stepFor(f, 0.1);
    expect(f.counterable).toBe(false);
  });
});

describe('EnemyFighter guard break', () => {
  it('a shove staggers a blocking guard, who then takes extra damage', () => {
    const f = new EnemyFighter('regular', always);
    f.receive({ weapon: 'sword', damage: 30 });
    expect(f.shove()).toBe('staggered');
    f.receive({ weapon: 'sword', damage: 30 });
    expect(f.health).toBe(ARCHETYPES.regular.health - 30 * ENEMY.staggerDamage);
    expect(f.state).toBe('stagger');
  });

  it('opens a brute even mid-swing', () => {
    const f = new EnemyFighter('brute', never);
    f.beginAttack();
    expect(f.shove()).toBe('staggered');
    expect(f.attacking).toBe(false);
  });

  it('only pushes an open regular guard', () => {
    expect(new EnemyFighter('regular', never).shove()).toBe('shoved');
  });

  it('finishable when one more blow kills and he is not defending', () => {
    const f = new EnemyFighter('regular', never);
    f.health = 20;
    expect(f.finishable(30)).toBe(true);
    expect(f.finishable(10)).toBe(false);
  });
});

describe('EnemyFighter khanjar execution', () => {
  it('a khanjar finishes a staggered or badly hurt regular, a talwar only by raw damage', () => {
    const f = new EnemyFighter('regular', never);
    expect(f.finishable(22, 'khanjar')).toBe(false);
    f.health = 30;
    expect(f.finishable(22, 'khanjar')).toBe(true);
    expect(f.finishable(22, 'sword')).toBe(false);
    f.reset();
    f.state = 'stagger';
    expect(f.finishable(22, 'khanjar')).toBe(true);
  });

  it('a brute is executed only when staggered', () => {
    const f = new EnemyFighter('brute', never);
    f.health = 40;
    expect(f.finishable(20, 'khanjar')).toBe(false);
    f.state = 'stagger';
    expect(f.finishable(20, 'khanjar')).toBe(true);
  });

  it('never executes a defending fighter', () => {
    const f = new EnemyFighter('regular', never);
    f.health = 10;
    f.state = 'block';
    expect(f.finishable(22, 'khanjar')).toBe(false);
  });
});

describe('EnemyFighter reading a rhythm', () => {
  /** A cut that does next to nothing, so that only his defence is tested. */
  const tap = { weapon: 'sword' as const, damage: 1 };
  /** Rolls just short of blocking a first cut. */
  const unlucky = (): number => ARCHETYPES.regular.block.sword + 0.05;

  it('blocks a cut he would have missed once he has seen one like it, but not after a pause', () => {
    const f = new EnemyFighter('regular', unlucky);
    expect(f.receive(tap)).toBe('hit');
    stepFor(f, ENEMY.hurt + 0.05);
    expect(f.receive(tap)).toBe('blocked');
    stepFor(f, READ.memory + 0.1);
    expect(f.receive(tap)).toBe('hit');
  });

  it('answers a block with a quick cut of his own; a brute does not', () => {
    const f = new EnemyFighter('regular', always);
    expect(f.answer()).toBe(false);
    f.receive(tap);
    expect(f.answer()).toBe(true);
    expect(f.windupLeft).toBe(READ.answer);
    expect(stepFor(f, READ.answer + 0.02)).toBe(1);
    const brute = new EnemyFighter('brute', always);
    brute.receive(tap);
    expect(brute.answer()).toBe(false);
  });

  it('is knocked out of his wind-up by a first cut, not by one more of a string', () => {
    const f = new EnemyFighter('regular', never);
    f.beginAttack();
    f.receive(tap);
    expect(f.state).toBe('hurt');
    f.receive(tap);
    stepFor(f, ENEMY.hurt + 0.05);
    f.beginAttack();
    f.receive(tap);
    expect(f.state).toBe('windup');
  });

  it('is only grazed past a whole chain, later when he fights alone', () => {
    const hurtBy = (alone: boolean): number => {
      const f = new EnemyFighter('regular', never);
      for (let i = 1; i < READ.knows; i++) f.receive({ ...tap, alone });
      const before = f.health;
      f.receive({ ...tap, damage: 10, alone });
      return before - f.health;
    };
    expect(hurtBy(false)).toBe(10 * READ.graze);
    expect(hurtBy(true)).toBe(10);
  });
});
