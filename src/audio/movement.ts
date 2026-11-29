// Player movement sounds: footsteps paced by distance travelled, plus jump, land, roll, vault,
// grip and mantle events. All of it is the player's own sound, so none of it is positional.
import { events } from '../core/events';
import type { Player } from '../core/types';
import { footstepFor, landingFor } from './banks';
import { StrideTracker } from './cadence';
import type { AudioEngine } from './engine';
import { landGain } from './mix';

const WALK_GAIN = 0.35;
const RUN_GAIN = 0.75;
const RUN_RUSTLE_CHANCE = 0.5;
/** Every this-many hand placements while climbing, the player breathes with effort. */
const GRIPS_PER_BREATH = 4;
/** A per-frame jump this long is a teleport, not walking. */
const TELEPORT_DISTANCE = 2;

export function startFootsteps(engine: AudioEngine, player: Player): () => void {
  const stride = new StrideTracker();
  let lastX = player.position.x;
  let lastZ = player.position.z;
  return () => {
    const moved = Math.hypot(player.position.x - lastX, player.position.z - lastZ);
    lastX = player.position.x;
    lastZ = player.position.z;
    const gait = player.mode === 'ground' && moved < TELEPORT_DISTANCE ? player.gait : 'idle';
    if (stride.advance(moved, gait) === 0) return;
    const tone = footstepFor(player.surface);
    const running = gait === 'run';
    engine.play(tone.bank, { rate: tone.rate, gain: tone.gain * (running ? RUN_GAIN : WALK_GAIN) });
    if (running && Math.random() < RUN_RUSTLE_CHANCE) engine.play('cloth', { gain: 0.3 });
  };
}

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
