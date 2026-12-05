// Target intro (~7 s): the first close look at Rai Mukund, walking his round, talking business that
// gives him away. The camera rides with him; the world keeps moving, and play resumes as it was.
import type { Vec3 } from '../keyframes';
import type { Scene, Shot } from '../types';
import { around, SPEAKER } from './shared';
import type { StoryRefs } from './refs';

/** Height of his face, m. */
const FACE = 1.6;

/** Passers-by this close to him are kept out of the frame. */
const CLEAR_RADIUS = 3.2;

export function targetIntro(refs: StoryRefs): Scene {
  const root = refs.target.character.root;
  const anchor = (): Vec3 => [root.position.x, root.position.y, root.position.z];
  const anchorYaw = (): number => root.rotation.y;
  /** A point in his turning frame: `ahead` of him, to his `right`, `up` high. */
  const near = (ahead: number, right: number, up: number): Vec3 => around([0, 0], 0, ahead, right, up);

  const face: Shot = {
    duration: 7.2,
    anchor,
    anchorYaw,
    keepClear: true,
    card: { title: 'Rai Mukund', subtitle: 'Marble contractor to the Taj works' },
    camera: [
      { t: 0, pos: near(2.6, 0.6, 1.45), look: near(0, 0, FACE + 0.22), fov: 38 },
      { t: 7.2, pos: near(2.1, 0.45, 1.45), look: near(0, 0, FACE + 0.22), fov: 34 },
    ],
    lines: [
      { at: 0.6, speaker: SPEAKER.mark, text: 'The carts leave for Makrana at dawn. Stone going out — saltpetre coming back.' },
      { at: 3.9, speaker: SPEAKER.mark, text: 'And if the kotwal’s men ask, it is all marble. Every grain of it.' },
    ],
  };

  return {
    id: 'target',
    shots: [face],
    clearSet: { around: anchor, radius: CLEAR_RADIUS, keep: [root, refs.player.character.root] },
  };
}
