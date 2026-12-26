// Arman has the clerk's pass in his hand (~5 s): the page fills the picture, his father's seal on it in fresh wax.
import type { Scene } from '../types';
import type { StoryRefs } from './refs';
import { SPEAKER } from './shared';

export const SECONDS = 4.8;

export function sealScene(refs: StoryRefs): Scene {
  return {
    id: 'seal',
    shots: [{
      duration: SECONDS,
      camera: [{ t: 0, pos: refs.followView.pos, look: refs.followView.look }],
      // The wax was on it before he took it: no seal comes down in front of him.
      sheets: [{ at: 0, name: 'pass', sealed: -1 }],
      sounds: [{ t: 0.3, sound: 'music:calm_1' }],
      lines: [{ at: 0.5, speaker: SPEAKER.arman, text: 'It is his seal. … It still opens doors.' }],
    }],
  };
}
