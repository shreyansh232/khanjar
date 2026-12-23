// Pure mixing maths: distance falloff and panning, random variation, and level curves.
// Nothing here touches Web Audio, so it is all unit-tested.

export interface Listener {
  x: number;
  y: number;
  z: number;
  /** Forward direction on the ground plane (need not be normalised). */
  fx: number;
  fz: number;
}

export interface Placement { gain: number; pan: number; distance: number }

/** Inside this distance (m) a sound plays at full level. */
const REFERENCE_DISTANCE = 4;
/** Beyond this distance (m) a sound is inaudible and skipped. */
const MAX_DISTANCE = 60;
const MAX_PAN = 0.85;

/**
 * Volume and stereo position of a sound at `at`, heard by `listener` and never as if nearer than `minDistance`.
 * A sound that `carries` twice as far fades half as fast.
 */
export function spatialize(listener: Listener, at: { x: number; y: number; z: number }, minDistance = 0, carries = 1): Placement {
  const dx = at.x - listener.x;
  const dz = at.z - listener.z;
  const dy = at.y - listener.y;
  const distance = Math.max(minDistance, Math.hypot(dx, dy, dz));
  if (distance >= MAX_DISTANCE * carries) return { gain: 0, pan: 0, distance };
  const reference = REFERENCE_DISTANCE * carries;
  const gain = reference / Math.max(distance, reference);
  const ground = Math.hypot(dx, dz);
  const facing = Math.hypot(listener.fx, listener.fz);
  if (ground < 1 || facing === 0) return { gain, pan: 0, distance };
  // Right-hand vector of a forward (fx, fz) on the XZ plane is (-fz, fx).
  const side = (dx * -listener.fz + dz * listener.fx) / (ground * facing);
  return { gain, pan: side * MAX_PAN, distance };
}

/** Random playback rate and gain around 1, so repeated sounds don't sound identical. */
export function vary(random: () => number, pitch = 0.06, volume = 0.15): { rate: number; gain: number } {
  return { rate: 1 + (random() * 2 - 1) * pitch, gain: 1 - random() * volume };
}

/** Landing loudness from impact speed (m/s): soft touchdowns stay audible, hard ones hit full. */
export function landGain(speed: number): number {
  return Math.min(1, Math.max(0.25, 0.25 + speed / 12));
}

export interface AmbienceMix { crowd: number; wind: number; birds: number }

/** Bazaar murmur at street level, giving way to wind and pigeons as the player climbs. */
export function ambienceMix(height: number, onRoof: boolean): AmbienceMix {
  const h = Math.min(1, Math.max(0, height / 8));
  return {
    crowd: 1 - 0.85 * h,
    wind: 0.12 + 0.7 * h,
    birds: onRoof ? 0.2 + 0.6 * h : 0.35 * h,
  };
}

/** 0 until a guard is properly suspicious (detection 0.3), then ramps to 1 at full detection. */
export function tensionLevel(detection: number): number {
  return Math.min(1, Math.max(0, (detection - 0.3) / 0.7));
}

/** How many people must be running before the crowd's fear is at its loudest. */
const FULL_PANIC = 8;

/** 0..1 loudness of the panic bed: a couple of people running is a stir, a street of them a commotion. */
export function fearLevel(fleeing: number): number {
  return fleeing <= 0 ? 0 : Math.min(1, 0.4 + (0.6 * fleeing) / FULL_PANIC);
}
