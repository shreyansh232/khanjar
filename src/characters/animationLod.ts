// Animation level of detail: which frames a character's mixer actually runs. Far or off-screen characters
// skip frames and bank the time, so their motion speed is unchanged, just updated less often.

/** Beyond these distances (m) from the camera a character animates every 2nd / 4th frame. */
export const HALF_RATE_DISTANCE = 15;
export const QUARTER_RATE_DISTANCE = 30;
/** Off-screen characters only catch up this often (frames). */
export const OFFSCREEN_INTERVAL = 8;

export interface LodState {
  /** Frames skipped since the last real update. */
  skipped: number;
  /** Time banked while skipping, seconds. */
  banked: number;
}

export interface LodView {
  /** Metres from the camera. */
  distance: number;
  onScreen: boolean;
  /** The player, the target and fighting guards always animate every frame. */
  priority: boolean;
}

/** `phase` staggers characters so they do not all update on the same frame. */
export function newLodState(phase = 0): LodState {
  return { skipped: phase, banked: 0 };
}

/** Frames between updates for a character seen like this. */
export function updateInterval({ distance, onScreen, priority }: LodView): number {
  if (priority) return 1;
  if (!onScreen) return OFFSCREEN_INTERVAL;
  if (distance > QUARTER_RATE_DISTANCE) return 4;
  return distance > HALF_RATE_DISTANCE ? 2 : 1;
}

/** Advances one frame: the time to feed the mixer now (the whole banked time), or 0 to skip this frame. */
export function lodStep(state: LodState, dt: number, view: LodView): number {
  state.banked += dt;
  state.skipped++;
  if (state.skipped < updateInterval(view)) return 0;
  const due = state.banked;
  state.skipped = 0;
  state.banked = 0;
  return due;
}

/** Characters beyond this distance (m) cast no shadow; once cast it holds until `SHADOW_OFF_DISTANCE`. */
export const SHADOW_ON_DISTANCE = 20;
export const SHADOW_OFF_DISTANCE = 24;

/** Whether a character should cast a shadow, with hysteresis so it does not flicker at the edge. */
export function castsShadow(distance: number, casting: boolean): boolean {
  return distance < (casting ? SHADOW_OFF_DISTANCE : SHADOW_ON_DISTANCE);
}
