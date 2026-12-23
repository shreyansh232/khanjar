// The player's own body: jumping, landing, rolling, hands on stone, and the breath that running and climbing cost him.
// None of it is positional. His feet are in steps.ts.
import { events } from '../core/events';
import type { Player } from '../core/types';
import { landingFor } from './banks';
import type { AudioEngine, Loop } from './engine';
import { landGain } from './mix';

/** Every this-many hand placements while climbing, the player breathes with effort. */
const GRIPS_PER_BREATH = 4;
/** Seconds of running until he is winded, and of rest until he has his breath back. */
const WINDED_SECONDS = 9;
const REST_SECONDS = 7;
/** Breath is only heard past this much exertion. */
const AUDIBLE = 0.45;
const BREATH_LEVEL = 0.22;

export function listenMovement(engine: AudioEngine): void {
  let grips = 0;
  events.on('jump', () => {
    engine.play('effort', { gain: 0.5 });
    engine.play('cloth', { gain: 0.6, rate: 0.8 });
  });
  events.on('land', ({ speed, surface }) => {
    engine.play(landingFor(surface), { gain: landGain(speed) });
    if (speed > 6) engine.play('cloth', { gain: 0.4 });
  });
  events.on('roll', () => {
    engine.play('cloth', { gain: 0.8, rate: 0.9 });
    engine.play('land_roof', { gain: 0.6 });
  });
  events.on('vault', () => {
    engine.play('cloth', { gain: 0.6, rate: 1.1 });
    engine.play('effort', { gain: 0.35 });
  });
  events.on('grip', () => {
    engine.play('grip', { gain: 0.5, rate: 1.2 });
    if (++grips % GRIPS_PER_BREATH === 0) engine.play('effort', { gain: 0.3 });
  });
  events.on('mantle', () => {
    engine.play('effort', { gain: 0.6 });
    engine.play('scrape', { gain: 0.5 });
  });
}

/** Breath that rises with running and climbing and settles at rest. Returns the per-frame update. */
export async function startBreath(engine: AudioEngine, player: Player): Promise<(dt: number) => void> {
  await engine.decode('breath', 'sfx/breath');
  const loop: Loop | null = engine.loop('breath', 'sfx');
  let exertion = 0;
  return (dt) => {
    const working = player.gait === 'run' || player.mode === 'climb';
    exertion = Math.min(1, Math.max(0, exertion + (working ? dt / WINDED_SECONDS : -dt / REST_SECONDS)));
    // While he runs the wind and his feet cover it: he is heard when he stops.
    const level = Math.max(0, exertion - AUDIBLE) / (1 - AUDIBLE) * BREATH_LEVEL * (working ? 0.5 : 1);
    engine.debug.levels.breath = level;
    loop?.fader.gain.setTargetAtTime(level, engine.context.currentTime, 0.3);
  };
}
