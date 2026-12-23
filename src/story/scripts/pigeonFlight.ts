// The pigeon over the qila (~21 s). One unbroken shot: the camera goes up with the bird from the overlook, over the
// gate, down the south wall to the drain, across the palace roof and home along the north wall. Arman reads the fort
// from what she passes. Reading walls from a pigeon's flight is this story's invention, not a Mughal practice.
import { CatmullRomCurve3, Vector3 } from 'three';
import { makePigeon } from '../../game/pigeon';
import { PIGEON_BASKET, WAYS_IN } from '../../game/places';
import type { CameraKey } from '../keyframes';
import type { Scene } from '../types';
import { SPEAKER } from './shared';
import type { StoryRefs } from './refs';

export const SECONDS = 21;
/** The camera flies this far behind the bird, in seconds of its flight, and this much above it, m. */
const BEHIND = 0.2;
const ABOVE = 0.42;
const FOV = 56;
const KEYS_PER_SECOND = 10;

/** Her way round, as points and the second she passes each. She makes for each thing before she turns from it. */
const ROUTE: readonly (readonly [t: number, x: number, y: number, z: number])[] = [
  [-1.2, PIGEON_BASKET.x + 4, PIGEON_BASKET.y + 2.6, PIGEON_BASKET.z - 1.6],
  [0, PIGEON_BASKET.x, PIGEON_BASKET.y + 2.4, PIGEON_BASKET.z],
  [2, -42, 13, -12], [4.4, -57, 13, -11], [6.2, -67, 12.5, -25], [7.6, -76, 9.5, -38], [9.6, -96, 6.5, -39.5],
  [11.2, -114, 13, -37], [12.6, -128, 20, -21], [14.4, -143, 18, 3], [16, -151, 18.5, 22], [17.6, -142, 18.5, 33], [19.4, -119, 18, 34.5], [21, -92, 21, 35], [22.5, -68, 23, 31],
];

export interface Sight {
  /** The eye is on it between these seconds. */
  readonly from: number;
  readonly to: number;
  readonly at: Vector3;
  readonly name: string;
  readonly text: string;
}

const spot = ({ x, y, z }: { x: number; y: number; z: number }, up: number): Vector3 => new Vector3(x, y + up, z);
/** What Arman makes out as she passes. */
export const SIGHTS: readonly Sight[] = [
  { from: 2.2, to: 5, at: spot(WAYS_IN.gate.at, 2.4).setX(WAYS_IN.gate.at.x + 3), name: WAYS_IN.gate.label, text: 'The gate. Porters, in and out, until dark.' },
  { from: 6.8, to: 9.8, at: spot(WAYS_IN.drain.at, 1), name: WAYS_IN.drain.label, text: 'A drain, under the south wall.' },
  { from: 12.7, to: 15.8, at: spot(WAYS_IN.skylight.at, 0.4), name: WAYS_IN.skylight.label, text: 'The palace. And a hole in its roof.' },
  { from: 17, to: 20.2, at: spot(WAYS_IN.wall.at, 1), name: WAYS_IN.wall.label, text: 'The north wall. One man walks it, slowly.' },
];
/** Seconds for the eye to leave the bird and to come back to her. */
const GLANCE = 1.1;
/** How far the eye goes from the bird to the thing below: never all the way, she stays in the picture. */
const PULL = 0.62;

const curve = new CatmullRomCurve3(ROUTE.map(([, x, y, z]) => new Vector3(x, y, z)), false, 'centripetal');

/** Where the bird is `t` seconds in. */
export function birdAt(t: number): Vector3 {
  const last = ROUTE.length - 1;
  const next = ROUTE.findIndex(([at]) => at > t);
  const i = next < 0 ? last : Math.max(1, next);
  const [from, to] = [ROUTE[i - 1][0], ROUTE[i][0]];
  const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return curve.getPoint((i - 1 + k) / last);
}

/** The camera's keys: close behind the bird, turning toward each thing she passes. */
export function flightKeys(): CameraKey[] {
  return Array.from({ length: SECONDS * KEYS_PER_SECOND + 1 }, (_, i) => {
    const t = i / KEYS_PER_SECOND;
    const eye = birdAt(t - BEHIND);
    eye.y += ABOVE;
    const facing = birdAt(t + 0.35).sub(eye).normalize();
    for (const { from, to, at } of SIGHTS) {
      const glance = Math.min(1, (t - from) / GLANCE, (to - t) / GLANCE);
      if (glance > 0) facing.lerp(at.clone().sub(eye).normalize(), smooth(glance) * PULL).normalize();
    }
    return { t, pos: eye.toArray(), look: facing.multiplyScalar(10).add(eye).toArray(), fov: FOV };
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
      lines: SIGHTS.map(({ from, to, text }) => ({ at: from + 0.5, until: to + 0.6, speaker: SPEAKER.arman, text })),
      pins: SIGHTS.map(({ from, to, at, name }) => ({ from: from + 0.5, to, at: at.toArray(), text: name })),
    }],
    finish: () => {
      refs.scene.remove(bird.root);
      refs.restorePlayer();
    },
  };
}
