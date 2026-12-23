// The pigeon over the qila (~19 s). One unbroken shot: the camera goes up with the bird from the overlook, over the
// gate, down the south wall to the drain, across the palace roof and home along the north wall. Arman reads the fort
// from what she passes. Reading walls from a pigeon's flight is this story's invention, not a Mughal practice.
import { CatmullRomCurve3, Vector3 } from 'three';
import { makePigeon } from '../../game/pigeon';
import { PIGEON_BASKET, WAYS_IN } from '../../game/places';
import type { CameraKey } from '../keyframes';
import type { Scene } from '../types';
import { SPEAKER } from './shared';
import type { StoryRefs } from './refs';

const SECONDS = 19;
/** The camera flies this far behind the bird, in seconds of its flight, and this much above it, m. */
const BEHIND = 0.62;
const ABOVE = 0.55;
const KEYS_PER_SECOND = 5;

/** Her way round, as points and the second she passes each. */
const ROUTE: readonly (readonly [t: number, x: number, y: number, z: number])[] = [
  [-1.2, PIGEON_BASKET.x + 3.4, PIGEON_BASKET.y + 1.9, PIGEON_BASKET.z - 1.6],
  [0, PIGEON_BASKET.x, PIGEON_BASKET.y + 1, PIGEON_BASKET.z],
  [2.2, -46, 17, -11], [4.6, -66, 17.5, 1], [6.6, -80, 21, -17], [8.6, -99, 17.5, -36],
  [10.8, -127, 21, -30], [13, -151, 19, 3], [14.8, -150, 21, 27], [16.8, -114, 21.5, 36], [19, -70, 25, 30], [20.5, -45, 27, 22],
];
/** Where the eye goes as she passes: from which second, and to what. */
const LOOKS: readonly (readonly [from: number, to: number, at: { x: number; y: number; z: number }])[] = [
  [2.6, 5, WAYS_IN.gate.at], [6.8, 9.2, WAYS_IN.drain.at], [10.8, 13.4, WAYS_IN.skylight.at], [14.6, 17, WAYS_IN.wall.at],
];
/** Seconds for the eye to leave the bird and to come back to her. */
const GLANCE = 0.9;
/** How far the eye goes from the bird to the thing below: never all the way, she stays in the picture. */
const PULL = 0.6;

const curve = new CatmullRomCurve3(ROUTE.map(([, x, y, z]) => new Vector3(x, y, z)), false, 'centripetal');

/** Where the bird is `t` seconds in. */
export function birdAt(t: number): Vector3 {
  const next = Math.max(1, ROUTE.findIndex(([at]) => at > t));
  const last = ROUTE.length - 1;
  const i = t >= ROUTE[last][0] ? last : next;
  const [from, to] = [ROUTE[i - 1][0], ROUTE[i][0]];
  const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return curve.getPoint((i - 1 + k) / last);
}

/** The camera's keys: behind the bird, glancing at each thing she passes. */
export function flightKeys(): CameraKey[] {
  return Array.from({ length: SECONDS * KEYS_PER_SECOND + 1 }, (_, i) => {
    const t = i / KEYS_PER_SECOND;
    const bird = birdAt(t);
    const look = bird.clone().lerp(birdAt(t + 0.5), 0.8);
    for (const [from, to, at] of LOOKS) {
      const glance = Math.min(1, Math.max(0, (t - from) / GLANCE), Math.max(0, (to - t) / GLANCE));
      if (glance > 0) look.lerp(new Vector3(at.x, at.y, at.z), smooth(Math.min(1, glance)) * PULL);
    }
    const eye = birdAt(t - BEHIND);
    return { t, pos: [eye.x, eye.y + ABOVE, eye.z] as const, look: look.toArray(), fov: 58 };
  });
}

const smooth = (k: number): number => k * k * (3 - 2 * k);

export function pigeonFlight(refs: StoryRefs): Scene {
  const bird = makePigeon();
  refs.scene.add(bird.root);
  const fly = (t: number): void => {
    bird.root.position.copy(birdAt(t));
    bird.root.lookAt(birdAt(t + 0.12));
    bird.pose(t, true);
  };
  return {
    id: 'pigeon',
    shots: [{
      duration: SECONDS, camera: flightKeys(), ease: 'linear', handheld: 1.4, each: fly, fadeOut: 0.7,
      sounds: [{ t: 0, sound: 'wings' }, { t: 0.2, sound: 'music:calm_1' }, { t: 5.4, sound: 'wings', gain: 0.5 }, { t: 12.6, sound: 'wings', gain: 0.5 }],
      lines: [
        { at: 2.9, speaker: SPEAKER.arman, text: 'The gate. Porters, in and out, until dark.' },
        { at: 7, speaker: SPEAKER.arman, text: 'A drain, under the south wall.' },
        { at: 11, speaker: SPEAKER.arman, text: 'The palace. And a hole in its roof.' },
        { at: 14.9, speaker: SPEAKER.arman, text: 'The north wall. One man walks it, slowly.' },
      ],
    }],
    finish: () => {
      refs.scene.remove(bird.root);
      refs.restorePlayer();
    },
  };
}
