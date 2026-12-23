// Loads the people, what they are made of and carry, and the shared animation clips, once.
import type { AnimationClip, Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { stockArms } from './arms';
import { loadFabric, type Fabric } from './fabric';
import { PERSON_IDS, type ClipName, type PersonId } from './variants';

export interface Library {
  readonly people: ReadonlyMap<PersonId, Group>;
  readonly fabric: Fabric;
  readonly clips: ReadonlyMap<ClipName, AnimationClip>;
  /** Skeleton the clips were authored on (for proportion fitting). */
  readonly animRig: Group;
}

const url = (file: string): string => `${import.meta.env.BASE_URL}assets/characters/${file}`;

export async function loadLibrary(): Promise<Library> {
  const loader = new GLTFLoader();
  const [anims, arms, fabric, ...people] = await Promise.all([
    loader.loadAsync(url('animations.glb')), loader.loadAsync(url('arms.glb')), loadFabric(PERSON_IDS),
    ...PERSON_IDS.map(async (id) => [id, (await loader.loadAsync(url(`${id}.glb`))).scene] as const),
  ]);
  stockArms(arms.scene, fabric.garment);
  const clips = new Map(anims.animations.map((c) => [c.name as ClipName, c]));
  return { people: new Map(people), fabric, clips, animRig: anims.scene };
}
