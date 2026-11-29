// Character factory: Quaternius humans (CC0) dressed per role, sharing geometry, materials and clips.
import { AnimationClip, Group, Object3D } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AnimName, Character, CharacterFactory, CharacterRole } from '../core/types';
import { AnimatedCharacter, type NaturalSpeeds } from './character';
import { measureGroundSpeed } from './stride';
import { type Library, loadLibrary } from './library';
import { shareSkeleton } from './mergeSkinned';
import { scalePelvis } from './rig';
import { buildTemplate } from './template';
import { type ClipName, type OutfitId, type Variant, pickVariant, variantKey } from './variants';

export async function loadCharacters(): Promise<CharacterFactory> {
  const lib = await loadLibrary();
  const templates = new Map<string, Group>();
  const clipSets = new Map<string, Record<AnimName, AnimationClip>>();
  const speeds = new Map<string, NaturalSpeeds>();

  const templateFor = (v: Variant): Group => {
    const key = variantKey(v);
    let t = templates.get(key);
    if (!t) templates.set(key, (t = buildTemplate(lib, v, clipsFor(v))));
    return t;
  };
  const clipsFor = (v: Variant): Record<AnimName, AnimationClip> => {
    const key = `${v.outfit}|${Object.values(v.clips).join(',')}`;
    let set = clipSets.get(key);
    if (!set) clipSets.set(key, (set = fittedClips(lib, v)));
    return set;
  };

  return {
    create(role: CharacterRole, seed: number): Character {
      const variant = pickVariant(role, seed);
      const template = templateFor(variant);
      const clips = clipsFor(variant);
      const key = variantKey(variant);
      let natural = speeds.get(key);
      if (!natural) {
        natural = { walk: measureGroundSpeed(template, clips.walk), run: measureGroundSpeed(template, clips.run) };
        speeds.set(key, natural);
      }
      const root = cloneSkinned(template);
      shareSkeleton(root);
      return new AnimatedCharacter(root, clips, natural);
    },
  };
}

const pelvisRatios = new Map<OutfitId, number>();

/** Clips with the hip-height track scaled to this outfit's leg length, so feet stay on the ground. */
function fittedClips(lib: Library, v: Variant): Record<AnimName, AnimationClip> {
  let ratio = pelvisRatios.get(v.outfit);
  if (ratio === undefined) {
    ratio = pelvisHeight(lib.models[v.outfit]) / pelvisHeight(lib.animRig);
    pelvisRatios.set(v.outfit, ratio);
  }
  const out = {} as Record<AnimName, AnimationClip>;
  for (const [anim, clipName] of Object.entries(v.clips) as [AnimName, ClipName][]) {
    const clip = lib.clips.get(clipName);
    if (!clip) throw new Error(`animation clip ${clipName} missing`);
    out[anim] = scalePelvis(clip, ratio);
  }
  return out;
}

function pelvisHeight(rig: Object3D): number {
  const pelvis = rig.getObjectByName('pelvis');
  if (!pelvis) throw new Error('rig has no pelvis');
  return pelvis.position.length();
}
