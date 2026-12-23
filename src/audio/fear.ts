// The crowd's fear, kept low: one startled intake from a distance when trouble starts (the event is already throttled),
// then a bed of murmurs, running feet and a far shout that swells while people are fleeing and dies away after.
import { events, type Point } from '../core/events';
import type { AudioEngine, Loop } from './engine';
import { fearLevel, spatialize, type Listener } from './mix';

/** An outcry never sounds nearer than this, however close the frightened man stands to the camera, m. */
const OUTCRY_DISTANCE = 11;
const BED_LEVEL = 0.5;
/** Seconds for the bed to rise and to die away. */
const RISE = 0.7;
const FALL = 3.5;

export function listenFear(engine: AudioEngine, listener: () => Listener, fleeing: () => number): () => void {
  let source: Point | null = null;
  let bed: Loop | null = null;
  void engine.decode('panic_bed', 'sfx/panic_bed');
  let level = 0;
  events.on('civilianScream', ({ at }) => {
    source = at;
    engine.play('startle', { at, minDistance: OUTCRY_DISTANCE });
  });

  return () => {
    if (!source) return;
    bed ??= engine.loop('panic_bed', 'ambience');
    const target = fearLevel(fleeing()) * BED_LEVEL * spatialize(listener(), source, OUTCRY_DISTANCE / 2).gain;
    if (Math.abs(target - level) < 0.001) return;
    bed?.fader.gain.setTargetAtTime(target, engine.context.currentTime, target > level ? RISE : FALL);
    level = target;
    engine.debug.levels.fear = target;
  };
}
