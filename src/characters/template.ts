// Builds one ready-to-clone character per visual variant: a tailored person, dyed, scaled to height with feet at
// y=0 facing +Z, with weapons pinned to its bones.
import {
  AnimationClip, AnimationMixer, Color, Group, Matrix4, Mesh, Object3D, Quaternion, SkinnedMesh, Sphere, Vector3,
} from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AnimName } from '../core/types';
import { arm } from './arms';
import { dyed } from './dye';
import type { Library } from './library';
import { drawnTalwarProp, khanjarProp, plumeProp, sheathedKhanjarProp, sheathedTalwarProp, spearProp } from './props';
import { attachAtWorld, worldPosition } from './rig';
import type { Variant } from './variants';

/** Names of the two player daggers: one in the sash, one shown in the hand only while stabbing. */
export const BLADE_IN_HAND = 'khanjar_hand';
export const BLADE_IN_SASH = 'khanjar_sash';
/** Weapon props that swap between carried and in hand (see combat/armory.ts). */
export const TALWAR_AT_HIP = 'talwar_hip';
export const TALWAR_IN_HAND = 'talwar_hand';
export const SPEAR_IN_HAND = 'spear_hand';
/** The spear a fighter let go of to draw his sword; combat/armory.ts lays it on the ground where he stood. */
export const SPEAR_SET_DOWN = 'spear_down';

/** The meshes in every person's GLB: three drawn close up, one light stand-in for the distance. */
export const NEAR_MESHES = ['garment', 'skin', 'hair'] as const;
export const FAR_MESH = 'far';

const UP = new Vector3(0, 1, 0);
/** Clip time (s) at which the stab clip's fist is furthest forward. */
const STAB_CONTACT_TIME = 0.28;
/** Where a plume rises from the front of the turban, from the head bone, and which way it leans. */
const PLUME_AT = new Vector3(0, 0.19, 0.08);
const PLUME_LEAN = new Vector3(0, 1, -0.25);
/** Blade direction at the stab contact frame: forward and slightly down. */
const STAB_BLADE_DIRECTION = new Vector3(0, -0.25, 1).normalize();
/** Average colour of the painted skins, for stand-ins that have no picture (linear). */
const SKIN_MEAN = new Color(0.31, 0.155, 0.085);
/** Wide enough for every pose, so nobody pays to measure a moving body. */
const REACH = new Sphere(new Vector3(0, 0.95, 0), 1.9);

export function buildTemplate(lib: Library, v: Variant, clips: Readonly<Record<AnimName, AnimationClip>>): Group {
  const rig = tailored(lib, v);
  const root = new Group();
  root.name = 'character';
  root.add(rig);
  root.updateMatrixWorld(true);
  if (v.weapon === 'spear') attachSpears(root, rig, clips.idle, v.swordLength > 0);
  if (v.weapon === 'khanjar') attachKhanjars(root, rig, clips.stab);
  if (v.talwar) {
    attachToBone(rig, 'pelvis', named(sheathedTalwarProp(), TALWAR_AT_HIP), new Vector3(0.17, -0.02, 0.04),
      new Vector3(0.15, -1, -0.45));
  }
  if (v.shield) attachShield(rig);
  if (v.plume) attachToBone(rig, 'Head', plumeProp(), PLUME_AT, PLUME_LEAN);
  if (v.swordLength > 0) attachInGrip(rig, named(drawnTalwarProp(v.swordLength), TALWAR_IN_HAND, false));
  root.traverse((o) => { if ((o as Mesh).isMesh) o.castShadow = true; });
  root.scale.set(v.girth, 1, v.girth);
  return root;
}

function named(prop: Object3D, name: string, visible = true): Object3D {
  prop.name = name;
  prop.visible = visible;
  return prop;
}

/** The spear in the fist; fighters also have the one they set down to draw the talwar, hidden until then. */
function attachSpears(root: Object3D, rig: Object3D, idle: AnimationClip, fighter: boolean): void {
  posed(root, idle, 0, () => attachToHand(rig, named(spearProp(), SPEAR_IN_HAND), UP));
  if (!fighter) return;
  const down = named(spearProp(), SPEAR_SET_DOWN, false);
  down.matrixAutoUpdate = false;
  root.add(down);
}

/** A dhal slung across the shoulders, bosses outward. */
function attachShield(rig: Object3D): void {
  const slung = new Group();
  const shield = arm('dhal');
  shield.rotation.set(0.12, Math.PI, 0.5);
  slung.add(shield);
  attachToBone(rig, 'spine_03', slung, new Vector3(0, -0.06, -0.13), UP);
}

/**
 * Puts a sword in the right fist the way the sword clips hold it: the handle runs across the palm along the
 * knuckle line (little finger → index finger) and the curved edge faces the knuckles.
 */
function attachInGrip(rig: Object3D, prop: Object3D): void {
  const grip = worldPosition(rig, 'hand_r').lerp(worldPosition(rig, 'middle_01_r'), 0.6);
  const along = worldPosition(rig, 'index_01_r').sub(worldPosition(rig, 'pinky_01_r')).normalize();
  const knuckles = worldPosition(rig, 'middle_01_r').sub(worldPosition(rig, 'hand_r'));
  const back = knuckles.addScaledVector(along, -knuckles.dot(along)).normalize().negate();
  const side = new Vector3().crossVectors(back, along);
  const basis = new Matrix4().makeBasis(back, along, side).setPosition(grip);
  attachAtWorld(boneOf(rig, 'hand_r'), prop, basis);
}

/** The person's own model, dyed and scaled; its feet already stand on y = 0. */
function tailored(lib: Library, v: Variant): Group {
  const rig = new Group();
  rig.add(cloneSkinned(lib.people.get(v.person)!));
  dress(rig, lib, v);
  rig.scale.setScalar(v.height / (rig.getObjectByName('Armature')!.userData.height as number));
  return rig;
}

/** Dyes every mesh and gives it its material. Skin is painted, so close up its "dye" is only a change of tone. */
function dress(rig: Object3D, lib: Library, v: Variant): void {
  const tone = new Color(v.skin);
  const flatSkin = tone.clone().multiply(SKIN_MEAN).getHex();
  const materials = { garment: lib.fabric.garment, skin: lib.fabric.skin(v.person), hair: lib.fabric.hair, [FAR_MESH]: lib.fabric.garment };
  for (const [name, material] of Object.entries(materials)) {
    const mesh = rig.getObjectByName(name) as SkinnedMesh | undefined;
    if (!mesh) throw new Error(`${v.person} has no ${name} mesh`);
    mesh.geometry = dyed(mesh.geometry, { ...v.dyes, skin: name === FAR_MESH ? flatSkin : v.skin });
    mesh.geometry.boundingSphere = REACH;
    mesh.boundingSphere = REACH;
    mesh.material = material;
  }
}

/** Puts a weapon in the right fist (current pose) with its +Y pointing along `direction` in world space. */
function attachToHand(rig: Object3D, prop: Object3D, direction: Vector3): void {
  const grip = worldPosition(rig, 'hand_r').lerp(worldPosition(rig, 'middle_01_r'), 0.6);
  const world = new Matrix4().compose(grip, new Quaternion().setFromUnitVectors(UP, direction), new Vector3(1, 1, 1));
  attachAtWorld(boneOf(rig, 'hand_r'), prop, world);
}

/** Runs `fn` with the rig held in `clip`'s pose at `time`, so props can be aligned to a real grip. */
function posed(root: Object3D, clip: AnimationClip, time: number, fn: () => void): void {
  const mixer = new AnimationMixer(root);
  const action = mixer.clipAction(clip).play();
  mixer.setTime(time);
  root.updateMatrixWorld(true);
  fn();
  action.stop();
  mixer.uncacheRoot(root);
}

/** Hangs a prop from a bone: `offset` from it, +Y of the prop along `direction` (model space). */
function attachToBone(rig: Object3D, bone: string, prop: Object3D, offset: Vector3, direction: Vector3): void {
  const at = worldPosition(rig, bone).add(offset);
  const turn = new Quaternion().setFromUnitVectors(UP, direction.clone().normalize());
  attachAtWorld(boneOf(rig, bone), prop, new Matrix4().compose(at, turn, new Vector3(1, 1, 1)));
}

function attachKhanjars(root: Object3D, rig: Object3D, stab: AnimationClip): void {
  const inHand = khanjarProp();
  inHand.name = BLADE_IN_HAND;
  inHand.visible = false;
  posed(root, stab, STAB_CONTACT_TIME, () => attachToHand(rig, inHand, STAB_BLADE_DIRECTION));
  const inSash = sheathedKhanjarProp();
  inSash.name = BLADE_IN_SASH;
  attachToBone(rig, 'pelvis', inSash, new Vector3(0.06, 0.04, 0.13), new Vector3(0.5, 1, 0.3));
}

function boneOf(rig: Object3D, name: string): Object3D {
  const bone = rig.getObjectByName(name);
  if (!bone) throw new Error(`bone ${name} missing`);
  return bone;
}
