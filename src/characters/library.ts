// Loads the people, what they are made of, and the shared animation clips, once.
import type { AnimationClip, Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadFabric, type Fabric } from './fabric';
import { PERSON_IDS, type ClipName, type PersonId } from './variants';

export interface Library {
  readonly people: Readonly<Record<PersonId, Group>>;
  readonly fabric: Fabric;
  readonly clips: ReadonlyMap<ClipName, AnimationClip>;
  /** Skeleton the clips were authored on (for proportion fitting). */
  readonly animRig: Group;
}

const url = (file: string): string => `${import.meta.env.BASE_URL}assets/characters/${file}`;

export async function loadLibrary(): Promise<Library> {
  const loader = new GLTFLoader();
  const [anims, fabric, ...models] = await Promise.all([
    loader.loadAsync(url('animations.glb')),
    loadFabric(PERSON_IDS),
    ...PERSON_IDS.map((id) => loader.loadAsync(url(`${id}.glb`))),
  ]);
  const people = Object.fromEntries(PERSON_IDS.map((id, i) => [id, models[i].scene])) as Record<PersonId, Group>;
  const clips = new Map(anims.animations.map((c) => [c.name as ClipName, c]));
  return { people, fabric, clips, animRig: anims.scene };
}
