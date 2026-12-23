// Loads the people, what they are made of, and the shared animation clips, once.
import type { AnimationClip, Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadFabric, type Fabric } from './fabric';
import { OLD_MODEL_IDS, type OldModelId, type OldModels } from './oldPeople';
import { TAILORED, type ClipName, type PersonId } from './variants';

export interface Library {
  readonly people: ReadonlyMap<PersonId, Group>;
  readonly old: OldModels;
  readonly fabric: Fabric;
  readonly clips: ReadonlyMap<ClipName, AnimationClip>;
  /** Skeleton the clips were authored on (for proportion fitting). */
  readonly animRig: Group;
}

const url = (file: string): string => `${import.meta.env.BASE_URL}assets/characters/${file}`;

export async function loadLibrary(): Promise<Library> {
  const loader = new GLTFLoader();
  const scenes = <Id extends string>(ids: readonly Id[]): Promise<[Id, Group][]> =>
    Promise.all(ids.map(async (id) => [id, (await loader.loadAsync(url(`${id}.glb`))).scene]));
  const [anims, fabric, people, old] = await Promise.all([
    loader.loadAsync(url('animations.glb')), loadFabric(TAILORED), scenes(TAILORED), scenes(OLD_MODEL_IDS),
  ]);
  const clips = new Map(anims.animations.map((c) => [c.name as ClipName, c]));
  return { people: new Map(people), old: Object.fromEntries(old) as Record<OldModelId, Group>, fabric, clips, animRig: anims.scene };
}
