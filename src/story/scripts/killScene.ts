// Last words. Rai Mukund falls wherever he was struck; Arman kneels by him while the world crawls. He takes his
// killer for a thief, then sees whose son it is. Struck from above he sees nothing: he takes Arman for his clerk and
// dictates one last entry, and Arman's pride goes unanswered.
import { Vector3 } from 'three';
import { SIZE } from '../operator';
import { layClear, markNear, type Lying } from '../marks';
import { Performer } from '../performer';
import type { ActorCue, Scene, Shot, ShotSource, Vec2 } from '../types';
import { facingToward, SPEAKER } from './shared';
import type { StoryRefs } from './refs';

/** The world crawls while they talk. */
const SLOW = 0.12;
/** Passers-by this close to the body are kept out of the frame. */
const CLEAR_RADIUS = 5;
/** Arman kneels this far from the middle of the fallen man's chest, m. */
const KNEEL_DISTANCE = 0.72;
/** From the head toward the hips: where the chest is, as a share of the way. */
const CHEST = 0.45;
/** The lens stands back this far while he goes down, m: he may fall toward it. */
const FALLING_ROOM = 1.9;
/** Long enough for the fall to finish while the cut hides it, s. */
const FALLEN = 10;

export function killScene(refs: StoryRefs): Scene {
  const mark = refs.target.character;
  const { mukund, arman, both } = setups();

  const fall: Shot = {
    duration: 2,
    worldSpeed: 0.6,
    cast: [{ id: 'mark' }, { id: 'arman', look: 'mark' }],
    camera: (op) => op.two('mark', 'arman', { size: SIZE.wide, seconds: 2, push: 0.1, berth: FALLING_ROOM }),
    follow: 'mark',
  };

  /** Lays him flat, slides him clear of anything he fell into and puts Arman on his knees beside him. */
  const kneel = (): Shot => {
    const cast = layOut(refs);
    return {
      ...both(3.4), cast,
      lines: [{ at: 0.9, speaker: SPEAKER.mark, text: refs.unseen ? 'Munshi-ji? … Is that you? Bring the book.' : 'The chest is under the desk. … Take it. Go.' }],
    };
  };

  const recognised: ShotSource[] = [
    { ...arman(1.9), lines: [{ at: 0.4, speaker: SPEAKER.arman, text: 'Look at me.' }] },
    { ...mukund(3.6), lines: [{ at: 0.9, speaker: SPEAKER.mark, text: 'Ah. … Jafar’s boy. You have his hands.' }] },
    { ...arman(2.8), lines: [{ at: 0.4, speaker: SPEAKER.arman, text: 'You paid two men for him. Forty rupees each.' }] },
    { ...mukund(3), lines: [{ at: 0.6, speaker: SPEAKER.mark, text: 'Fifty. He was my friend.' }] },
    arman(1.7),
    { ...mukund(3.6), lines: [{ at: 0.2, speaker: SPEAKER.mark, text: 'Ghazanfar wanted two hundred, for the katar. I thought it dear.' }] },
    {
      ...both(4.8), fadeOut: 0.4,
      lines: [
        { at: 0.2, speaker: SPEAKER.arman, text: 'Why?' },
        { at: 1.4, speaker: SPEAKER.mark, text: 'He asked to close his account.' },
      ],
    },
  ];

  const mistaken: ShotSource[] = [
    { ...mukund(3.4), lines: [{ at: 0.3, speaker: SPEAKER.mark, text: 'Write. Two men, fifty rupees each. Ghazanfar, for the katar — two hundred.' }] },
    { ...arman(1.9), lines: [{ at: 0.5, speaker: SPEAKER.arman, text: 'Look at me.' }] },
    { ...mukund(3.8), lines: [{ at: 0.4, speaker: SPEAKER.mark, text: 'Jafar Beg. … He was my friend. Account closed, at his own asking.' }] },
    { ...arman(2.4), lines: [{ at: 0.5, speaker: SPEAKER.arman, text: 'I am his son. Look at me.' }] },
    { ...both(4.2), fadeOut: 0.4, lines: [{ at: 0.4, speaker: SPEAKER.mark, text: 'Blot it, munshi-ji. … Before it runs.' }] },
  ];

  return {
    id: 'kill',
    shots: [fall, kneel, ...(refs.unseen ? mistaken : recognised)],
    clearSet: { around: () => mark.root.position.toArray(), radius: CLEAR_RADIUS, keep: [mark.root, refs.player.character.root] },
    finish: refs.restorePlayer,
  };
}

/** The three setups the talk is cut from. Each is framed afresh where they lie. */
function setups(): Record<'mukund' | 'arman' | 'both', (seconds: number) => Shot> {
  const talk = (seconds: number): Pick<Shot, 'duration' | 'worldSpeed'> => ({ duration: seconds, worldSpeed: SLOW });
  return {
    mukund: (seconds) => ({ ...talk(seconds), focus: 'mark', camera: (op) => op.single('mark', { size: SIZE.close, seconds, with: 'arman' }) }),
    arman: (seconds) => ({ ...talk(seconds), focus: 'arman', camera: (op) => op.single('arman', { size: SIZE.close, seconds, with: 'mark' }) }),
    both: (seconds) => ({ ...talk(seconds), camera: (op) => op.two('mark', 'arman', { size: SIZE.pair, seconds }) }),
  };
}

/** Puts the two men in place for the talk, wherever he fell. */
function layOut(refs: StoryRefs): ActorCue[] {
  const { player, collision } = refs;
  const mark = refs.target.character;
  mark.update(FALLEN);
  const lying = (): Lying => {
    const { at, dir } = new Performer(mark.root).face();
    return { head: at, face: dir, hips: mark.root.getObjectByName('pelvis')?.getWorldPosition(new Vector3()) ?? mark.root.position.clone() };
  };
  const fell = lying();
  const [dx, dz] = layClear(collision, refs.spaceAt(fell.head), fell);
  mark.root.position.x += dx;
  mark.root.position.z += dz;
  mark.root.updateMatrixWorld(true);

  const { head, hips } = lying();
  const chest = head.clone().lerp(hips, CHEST);
  const floor = collision.groundAt(chest.x, chest.z, chest.y);
  const at = new Vector3(chest.x, floor, chest.z);
  const spot = markNear(collision, refs.spaceAt(at), at, besideBody(head, hips, player.position), KNEEL_DISTANCE);
  return [
    { id: 'mark', look: 'arman' },
    {
      id: 'arman', at: spot, y: floor, facing: facingToward(spot, [chest.x * 0.6 + head.x * 0.4, chest.z * 0.6 + head.z * 0.4]),
      grip: 'khanjar', anims: [{ t: 0, anim: 'kneel' }], look: 'mark',
    },
  ];
}

/** Square to the body, on the side Arman struck from. */
function besideBody(head: Vector3, hips: Vector3, from: Vector3): Vec2 {
  const side: Vec2 = [-(head.z - hips.z), head.x - hips.x];
  const towardArman = side[0] * (from.x - hips.x) + side[1] * (from.z - hips.z);
  return towardArman < 0 ? [-side[0], -side[1]] : side;
}
