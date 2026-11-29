// Loads the character GLBs and the shared animation clips once.
import type { AnimationClip, Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { BodyId, ClipName, HairId, OutfitId } from './variants';

export type ModelId = OutfitId | BodyId | HairId;

const MODEL_IDS: readonly ModelId[] = [
  'male_peasant', 'male_ranger', 'female_peasant', 'male_body', 'female_body', 'hair_beard', 'hair_parted', 'hair_long',
];

export interface Library {
  readonly models: Readonly<Record<ModelId, Group>>;
  readonly clips: ReadonlyMap<ClipName, AnimationClip>;
  /** Skeleton the clips were authored on (for proportion fitting). */
  readonly animRig: Group;
}

const url = (file: string): string => `${import.meta.env.BASE_URL}assets/characters/${file}`;

export async function loadLibrary(): Promise<Library> {
  const loader = new GLTFLoader();
  const [anims, ...models] = await Promise.all([
    loader.loadAsync(url('animations.glb')),
    ...MODEL_IDS.map((id) => loader.loadAsync(url(`${id}.glb`))),
  ]);
  const byId = Object.fromEntries(MODEL_IDS.map((id, i) => [id, models[i].scene])) as Record<ModelId, Group>;
  const clips = new Map(anims.animations.map((c) => [c.name as ClipName, c]));
  return { models: byId, clips, animRig: anims.scene };
}
