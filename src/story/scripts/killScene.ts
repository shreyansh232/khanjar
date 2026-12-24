// Last words. Rai Mukund falls wherever he was struck; Arman kneels by him while the world crawls. He takes his
// killer for a thief, then sees whose son it is. Struck from above he sees nothing: he takes Arman for his clerk and
// dictates one last entry, and Arman's pride goes unanswered.
import { Vector3 } from 'three';
import { SIZE } from '../operator';
import type { Character } from '../../core/types';
import { layClear, markNear, type Lying } from '../marks';
import { Performer } from '../performer';
import type { ActorCue, Scene, Shot, ShotSource, Vec2 } from '../types';
import { facingToward, SPEAKER } from './shared';
import type { StoryRefs } from './refs';

/** The world crawls while they talk. */
const SLOW = 0.12;
/** Passers-by this close to the body are kept out of the frame. */
const CLEAR_RADIUS = 5;
/** Arman kneels this far from him, m, and this far down from his head toward the hips, as a share of the way: beside the
 *  head he looks along the body, so the lens at the feet has both of them. */
const KNEEL_DISTANCE = 0.72;
const KNEELS_BY = 0.15;
/** Where the face of a man on his back looks. */
const SKYWARD = new Vector3(0, 1, 0);
/** From the head toward the hips: where the chest is, as a share of the way. */
const CHEST = 0.45;
/** The lens stands back this far while he goes down, m, from him and from where the blow sends him. */
const FALLING_ROOM = 1.9;
/** How far from his feet his head comes down, m. */
const FALL_LENGTH = 1.5;
/** Long enough for any fall to end while the cut hides it, and the steps a falling body can be followed in, s. */
const FALLEN = 10;
const STEP = 0.1;

export function killScene(refs: StoryRefs): Scene {
  const mark = refs.target.character;
  const { mukund, arman, both } = setups();

  const fall: Shot = {
    duration: 2,
    worldSpeed: 0.6,
    cast: [{ id: 'mark' }, { id: 'arman', look: 'mark' }],
    camera: (op) => op.single('mark', { size: SIZE.wide, seconds: 2, push: 0.1, berth: FALLING_ROOM, fallsTo: landing(refs), with: 'arman' }),
    follow: 'mark',
  };

  /** The cut hides Arman turning him over, clear of anything he fell into, and kneeling beside him: it is only heard. */
  const kneel = (): Shot => {
    const cast = layOut(refs);
    return {
      ...both(3.4), cast, sounds: [{ t: 0, sound: 'cloth', at: mark.root.position.toArray() }],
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
    { ...arman(1.7), lines: [{ at: 0.3, speaker: SPEAKER.arman, text: 'Why?' }] },
    { ...both(4), fadeOut: 0.4, lines: [{ at: 0.5, speaker: SPEAKER.mark, text: 'He asked to close his account.' }] },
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
    finish: () => {
      refs.restorePlayer();
      onTheGround(refs);
    },
  };
}

/**
 * The three setups the talk is cut from, each framed where they lie. Whoever speaks has the picture: Arman has his lines
 * alone, for beside the dying man he is seen from the side, his mouth behind his shawl.
 */
function setups(): Record<'mukund' | 'arman' | 'both', (seconds: number) => Shot> {
  const talk = (seconds: number): Pick<Shot, 'duration' | 'worldSpeed'> => ({ duration: seconds, worldSpeed: SLOW });
  return {
    mukund: (seconds) => ({ ...talk(seconds), focus: 'mark', camera: (op) => op.single('mark', { size: SIZE.close, seconds, with: 'arman' }) }),
    arman: (seconds) => ({ ...talk(seconds), focus: 'arman', camera: (op) => op.single('arman', { size: SIZE.close, seconds, with: 'mark' }) }),
    both: (seconds) => ({ ...talk(seconds), lit: 'mark', camera: (op) => op.two('mark', 'arman', { size: SIZE.pair, seconds }) }),
  };
}

/** Struck, he goes down away from Arman. */
function landing({ target, player }: StoryRefs): Vector3 {
  const away = target.position.clone().sub(player.position).setY(0).normalize();
  return target.position.clone().addScaledVector(away, FALL_LENGTH);
}

/** Puts the two men in place for the talk, wherever he fell. */
function layOut(refs: StoryRefs): ActorCue[] {
  const { player, collision } = refs;
  const mark = refs.target.character;
  layOnBack(refs);
  const fell = lying(mark);
  const [dx, dz] = layClear(collision, refs.spaceAt(fell.head), fell);
  mark.root.position.x += dx;
  mark.root.position.z += dz;
  mark.root.updateMatrixWorld(true);

  const { head, hips } = lying(mark);
  const chest = head.clone().lerp(hips, CHEST);
  const floor = collision.groundAt(chest.x, chest.z, chest.y);
  const at = new Vector3(chest.x, floor, chest.z);
  const by = head.clone().lerp(hips, KNEELS_BY).setY(floor);
  const spot = markNear(collision, refs.spaceAt(at), by, besideBody(head, hips, player.position), KNEEL_DISTANCE);
  return [
    { id: 'mark', look: 'arman', headUp: true },
    {
      id: 'arman', at: spot, y: floor, facing: facingToward(spot, [chest.x * 0.6 + head.x * 0.4, chest.z * 0.6 + head.z * 0.4]),
      grip: 'khanjar', anims: [{ t: 0, anim: 'kneel' }], look: 'mark',
    },
  ];
}

function lying({ root }: Character): Lying {
  const { at } = new Performer(root).face();
  return { head: at, face: SKYWARD, hips: root.getObjectByName('pelvis')?.getWorldPosition(new Vector3()) ?? root.position.clone() };
}

/** He falls the way he was struck, often on his face: he is laid on his back where he fell, along the same line. */
function layOnBack({ target }: StoryRefs): void {
  const mark = target.character;
  for (let t = 0; t < FALLEN; t += STEP) mark.update(STEP);
  const { head, hips } = lying(mark);
  target.lieFacing(Math.atan2(hips.x - head.x, hips.z - head.z));
  mark.standOn(null); // with ground under him he would go limp again
  mark.play('idle', { fade: 0 });
  mark.play('die', { once: true, fade: 0 });
  mark.update(FALLEN);
  const laid = lying(mark);
  mark.root.position.x += hips.x - laid.hips.x;
  mark.root.position.z += hips.z - laid.hips.z;
}

/** The talk is over: his weight goes back onto whatever he lies on. */
function onTheGround({ target, collision }: StoryRefs): void {
  target.character.standOn((x, z, y) => collision.groundAt(x, z, y), (x, y, z) => collision.solidAt(x, y, z));
}

/** Square to the body, on the side Arman struck from. */
function besideBody(head: Vector3, hips: Vector3, from: Vector3): Vec2 {
  const side: Vec2 = [-(head.z - hips.z), head.x - hips.x];
  const towardArman = side[0] * (from.x - hips.x) + side[1] * (from.z - hips.z);
  return towardArman < 0 ? [-side[0], -side[1]] : side;
}
