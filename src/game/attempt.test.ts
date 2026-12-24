import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Attempt, keepAttempt, takeAttempt } from './attempt';

const attempt: Attempt = {
  scenes: ['prologue'],
  knowledge: {
    checkpoint: { step: 'palace', label: 'inside the walls', at: { x: -110, y: 0, z: 4 }, yaw: 1, state: 'stalk', performed: ['cells'], tally: {} as never },
    record: {} as never, flown: true, known: ['drain'], heard: ['drain'], death: null,
  },
};

describe('an attempt that outlives the page', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value), removeItem: (key: string) => store.delete(key),
    });
  });

  it('is there for the next page, and only for that one', () => {
    keepAttempt(attempt);
    expect(takeAttempt()).toEqual(attempt);
    expect(takeAttempt()).toBeNull();
  });

  it('is forgotten rather than in the way when the browser keeps nothing', () => {
    vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    expect(() => keepAttempt(attempt)).not.toThrow();
    expect(takeAttempt()).toBeNull();
  });

  it('is a new start when what was kept cannot be read', () => {
    store.set('khanjar.attempt', '{"scenes":');
    expect(takeAttempt()).toBeNull();
  });
});
