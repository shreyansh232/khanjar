// Meeting the mark (~18 s). Rai Mukund goes over the week's carts with a clerk, somewhere on his round, while Arman
// listens. He is good company and very careful, and one account in his book has a name Arman did not expect.
import { Vector3 } from 'three';
import { markNear } from '../marks';
import { SIZE } from '../operator';
import type { ActorCue, Scene, Shot, Vec2 } from '../types';
import { facingToward, flat, SEED, SPEAKER } from './shared';
import type { StoryRefs } from './refs';

/** Passers-by this close to him are kept out of the frame. */
const CLEAR_RADIUS = 5;
/** How far apart two men stand to go over a page together, m. */
const TALKING_DISTANCE = 1.15;
/** Arman listens from at least this far off, m; on another floor he is apart already. */
const APART = 4.6;
const SAME_FLOOR = 1.5;

export function targetIntro(refs: StoryRefs): Scene {
  const root = refs.target.character.root;
  const at = root.position.clone();
  const ahead = new Vector3(0, 0, 1).applyQuaternion(root.quaternion);
  const clerkAt = markNear(refs.collision, refs.spaceAt(at), at, [ahead.x, ahead.z], TALKING_DISTANCE);

  const single = (id: 'mark' | 'clerk', seconds: number, size: number = SIZE.close): Shot => ({
    duration: seconds, focus: id, camera: (op) => op.single(id, { size, seconds, with: id === 'mark' ? 'clerk' : 'mark', without: ['arman'] }),
  });

  return {
    id: 'target',
    shots: [
      {
        duration: 4.2,
        card: { title: 'Rai Mukund', subtitle: 'Marble contractor to the Emperor’s works' },
        cast: [
          { id: 'mark', facing: facingToward(flat(at), clerkAt), look: 'clerk', anims: [{ t: 0, anim: 'idle' }] },
          {
            id: 'clerk', role: 'civilian', seed: SEED.clerk, at: clerkAt, y: at.y, facing: facingToward(clerkAt, flat(at)),
            look: 'mark', anims: [{ t: 0, anim: 'talk' }],
          },
          listening(refs, at),
        ],
        lit: 'mark',
        camera: (op) => op.two('mark', 'clerk', { size: SIZE.pair, seconds: 4.2, without: ['arman'] }),
        lines: [{ at: 0.7, speaker: SPEAKER.clerk, text: 'Forty carts of marble left Makrana, Rai-ji. Forty-one came in.' }],
      },
      { ...single('mark', 2.8), lines: [{ at: 0.4, speaker: SPEAKER.mark, text: 'Then one of us cannot count. Write forty.' }] },
      { ...single('clerk', 1.7, SIZE.medium), lines: [{ at: 0.2, speaker: SPEAKER.clerk, text: 'And the last one?' }] },
      { ...single('mark', 2.7), lines: [{ at: 0.4, speaker: SPEAKER.mark, text: 'Marble. Keep the lamps away from it.' }] },
      { ...single('clerk', 2.8, SIZE.medium), lines: [{ at: 0.2, speaker: SPEAKER.clerk, text: 'Jafar Beg’s account is still open, Rai-ji.' }] },
      { ...single('mark', 3.6), lines: [{ at: 1.1, speaker: SPEAKER.mark, text: 'Rule it off. The dead do not owe.' }] },
      { duration: 2, focus: 'arman', camera: (op) => op.single('arman', { size: SIZE.close, seconds: 2, push: 0.12 }) },
    ],
    clearSet: { around: () => root.position.toArray(), radius: CLEAR_RADIUS, keep: [root, refs.player.character.root] },
    finish: () => {
      refs.restorePlayer();
      refs.target.resume();
    },
  };
}

/** Arman, where play left him; or moved off to one side when that was close enough to be standing among them. */
function listening(refs: StoryRefs, at: Vector3): ActorCue {
  const { position } = refs.player;
  const away: Vec2 = [position.x - at.x, position.z - at.z];
  if (Math.abs(position.y - at.y) > SAME_FLOOR || Math.hypot(...away) > APART) return { id: 'arman', look: 'mark' };
  const spot = markNear(refs.collision, refs.spaceAt(at), at, away, APART);
  return { id: 'arman', at: spot, y: refs.collision.groundAt(spot[0], spot[1], at.y), facing: facingToward(spot, flat(at)), look: 'mark', anims: [{ t: 0, anim: 'idle' }] };
}
