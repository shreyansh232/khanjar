// Loads the people, what they are made of and carry, and the shared animation clips, once.
import type { AnimationClip, Group } from 'three';
import { loadModel } from '../loading/models';
import { stockArms } from './arms';
import { fitDhoti } from './dhoti';
import { loadFabric, type Fabric } from './fabric';
import { PERSON_IDS, type ClipName, type PersonId } from './variants';

export interface Library {
  readonly people: ReadonlyMap<PersonId, Group>;
  readonly fabric: Fabric;
  readonly clips: ReadonlyMap<ClipName, AnimationClip>;
  /** Skeleton the clips were authored on (for proportion fitting). */
  readonly animRig: Group;
}

export async function loadLibrary(): Promise<Library> {
  const [anims, arms, fabric, ...people] = await Promise.all([
    loadModel('characters/animations.glb'), loadModel('characters/arms.glb'), loadFabric(PERSON_IDS),
    ...PERSON_IDS.map(async (id) => [id, (await loadModel(`characters/${id}.glb`)).scene] as const),
  ]);
  stockArms(arms.scene, fabric.arms);
  for (const [, person] of people) fitDhoti(person);
  const clips = new Map(anims.animations.map((c) => [c.name as ClipName, c]));
  return { people: new Map(people), fabric, clips, animRig: anims.scene };
}
