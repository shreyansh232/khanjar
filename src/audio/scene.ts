// What a scene asks to be heard: its own foley, the world's sounds at a chosen moment, or a phrase of the score.
import { events } from '../core/events';
import { WORLD } from './ambience';
import { BANKS, type BankName } from './banks';
import type { AudioEngine } from './engine';
import type { Phrase, Score } from './music';

const isBank = (sound: string): sound is BankName => sound in BANKS;
const MUSIC = 'music:';

/** `sceneCue` names a bank, or `music:<phrase>`; `music:` alone lets the phrase that is playing go. `world` is for ambience.ts. */
export function listenScenes(engine: AudioEngine, score: Score): void {
  events.on('sceneCue', ({ sound, at, gain, rate }) => {
    if (sound === MUSIC) score.hush(1.5);
    else if (sound.startsWith(MUSIC)) score.phrase(sound.slice(MUSIC.length) as Phrase);
    else if (isBank(sound)) engine.play(sound, { at, gain, rate });
    else if (sound !== WORLD) engine.debug.failed.push(sound);
  });
}
