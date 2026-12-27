import { describe, expect, it } from 'vitest';
import { FORT_PLAN } from '../world/fortPlan';
import { type Approach, CHALLENGE, LET_BY, WORD, WORD_TALK, WordAtGate } from './wordRules';

const DT = 1 / 30;
const coming: Approach = { known: true, calm: true, away: 5, before: true, seen: true };

/** A gate, and `stand`: so long as `change` has him. */
function gate() {
  const rules = new WordAtGate();
  const stand = (seconds: number, change: Partial<Approach> = {}) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) rules.update(DT, { ...coming, ...change });
    return rules.phase;
  };
  return { rules, stand };
}

describe('the word at the inner gate', () => {
  it('is asked only of a calm man who has heard it and comes to it on the ground, in sight', () => {
    const { rules, stand } = gate();
    for (const not of [{ known: false }, { calm: false }, { before: false }, { seen: false }, { away: WORD.hail + 1 }]) {
      expect(stand(0.5, not)).toBe('none');
    }
    expect(stand(0.5)).toBe('hailed');
    expect(rules.line?.text).toBe(CHALLENGE[0].text);
    expect(rules.halting).toBe(true);
  });

  it('is given by E, talked through in the story’s order, and lets him by', () => {
    const { rules, stand } = gate();
    stand(1);
    rules.give();
    const said: string[] = [];
    for (let time = 0; time < LET_BY + 3; time += DT) {
      stand(DT, { away: 2.5 });
      if (rules.line && said.at(-1) !== rules.line.text) said.push(rules.line.text);
    }
    expect(said).toEqual(WORD_TALK.map((l) => l.text));
    expect(rules.phase).toBe('passed');
  });

  it('is not asked of a porter putting his load down at the magazine', () => {
    const [x, z] = FORT_PLAN.porterRoute.at(-1)!;
    const beat = FORT_PLAN.patrols.find((p) => p.inner)!.points;
    for (const [bx, bz] of beat) expect(Math.hypot(x - bx, z - bz)).toBeGreaterThan(WORD.hail + 1);
  });

  it('cannot be given unasked', () => {
    const { rules } = gate();
    rules.give();
    expect(rules.phase).toBe('none');
  });

  it('keeps the guards from him while he walks up, and no longer once his patience has run out', () => {
    const { rules, stand } = gate();
    expect(rules.waits({ ...coming, away: 20 })).toBe(true);
    expect(stand(WORD.patience + 0.5)).toBe('none');
    expect(rules.waits(coming)).toBe(false);
    expect(stand(2)).toBe('none');
    stand(0.1, { away: WORD.forget + 1 });
    expect(stand(0.5)).toBe('hailed');
  });

  it('is dropped, with no grudge, when the man at the gate is called away', () => {
    const { stand } = gate();
    stand(1);
    expect(stand(0.1, { known: false })).toBe('none');
    expect(stand(0.1)).toBe('hailed');
  });

  it('makes a stranger of a man who runs, asked or already let by', () => {
    const { rules, stand } = gate();
    stand(1);
    expect(stand(0.1, { calm: false })).toBe('none');
    expect(rules.waits(coming)).toBe(false);
    rules.reset();
    stand(1);
    rules.give();
    expect(stand(LET_BY + 1, { away: 2 })).toBe('passed');
    expect(rules.waits({ ...coming, before: false })).toBe(true);
    expect(stand(0.1, { calm: false, away: 3 })).toBe('none');
  });

  it('is broken off by a man who walks away, and begun again when he comes back', () => {
    const { rules, stand } = gate();
    stand(1);
    rules.give();
    expect(stand(0.2, { away: WORD.breakOff + 0.5 })).toBe('none');
    expect(stand(0.5, { away: WORD.breakOff + 0.5 })).toBe('none');
    expect(stand(0.5, { away: WORD.breakOff - 1 })).toBe('hailed');
  });
});
