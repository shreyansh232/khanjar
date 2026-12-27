// Which way out Zorawar holds, and what he says.
import { describe, expect, it } from 'vitest';
import { captainLine, DOORS, wayToHold } from './captainRules';
import { insideWalls } from './places';

const all = ['gate', 'drain', 'postern'] as const;

describe('the way he holds', () => {
  it('is the one nearest to Arman among those open', () => {
    expect(wayToHold(all, { x: -80, z: 0 }, null)).toBe('gate');
    expect(wayToHold(all, { x: -104, z: -20 }, null)).toBe('drain');
    expect(wayToHold(all, { x: -135, z: 20 }, null)).toBe('postern');
    expect(wayToHold(['gate', 'drain'], { x: -135, z: 20 }, null)).toBe('drain');
  });

  it('is not changed for a way only a little nearer', () => {
    const between = { x: -90, z: -12 };
    expect(wayToHold(all, between, 'gate')).toBe('gate');
    expect(wayToHold(all, between, 'drain')).toBe('drain');
    expect(wayToHold(all, { x: -104, z: -22 }, 'gate')).toBe('drain');
  });

  it('is stood in from inside the walls', () => {
    for (const door of Object.values(DOORS)) expect(insideWalls(door.at)).toBe(true);
  });
});

describe('his line', () => {
  it('knows whether he let Arman in', () => {
    expect(captainLine(true)).toMatch(/under my gate with a dead man’s seal/);
    expect(captainLine(false)).toMatch(/Nobody came in by my gate/);
  });
});
