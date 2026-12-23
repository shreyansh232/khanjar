// What the player can tune, kept between visits: sound level, look speed and picture quality.
// Systems read `settings.values` each frame or subscribe with `settings.onChange`.

export type Quality = 'high' | 'medium' | 'low';

export interface SettingsValues {
  /** Master volume, 0 to 1. */
  volume: number;
  /** Multiplier on mouse and stick look speed, 0.2 to 3. */
  sensitivity: number;
  quality: Quality;
}

export const DEFAULT_SETTINGS: Readonly<SettingsValues> = { volume: 0.8, sensitivity: 1, quality: 'high' };

const STORAGE_KEY = 'khanjar.settings';
const QUALITIES: readonly Quality[] = ['high', 'medium', 'low'];

/** Keeps every field inside its range; anything missing or malformed falls back to the default. */
export function sanitize(raw: unknown): SettingsValues {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof SettingsValues, unknown>>;
  return {
    volume: inRange(r.volume, 0, 1, DEFAULT_SETTINGS.volume),
    sensitivity: inRange(r.sensitivity, 0.2, 3, DEFAULT_SETTINGS.sensitivity),
    quality: QUALITIES.find((q) => q === r.quality) ?? DEFAULT_SETTINGS.quality,
  };
}

function inRange(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

class Settings {
  private current = load();
  private readonly listeners = new Set<(values: Readonly<SettingsValues>) => void>();

  get values(): Readonly<SettingsValues> { return this.current; }

  set(change: Partial<SettingsValues>): void {
    this.current = sanitize({ ...this.current, ...change });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.current));
    } catch {
      // Storage can be blocked (private windows): the change still holds for this visit.
    }
    for (const listener of this.listeners) listener(this.current);
  }

  onChange(listener: (values: Readonly<SettingsValues>) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

function load(): SettingsValues {
  try {
    return sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export const settings = new Settings();
