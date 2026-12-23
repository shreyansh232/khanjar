import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, sanitize, settings } from './settings';

describe('settings', () => {
  it('falls back to defaults for missing or malformed values', () => {
    for (const raw of [null, undefined, 'junk', 7, {}, { volume: 'loud', sensitivity: NaN, quality: 'ultra' }]) {
      expect(sanitize(raw)).toEqual(DEFAULT_SETTINGS);
    }
  });

  it('clamps numbers into range and keeps valid values', () => {
    expect(sanitize({ volume: 4, sensitivity: 0, quality: 'low' })).toEqual({ volume: 1, sensitivity: 0.2, quality: 'low' });
    expect(sanitize({ volume: 0 }).volume).toBe(0);
  });

  it('tells listeners about a change until they unsubscribe', () => {
    const heard = vi.fn();
    const stop = settings.onChange(heard);
    settings.set({ volume: 0.3 });
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ volume: 0.3 }));
    stop();
    settings.set({ volume: 0.5 });
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
