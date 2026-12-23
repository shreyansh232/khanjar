// How a place and a distance change a sound, as plain numbers: what the air and a wall take out of it, and which
// kind of space the listener stands in. Pure, so it is all unit-tested; surroundings.ts measures, reverb.ts renders.

/** Kinds of space with a sound of their own. */
export type Space = 'open' | 'street' | 'court' | 'hall' | 'room' | 'tunnel';

/** What the listener's surroundings measure: 0..1 of the sky in view, and the distances to walls and ceiling, m. */
export interface Surroundings {
  readonly sky: number;
  /** Mean distance to the walls around, capped at the probe's reach. */
  readonly width: number;
  /** Narrowest way across. */
  readonly narrow: number;
  readonly ceiling: number;
}

export function spaceOf({ sky, width, narrow, ceiling }: Surroundings): Space {
  if (sky < 0.35) {
    if (narrow < 3.2 && ceiling < 4.5 && width > narrow * 1.3) return 'tunnel';
    return width > 7 || ceiling > 5.5 ? 'hall' : 'room';
  }
  if (width > 17) return 'open';
  return narrow < 11 ? 'street' : 'court';
}

/** The reverb of each space: how much of a sound comes back, how long it rings, how dark and how late it is. */
export interface Echo { readonly wet: number; readonly seconds: number; readonly brightness: number; readonly delay: number }

export const ECHOES: Record<Space, Echo> = {
  open: { wet: 0.05, seconds: 0.7, brightness: 1800, delay: 0.05 },
  street: { wet: 0.13, seconds: 0.8, brightness: 2600, delay: 0.022 },
  court: { wet: 0.2, seconds: 1.5, brightness: 3000, delay: 0.035 },
  hall: { wet: 0.34, seconds: 2.4, brightness: 3400, delay: 0.018 },
  room: { wet: 0.2, seconds: 0.6, brightness: 3000, delay: 0.006 },
  tunnel: { wet: 0.42, seconds: 1.9, brightness: 2000, delay: 0.004 },
};

/** Full range, Hz: a filter set here does nothing. */
export const OPEN_AIR = 20_000;
/** Distance over which the air takes away the top two octaves, m. */
const AIR = 22;
const DULLEST = 1400;

/** The highest frequency that survives `distance` metres of air. */
export function airCutoff(distance: number): number {
  return Math.max(DULLEST, OPEN_AIR * Math.exp(-Math.max(0, distance - 3) / AIR));
}

/** What a wall between leaves of a sound: `open` is how much of the way round it is clear, 0 (solid) to 1. */
export function throughWall(open: number): { gain: number; cutoff: number } {
  const o = Math.min(1, Math.max(0, open));
  return { gain: 0.38 + 0.62 * o, cutoff: 650 * (OPEN_AIR / 650) ** o };
}

/** A room holds sound that a street lets go: far sounds are more echo than voice. */
export function wetness(space: Space, distance: number): number {
  return ECHOES[space].wet * (1 + Math.min(1.5, distance / 14));
}

/**
 * An impulse response as samples: a few early reflections, then noise that dies away and darkens as it goes.
 * `random` in [0, 1) makes it repeatable in tests.
 */
export function impulse({ seconds, brightness, delay }: Echo, rate: number, random: () => number): Float32Array {
  const length = Math.ceil((delay + seconds) * rate);
  const out = new Float32Array(length);
  const start = Math.floor(delay * rate);
  let low = 0;
  for (let i = start; i < length; i++) {
    const t = (i - start) / (length - start);
    // One-pole low-pass whose corner falls as the tail goes on: stone keeps the lows longest.
    const corner = brightness * (1 - 0.75 * t);
    const k = 1 - Math.exp((-2 * Math.PI * corner) / rate);
    low += k * ((random() * 2 - 1) - low);
    out[i] = low * Math.exp(-6.9 * t) * Math.min(1, (i - start) / (0.004 * rate));
  }
  for (const [at, level] of [[0, 0.5], [0.011, 0.36], [0.019, 0.28], [0.031, 0.2]] as const) {
    const i = start + Math.floor(at * rate);
    if (i < length) out[i] += level * (random() < 0.5 ? -1 : 1);
  }
  return normalized(out);
}

/** Scaled to unit energy, so every space returns the same loudness for the same wetness. */
function normalized(samples: Float32Array): Float32Array {
  const energy = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0));
  return energy > 0 ? samples.map((x) => x / energy) : samples;
}
