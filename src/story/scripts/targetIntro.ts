// Target intro (~8 s): the first close look at Rai Mukund, walking his round, talking business that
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
    duration: 4.6,
    anchor,
    anchorYaw,
    keepClear: true,
    card: { title: 'Rai Mukund', subtitle: 'Marble contractor to the Taj works' },
    camera: [
      { t: 0, pos: near(2.6, 0.6, 1.45), look: near(0, 0, FACE), fov: 38 },
      { t: 4.6, pos: near(2.1, 0.45, 1.45), look: near(0, 0, FACE), fov: 34 },
    ],
    lines: [{ at: 0.6, speaker: SPEAKER.mark, text: 'The carts leave for Makrana at dawn. Stone going out — saltpetre coming back.' }],
  };

  const profile: Shot = {
    duration: 3.8,
    anchor,
    anchorYaw,
    keepClear: true,
    camera: [
      { t: 0, pos: near(0.9, -2.4, 1.5), look: near(0.4, 0, 1.45), fov: 42 },
      { t: 3.8, pos: near(0.7, -2.2, 1.55), look: near(0.5, 0, 1.5), fov: 40 },
    ],
    lines: [{ at: 0.2, speaker: SPEAKER.mark, text: 'And if the kotwal’s men ask, it is all marble. Every grain of it.' }],
  };

  return {
    id: 'target',
    shots: [face, profile],
    clearSet: { around: anchor, radius: CLEAR_RADIUS, keep: [root, refs.player.character.root] },
  };
}
