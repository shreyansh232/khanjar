// Builds one ready-to-clone character per visual variant: outfit + head + hair on one skeleton,
// tinted materials, props pinned to bones, scaled to height with feet at y=0 facing +Z.
import {
  AnimationClip, AnimationMixer, Box3, BufferGeometry, Group, Material, Matrix4, Mesh, MeshStandardMaterial, Object3D,
  Quaternion, SkinnedMesh, Vector3,
} from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AnimName } from '../core/types';
import type { Library } from './library';
import { drawnTalwarProp, headwearProp, khanjarProp, sheathedTalwarProp, spearProp } from './props';
import { mergeSkinnedParts } from './mergeSkinned';
import { attachAtWorld, headOnlyGeometry, rebind, worldPosition } from './rig';
import type { Variant } from './variants';

/** Names of the two player daggers: one in the sash, one shown in the hand only while stabbing. */
export const BLADE_IN_HAND = 'khanjar_hand';
export const BLADE_IN_SASH = 'khanjar_sash';
/** Weapon props that swap between carried and in hand (see combat/armory.ts). */
export const TALWAR_AT_HIP = 'talwar_hip';
export const TALWAR_IN_HAND = 'talwar_hand';
export const SPEAR_IN_HAND = 'spear_hand';
export const SPEAR_ON_BACK = 'spear_back';

const UP = new Vector3(0, 1, 0);
const HAIR_COLOUR = 0x1d1612;
/** Clip time (s) at which the stab clip's fist is furthest forward. */
const STAB_CONTACT_TIME = 0.28;
/** Blade direction at the stab contact frame: forward and slightly down. */
const STAB_BLADE_DIRECTION = new Vector3(0, -0.25, 1).normalize();
const headGeometries = new WeakMap<BufferGeometry, BufferGeometry>();

export function buildTemplate(lib: Library, v: Variant, clips: Readonly<Record<AnimName, AnimationClip>>): Group {
  const rig = cloneSkinned(lib.models[v.outfit]);
  removeHidden(rig, v.hide);
  const head = addSkinnedParts(rig, lib.models[v.body], true);
  if (v.hair) addSkinnedParts(rig, lib.models[v.hair], false);
  tint(rig, v);

  const fit = new Group();
  fit.add(rig);
  const root = new Group();
  root.name = 'character';
  root.add(fit);
  normalize(root, fit, rig, v.height);
  if (v.headwear) attachHeadwear(rig, head, headwearProp(v.headwear, v.headwearColor));
  if (v.weapon === 'spear') attachSpears(root, rig, clips.idle, v.swordLength > 0);
  if (v.weapon === 'khanjar') attachKhanjars(root, rig, clips.stab);
  if (v.talwar) {
    attachToBone(rig, 'pelvis', named(sheathedTalwarProp(), TALWAR_AT_HIP), new Vector3(0.17, -0.02, 0.04),
      new Vector3(0.15, -1, -0.45));
  }
  if (v.swordLength > 0) attachInGrip(rig, named(drawnTalwarProp(v.swordLength), TALWAR_IN_HAND, false));
  mergeSkinnedParts(rig);
  root.traverse((o) => { if ((o as Mesh).isMesh) o.castShadow = true; });
  root.scale.set(v.girth, 1, v.girth);
  return root;
}

function named(prop: Object3D, name: string, visible = true): Object3D {
  prop.name = name;
  prop.visible = visible;
  return prop;
}

/** The spear in the fist; fighters also get one slung across the back, shown once they draw the talwar. */
function attachSpears(root: Object3D, rig: Object3D, idle: AnimationClip, fighter: boolean): void {
  posed(root, idle, 0, () => attachToHand(rig, named(spearProp(), SPEAR_IN_HAND), UP));
  if (!fighter) return;
  attachToBone(rig, 'spine_03', named(spearProp(), SPEAR_ON_BACK, false), new Vector3(0, -0.15, -0.17),
    new Vector3(1, 0.9, 0));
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

function removeHidden(rig: Object3D, tokens: readonly string[]): void {
  const doomed: Object3D[] = [];
  rig.traverse((o) => { if ((o as Mesh).isMesh && tokens.some((t) => o.name.includes(t))) doomed.push(o); });
  for (const o of doomed) o.removeFromParent();
}

/**
 * Copies the skinned meshes of `source` onto `rig`'s skeleton. For a full body only the head is kept
 * (the outfit covers the rest). Returns the meshes added.
 */
function addSkinnedParts(rig: Object3D, source: Object3D, headOnly: boolean): SkinnedMesh[] {
  const added: SkinnedMesh[] = [];
  source.traverse((o) => {
    if (!(o as SkinnedMesh).isSkinnedMesh) return;
    const src = o as SkinnedMesh;
    const isBody = headOnly && src.geometry.getAttribute('position').count > 3000;
    const geometry = isBody ? headGeometry(src) : src.geometry;
    const mesh = new SkinnedMesh(geometry, src.material);
    mesh.name = src.name;
    mesh.bindMatrix.copy(src.bindMatrix);
    mesh.position.copy(src.position);
    mesh.quaternion.copy(src.quaternion);
    mesh.scale.copy(src.scale);
    const parent = (src.parent && rig.getObjectByName(src.parent.name)) || rig;
    parent.add(mesh);
    mesh.skeleton = src.skeleton;
    rebind(mesh, rig);
    added.push(mesh);
  });
  return added;
}

function headGeometry(body: SkinnedMesh): BufferGeometry {
  let g = headGeometries.get(body.geometry);
  if (!g) headGeometries.set(body.geometry, (g = headOnlyGeometry(body.geometry, body.skeleton)));
  return g;
}

/** Cloth is authored greyscale, so multiplying by a colour dyes it. Skin gets a gentle tone shift. */
function tint(rig: Object3D, v: Variant): void {
  const dyed = new Map<Material, Material>();
  rig.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const swap = (m: Material): Material => {
      let out = dyed.get(m);
      if (!out) dyed.set(m, (out = dyedMaterial(m as MeshStandardMaterial, v)));
      return out;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
}

function dyedMaterial(m: MeshStandardMaterial, v: Variant): Material {
  const colour = /Peasant|Ranger/.test(m.name) ? v.cloth
    : /Regular|Superhero/.test(m.name) ? v.skin
      : /Hair/.test(m.name) ? HAIR_COLOUR : null;
  if (colour === null) return m;
  const copy = m.clone();
  copy.color.setHex(colour);
  return copy;
}

/** Turns the model to face +Z, scales it to `height` and drops its feet onto y = 0. */
function normalize(root: Group, fit: Group, rig: Object3D, height: number): void {
  root.updateMatrixWorld(true);
  const forward = worldPosition(rig, 'ball_l').sub(worldPosition(rig, 'foot_l'));
  fit.rotation.y = -Math.atan2(forward.x, forward.z);
  root.updateMatrixWorld(true);
  const box = new Box3().setFromObject(fit);
  const scale = height / (box.max.y - box.min.y);
  fit.scale.setScalar(scale);
  fit.position.y = -box.min.y * scale;
  root.updateMatrixWorld(true);
}

/** The middle of the headwear sits this far below the crown of the head, m, and tips back by this much (rad): it rests high on the brow and low on the neck, so the eyes stay free. */
const HEADWEAR = { depth: 0.05, tip: 0.3 } as const;

function attachHeadwear(rig: Object3D, headMeshes: SkinnedMesh[], prop: Object3D): void {
  const box = new Box3();
  for (const m of headMeshes) expandByDrawnVertices(box, m);
  const centre = box.getCenter(new Vector3());
  const world = new Matrix4().makeTranslation(centre.x, box.max.y - HEADWEAR.depth, centre.z).multiply(new Matrix4().makeRotationX(-HEADWEAR.tip));
  attachAtWorld(boneOf(rig, 'Head'), prop, world);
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
  const inSash = khanjarProp();
  inSash.name = BLADE_IN_SASH;
  attachToBone(rig, 'pelvis', inSash, new Vector3(0.06, 0.04, 0.13), new Vector3(0.5, 1, 0.3));
}

/** Bounds of the vertices a skinned mesh actually draws (head meshes share the whole body's buffers). */
function expandByDrawnVertices(box: Box3, mesh: SkinnedMesh): void {
  const index = mesh.geometry.getIndex();
  const count = index ? index.count : mesh.geometry.getAttribute('position').count;
  const p = new Vector3();
  for (let i = 0; i < count; i++) {
    mesh.getVertexPosition(index ? index.getX(i) : i, p);
    box.expandByPoint(mesh.localToWorld(p));
  }
}

function boneOf(rig: Object3D, name: string): Object3D {
  const bone = rig.getObjectByName(name);
  if (!bone) throw new Error(`bone ${name} missing`);
  return bone;
}
