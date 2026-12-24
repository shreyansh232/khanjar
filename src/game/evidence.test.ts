import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { buildEvidence } from './evidence';
import type { Optional } from './fortRules';

describe('what can be brought home besides the book', () => {
  const clerk = { position: new Vector3(-155, 0, 21), alive: true };
  const mark = { dead: false };
  const done = new Set<Optional>();
  const [sacks, page] = buildEvidence({ clerk, markDead: () => mark.dead }, done);

  it('is the clerk’s word only once his master is dead, while the clerk lives, and only once', () => {
    const now = (): boolean => page.available(clerk.position);
    expect(now()).toBe(false);
    mark.dead = true;
    expect(now()).toBe(true);
    clerk.alive = false;
    expect(now()).toBe(false);
    clerk.alive = true;
    page.perform();
    expect(now()).toBe(false);
    expect([...done]).toEqual(['page']);
  });

  it('is found where the clerk stands now', () => {
    clerk.position.x = -153;
    expect(page.at().x).toBe(-153);
  });

  it('is the saltpetre at any time', () => {
    expect(sacks.available(clerk.position)).toBe(true);
    sacks.perform();
    expect(done.has('sacks')).toBe(true);
  });
});
