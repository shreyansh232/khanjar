// Kill scene (~12.6 s): Rai Mukund falls in slow motion; Arman crouches by him wherever he fell in the fort while
// the world moves at a crawl. His reason, the next name, and a barb about Arman's father.
import { Vector3 } from 'three';
import type { Vec3 } from '../keyframes';
import type { Scene, Shot, Vec2 } from '../types';
import { facingToward, SPEAKER } from './shared';
import type { StoryRefs } from './refs';

/** The world crawls while they talk. */
const SLOW = 0.25;
/** Passers-by this close to the body are kept out of the frame. */
const CLEAR_RADIUS = 4.5;

/** Where the fallen man's head lies, the line of his body (hips → head) and the side Arman crouches on. */
interface Fallen {
  head: Vector3;
  along: Vec2;
  side: Vec2;
}

export function killScene(refs: StoryRefs): Scene {
  const { player, target } = refs;
  const body = target.character;
  const fellAt = target.position.clone();
  const toArman: Vec2 = [player.position.x - fellAt.x, player.position.z - fellAt.z];

  const fall: Shot = {
    duration: 1.8,
    worldSpeed: 0.3,
    keepClear: true,
    camera: [
      { t: 0, pos: beside(fellAt, toArman, 2.6, 1.5), look: [fellAt.x, 1.2, fellAt.z], fov: 44 },
      { t: 1.8, pos: beside(fellAt, toArman, 2.3, 1.1), look: [fellAt.x, 0.8, fellAt.z], fov: 40 },
    ],
  };

  /** Lays him out (the cut hides the rest of the fall) and works out where everything sits. */
  function settle(): Fallen {
    body.update(10);
    body.root.updateMatrixWorld(true);
    const bone = (name: string, fallback: Vector3): Vector3 =>
      body.root.getObjectByName(name)?.getWorldPosition(new Vector3()) ?? fallback;
    const hips = bone('pelvis', fellAt);
    const head = bone('Head', fellAt.clone().setY(0.25));
    const along = unit([head.x - hips.x, head.z - hips.z], [0, 1]);
    let side: Vec2 = [-along[1], along[0]];
    if (side[0] * toArman[0] + side[1] * toArman[1] < 0) side = [-side[0], -side[1]];
    return { head, along, side };
  }

  let fallen: Fallen | null = null;
  /** A point from his head: `s` toward Arman's side, `a` along the body (+ beyond the head), `y` high. */
  const fromHead = (s: number, a: number, y: number): Vec3 => {
    const { head, along, side } = (fallen ??= settle());
    return [head.x + side[0] * s + along[0] * a, y, head.z + side[1] * s + along[1] * a];
  };
  const ground = (s: number, a: number): Vec2 => {
    const [x, , z] = fromHead(s, a, 0);
    return [x, z];
  };
  /** Arman's face as he crouches. */
  const armanFace = (): Vec3 => fromHead(0.75, -0.35, 0.95);

  /** Wide low three-quarter from his far side: Arman crouching over him (the tighter two-shot follows). */
  const crouch = (): Shot => {
    const spot = ground(0.75, -0.35);
    return {
      duration: 3.4,
      worldSpeed: SLOW,
      keepClear: true,
      cast: [{ id: 'arman', at: spot, facing: facingToward(spot, ground(0, 0)), grip: 'khanjar', anims: [{ t: 0, anim: 'kneel' }] }],
      camera: [
        { t: 0, pos: fromHead(-2.1, -1.1, 1.2), look: fromHead(0.3, -0.2, 0.5), fov: 46 },
        { t: 3.4, pos: fromHead(-1.9, -1.0, 1.15), look: fromHead(0.3, -0.2, 0.5), fov: 43 },
      ],
      lines: [
        { at: 0.2, speaker: SPEAKER.mark, text: 'Jafar Beg’s son… You have his hands.' },
        { at: 1.9, speaker: SPEAKER.arman, text: 'You had him butchered in the street. Why?' },
      ],
    };
  };

  /** Low three-quarter two-shot from his far side, toward his feet: Arman bent over him, both faces in frame. */
  const reason = (): Shot => ({
    duration: 3.6,
    worldSpeed: SLOW,
    keepClear: true,
    camera: [
      { t: 0, pos: fromHead(-1.45, -1.6, 1.0), look: fromHead(0.15, -0.05, 0.28), fov: 42 },
      { t: 3.6, pos: fromHead(-1.3, -1.45, 0.95), look: fromHead(0.15, -0.05, 0.28), fov: 39 },
    ],
    lines: [{ at: 0.2, speaker: SPEAKER.mark, text: 'When this Emperor took the throne, my father had backed his brother. We begged that year. Never again.' }],
  });

  /** Low past the dying man's head, up into Arman's face as the barb lands. */
  const nextName = (): Shot => ({
    duration: 3.8,
    worldSpeed: SLOW,
    keepClear: true,
    fadeOut: 0.5,
    camera: [
      { t: 0, pos: fromHead(-0.45, 0.35, 0.45), look: armanFace(), fov: 42 },
      { t: 3.8, pos: fromHead(-0.4, 0.3, 0.42), look: armanFace(), fov: 38 },
    ],
    lines: [
      { at: 0.1, speaker: SPEAKER.mark, text: 'Ask Ghazanfar, the naib-kotwal, who paid for his Rajput story.' },
      { at: 1.9, speaker: SPEAKER.mark, text: 'And boy — your father’s seal is in my ledger too.' },
    ],
  });

  return {
    id: 'kill',
    shots: [fall, crouch, reason, nextName],
    clearSet: { around: () => [fellAt.x, 0, fellAt.z], radius: CLEAR_RADIUS, keep: [body.root, player.character.root] },
    finish: refs.restorePlayer,
  };
}

/** A camera spot `distance` from `at`, square to the line toward Arman, `height` up. */
function beside(at: Vector3, toArman: Vec2, distance: number, height: number): Vec3 {
  const [dx, dz] = unit(toArman, [0, 1]);
  return [at.x - dz * distance + dx * 0.6, height, at.z + dx * distance + dz * 0.6];
}

function unit(v: Vec2, fallback: Vec2): Vec2 {
  const length = Math.hypot(v[0], v[1]);
  return length > 1e-3 ? [v[0] / length, v[1] / length] : fallback;
}
