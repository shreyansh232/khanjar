// Whose feet are where. The game says when a foot lands (`footstep`); until it does for someone, his steps are paced
// from the ground he covers. Guards are heard in mail and boots, close enough to place them round a corner.
import { events, type Surface } from '../core/events';
import type { Player } from '../core/types';
import { footstepFor } from './banks';
import { StrideTracker } from './cadence';
import type { AudioEngine } from './engine';
import { insideFort } from './places';

const RUN_SPEED = 4;
const RUN_RUSTLE_CHANCE = 0.5;
/** A creeping man's feet are this much quieter. */
const SNEAK_HUSH = 0.35;
/** A per-frame jump this long is a teleport, not walking. */
const TELEPORT_DISTANCE = 2;
/** Only guards this near are heard walking, and only this many at once, m. */
const EARSHOT = 16;
const NEAREST = 4;

export interface Walker { readonly position: { x: number; y: number; z: number }; readonly alive: boolean }

/** 0.35 for a careful walk to 0.8 for a full run. */
const loudness = (speed: number): number => Math.min(0.8, 0.2 + speed * 0.09);

export function startSteps(engine: AudioEngine, player: Player, guards: () => readonly Walker[]): (dt: number) => void {
  /** Who has been heard from through `footstep`: they need no pacing here. */
  const told = { player: false, npc: false };
  const own = new Pace();
  const theirs = new Map<Walker, Pace>();

  const playerStep = (surface: Surface, speed: number): void => {
    const { x, z } = player.position;
    const { bank, rate, gain } = footstepFor(surface, insideFort(x, z) > 0.5);
    engine.play(bank, { rate, gain: gain * loudness(speed) * (player.gait === 'sneak' ? SNEAK_HUSH : 1) });
    if (speed > RUN_SPEED && Math.random() < RUN_RUSTLE_CHANCE) engine.play('cloth', { gain: 0.3 });
  };
  events.on('footstep', ({ at, surface, speed, by }) => {
    told[by] = true;
    if (by === 'player') playerStep(surface, speed);
    else engine.play('step_guard', { at, gain: loudness(speed) * 1.3 });
  });

  return (dt) => {
    if (!told.player) {
      const speed = own.step(player.position, dt, player.mode === 'ground');
      if (speed > 0) playerStep(player.surface, speed);
    }
    if (told.npc) return;
    const near = guards().filter((g) => g.alive && distance(g, player) < EARSHOT).sort((a, b) => distance(a, player) - distance(b, player));
    for (const guard of near.slice(0, NEAREST)) {
      const pace = theirs.get(guard) ?? new Pace();
      theirs.set(guard, pace);
      const speed = pace.step(guard.position, dt, true);
      if (speed > 0) engine.play('step_guard', { at: guard.position, gain: loudness(speed) * 1.3 });
    }
  };
}

const distance = (a: { position: Walker['position'] }, b: { position: Walker['position'] }): number =>
  Math.hypot(a.position.x - b.position.x, (a.position.y - b.position.y) * 2, a.position.z - b.position.z);

/** Turns one walker's movement into footfalls. */
class Pace {
  private readonly stride = new StrideTracker();
  private x = NaN;
  private z = NaN;

  /** Ground speed in m/s when a foot landed in this frame, else 0. */
  step({ x, z }: Walker['position'], dt: number, grounded: boolean): number {
    const moved = Math.hypot(x - this.x, z - this.z);
    this.x = x;
    this.z = z;
    if (dt <= 0) return 0;
    const speed = moved / dt;
    const walking = grounded && moved < TELEPORT_DISTANCE && speed > 0.3; // NaN on the first frame counts as standing
    return this.stride.advance(walking ? moved : 0, walking ? (speed > RUN_SPEED ? 'run' : 'walk') : 'idle') > 0 ? speed : 0;
  }
}
