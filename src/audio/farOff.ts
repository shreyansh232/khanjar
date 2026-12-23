// The city beyond the roofs, now and then: temple bells to the north, the sunset call once from the great mosque, and
// a coppersmith at work behind the brass stalls. Far enough off to be weather, never a cue.
import { events } from '../core/events';
import type { AudioEngine } from './engine';
import { MOSQUE, SMITH, TEMPLE } from './places';

/** Seconds of play between two of the same, from and to. */
const BELL_GAP = [55, 120] as const;
const SMITH_GAP = [11, 24] as const;
/** The sunset call comes once, this long into the evening, s. */
const AZAN_AT = 100;

const between = ([from, to]: readonly [number, number]): number => from + Math.random() * (to - from);

/** Returns the per-frame update; the clock stands still while `quiet` (a fight, a scene, a pause). */
export function farOff(engine: AudioEngine): (quiet: boolean) => void {
  let last = engine.context.currentTime;
  let clock = 0;
  let bellAt = 20;
  let smithAt = 4;
  let called = false;
  let paused = false;
  events.on('pause', (p) => { paused = p.paused; });

  return (quiet) => {
    const now = engine.context.currentTime;
    if (!quiet && !paused) clock += now - last;
    last = now;
    if (clock >= smithAt) {
      engine.play('smith', { at: SMITH });
      smithAt = clock + between(SMITH_GAP);
    }
    if (!called && clock >= AZAN_AT) {
      called = engine.play('azan', { at: MOSQUE }) !== null;
      bellAt = Math.max(bellAt, clock + 60); // one at a time
    } else if (clock >= bellAt) {
      engine.play('bell', { at: TEMPLE });
      bellAt = clock + between(BELL_GAP);
    }
  };
}
