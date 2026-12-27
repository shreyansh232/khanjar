// Arman has the clerk's pass in his hand (~8 s): the page fills the picture, his father's seal on it in fresh wax.
import { timed } from '../../game/sceneLines';
import type { Scene } from '../types';
import type { StoryRefs } from './refs';
import { SPEAKER } from './shared';

const SAID = timed(0.5, [
  { who: SPEAKER.arman, text: 'My father’s seal. In fresh wax.' },
  { who: SPEAKER.arman, text: 'Three months dead, and they are still using his name.' },
]);
const SECONDS = SAID.at(-1)!.until + 0.5;

export function sealScene(refs: StoryRefs): Scene {
  return {
    id: 'seal',
    shots: [{
      duration: SECONDS,
      camera: [{ t: 0, pos: refs.followView.pos, look: refs.followView.look }],
      // The wax was on it before he took it: no seal comes down in front of him.
      sheets: [{ at: 0, name: 'pass', sealed: -1 }],
      sounds: [{ t: 0.3, sound: 'music:calm_1' }],
      lines: SAID.map(({ at, until, who, text }) => ({ at, until, speaker: who, text })),
    }],
  };
}
