// Character factory: tailored people dyed per role, sharing geometry, materials and clips.
import type { AnimationClip, Group, SkinnedMesh } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AnimName, Character, CharacterFactory, CharacterRole } from '../core/types';
import { type Build, buildOf } from './build';
import { AnimatedCharacter } from './character';
import { type Library, loadLibrary } from './library';
import { BakedClip } from './motion/bakedClip';
import { Pose } from './motion/pose';
import { enter, wear } from './onStage';
import { shareSkeleton } from './rig';
import type { Palette } from './dye';
import { buildTemplate, FAR_MESH, NEAR_MESHES } from './template';
import { type ClipName, type Variant, pickVariant, variantKey } from './variants';

export async function loadCharacters(): Promise<CharacterFactory> {
  const lib = await loadLibrary();
  wear(lib.fabric);
  const templates = new Map<string, { group: Group; build: Build }>();
  const baked = new Map<ClipName, BakedClip>();

  const templateFor = (v: Variant): { group: Group; build: Build } => {
    const key = variantKey(v);
    let t = templates.get(key);
    if (!t) {
      const group = buildTemplate(lib, v, clipsOf(lib, v));
      templates.set(key, (t = { group, build: buildOf(cloneSkinned(group), lib.animRig, standing()) }));
    }
    return t;
  };
  const clip = (name: ClipName): BakedClip => {
    let b = baked.get(name);
    if (!b) baked.set(name, (b = new BakedClip(clipNamed(lib, name), lib.animRig)));
    return b;
  };
  const standing = (): Pose => {
    const pose = new Pose();
    clip('Idle_Loop').sample(0, false, pose);
    return pose;
  };

  return {
    create(role: CharacterRole, seed: number, dyes?: Palette): Character {
      const picked = pickVariant(role, seed);
      const variant = dyes ? { ...picked, dyes: { ...picked.dyes, ...dyes } } : picked;
      const { group, build } = templateFor(variant);
      const root = cloneSkinned(group);
      shareSkeleton(root);
      const mesh = (name: string): SkinnedMesh => root.getObjectByName(name) as SkinnedMesh;
      enter(root, NEAR_MESHES.map(mesh), mesh(FAR_MESH));
      return new AnimatedCharacter(root, { clip, of: (anim) => variant.clips[anim], stancePace: variant.stancePace }, build);
    },
  };
}

function clipNamed(lib: Library, name: ClipName): AnimationClip {
  const clip = lib.clips.get(name);
  if (!clip) throw new Error(`animation clip ${name} missing`);
  return clip;
}

/** The clips as loaded, for posing props into the hands. */
function clipsOf(lib: Library, v: Variant): Record<AnimName, AnimationClip> {
  const entries = Object.entries(v.clips).map(([anim, name]) => [anim, clipNamed(lib, name)]);
  return Object.fromEntries(entries) as Record<AnimName, AnimationClip>;
}
