// Suspicion as a sound: two low strings a hair out of tune, heard once a guard starts to wonder. The nearer he is to
// certain, the louder they are, the faster they beat against each other, and they lean to the side he stands on.
import type { Point } from '../core/events';
import type { AudioEngine, Ear } from './engine';
import { spatialize, tensionLevel } from './mix';

/** Sa, two octaves down: the key the score is in, Hz. */
const TONIC = 73.4;
/** Beats a second between the strings, from a first doubt to certainty. */
const BEATING = [0.7, 6] as const;
const CUTOFF = [170, 620] as const;
const LEVEL = 0.3;

export interface Watcher { readonly position: Point; readonly detection: number; readonly alive: boolean }

export function startDrone(engine: AudioEngine, ear: Ear, guards: () => readonly Watcher[]): (quiet: boolean) => void {
  const ctx = engine.context;
  const low = new OscillatorNode(ctx, { type: 'sawtooth', frequency: TONIC });
  const beating = new OscillatorNode(ctx, { type: 'sawtooth', frequency: TONIC + BEATING[0] });
  const under = new OscillatorNode(ctx, { type: 'sine', frequency: TONIC / 2 });
  const dark = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: CUTOFF[0], Q: 1.2 });
  const fader = new GainNode(ctx, { gain: 0 });
  const panner = new StereoPannerNode(ctx);
  for (const string of [low, beating, under]) {
    string.connect(dark);
    string.start();
  }
  dark.connect(fader).connect(panner).connect(engine.mixer.input('music'));

  return (quiet) => {
    const worst = guards().reduce<Watcher | null>((w, g) => (g.alive && g.detection > (w?.detection ?? 0) ? g : w), null);
    const level = quiet || !worst ? 0 : tensionLevel(worst.detection);
    const now = ctx.currentTime;
    engine.debug.levels.drone = level * LEVEL;
    fader.gain.setTargetAtTime(level * LEVEL, now, level > 0 ? 0.12 : 0.5);
    beating.frequency.setTargetAtTime(TONIC + BEATING[0] + (BEATING[1] - BEATING[0]) * level, now, 0.2);
    dark.frequency.setTargetAtTime(CUTOFF[0] + (CUTOFF[1] - CUTOFF[0]) * level, now, 0.2);
    if (worst) panner.pan.setTargetAtTime(spatialize(ear.listener(), worst.position).pan * 0.7, now, 0.2);
  };
}
