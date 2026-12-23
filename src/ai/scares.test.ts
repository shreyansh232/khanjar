import { describe, expect, it } from 'vitest';
import { ScareLog } from './scares';

const HERE = { x: 0, z: 0 };

describe('ScareLog', () => {
  it('startles once for a long fight, however often the crowd is told to clear', () => {
    const log = new ScareLog();
    let outcries = 0;
    for (let t = 0; t < 60; t += 1.5) {
      if (log.startles({ x: t / 10, z: 0 })) outcries++;
      log.tick(1.5);
    }
    expect(outcries).toBe(1);
  });

  it('startles again after twenty quiet seconds', () => {
    const log = new ScareLog();
    expect(log.startles(HERE)).toBe(true);
    log.tick(15);
    expect(log.startles(HERE)).toBe(false);
    log.tick(19);
    expect(log.startles(HERE)).toBe(false);
    log.tick(20.5);
    expect(log.startles(HERE)).toBe(true);
  });

  it('treats trouble in another street as its own scare', () => {
    const log = new ScareLog();
    log.startles(HERE);
    expect(log.startles({ x: 50, z: 0 })).toBe(true);
  });

  it('forgets everything on clear', () => {
    const log = new ScareLog();
    log.startles(HERE);
    log.clear();
    expect(log.startles(HERE)).toBe(true);
  });
});
