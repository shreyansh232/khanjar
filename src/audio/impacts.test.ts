import { describe, expect, it } from 'vitest';
import { heft, impactLayers, type Blow } from './impacts';

const cut: Blow = { weapon: 'sword', damage: 35, lethal: false, onPlayer: false, archetype: 'regular' };
const banks = (blow: Partial<Blow>): string[] => impactLayers({ ...cut, ...blow }).map((l) => l.bank);

describe('impactLayers', () => {
  it('cuts cloth on an ordinary guard and rings on a mailed brute', () => {
    expect(banks({})).toEqual(['hit_body', 'hit_cut', 'hit_cloth']);
    expect(banks({ archetype: 'brute' })).toEqual(['hit_body', 'hit_cut', 'hit_mail']);
  });
  it('breaks bone only on a killing cut with the talwar, never on the player', () => {
    expect(banks({ lethal: true })).toContain('hit_bone');
    expect(banks({ lethal: true, weapon: 'khanjar' })).not.toContain('hit_bone');
    expect(banks({ lethal: true, onPlayer: true })).not.toContain('hit_bone');
  });
  it('has no blade in it when the blow is a fist', () => {
    expect(banks({ weapon: 'fists' })).toEqual(['hit_body', 'cloth']);
  });
  it('sounds heavier and lower the harder the blow', () => {
    const [light] = impactLayers({ ...cut, damage: 12 });
    const [heavy] = impactLayers({ ...cut, damage: 70 });
    expect(heavy.gain).toBeGreaterThan(light.gain);
    expect(heavy.rate!).toBeLessThan(light.rate!);
    expect(heft({ damage: 5, lethal: true })).toBe(1);
  });
});
