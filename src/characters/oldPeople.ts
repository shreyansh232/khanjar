// People not yet tailored: the earlier low-detail models, dressed as they were. Each one goes when its replacement
// arrives in public/assets/characters/ (see PERSON_IDS in variants.ts), and this file with the last of them.
import {
  Box3, BufferGeometry, ConeGeometry, Group, Material, Matrix4, Mesh, MeshStandardMaterial, Object3D, Skeleton, SkinnedMesh,
  SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeSkinnedParts } from './mergeSkinned';
import { fuse, material, part, shared, STEEL } from './props';
import { attachAtWorld, worldPosition } from './rig';
import type { PersonId, Variant } from './variants';

export const OLD_MODEL_IDS = [
  'male_peasant', 'male_ranger', 'female_peasant', 'male_body', 'female_body', 'hair_beard', 'hair_parted', 'hair_long',
] as const;
export type OldModelId = (typeof OLD_MODEL_IDS)[number];
export type OldModels = Readonly<Record<OldModelId, Group>>;
type Headwear = 'turban' | 'pagri' | 'grand_turban' | 'helmet';

interface Costume {
  readonly outfit: OldModelId;
  readonly body: OldModelId;
  readonly hair: OldModelId;
  readonly headwear: Headwear | null;
}

const soldier = (headwear: Headwear): Costume => ({ outfit: 'male_ranger', body: 'male_body', hair: 'hair_beard', headwear });
const townsman = (hair: OldModelId, headwear: Headwear | null): Costume => ({ outfit: 'male_peasant', body: 'male_body', hair, headwear });
const woman: Costume = { outfit: 'female_peasant', body: 'female_body', hair: 'hair_long', headwear: null };
const COSTUMES: Partial<Record<PersonId, Costume>> = {
  guard_mail: soldier('helmet'), guard_quilt: soldier('turban'), brute: soldier('helmet'), agile: soldier('turban'), archer: soldier('pagri'),
  mukund: townsman('hair_beard', 'grand_turban'), man_jama: townsman('hair_beard', 'pagri'), man_dhoti: townsman('hair_parted', null),
  man_old: townsman('hair_beard', 'pagri'), woman_ghagra: woman, woman_peshwaz: woman,
};
const HIDDEN = ['Hood', 'Bracer'];
const HAIR_COLOUR = 0x1d1612;
const headGeometries = new WeakMap<BufferGeometry, BufferGeometry>();

function costumeOf(v: Variant): Costume {
  const costume = COSTUMES[v.person];
  if (!costume) throw new Error(`no old model stands in for ${v.person}`);
  return costume;
}

/** The skeleton this person's clips must be fitted to. */
export function oldRig(models: OldModels, v: Variant): Object3D {
  return models[costumeOf(v).outfit];
}

/** A dressed, dyed old model, `height` tall, standing on y = 0. */
export function dressOldModel(models: OldModels, v: Variant): Group {
  const c = costumeOf(v);
  const rig = cloneSkinned(models[c.outfit]);
  removeHidden(rig, HIDDEN);
  const head = addSkinnedParts(rig, models[c.body], true);
  addSkinnedParts(rig, models[c.hair], false);
  tint(rig, v);
  const fit = new Group();
  fit.add(rig);
  fit.updateMatrixWorld(true);
  const forward = worldPosition(rig, 'ball_l').sub(worldPosition(rig, 'foot_l'));
  fit.rotation.y = -Math.atan2(forward.x, forward.z);
  fit.updateMatrixWorld(true);
  const box = new Box3().setFromObject(fit);
  const scale = v.height / (box.max.y - box.min.y);
  fit.scale.setScalar(scale);
  fit.position.y = -box.min.y * scale;
  fit.updateMatrixWorld(true);
  if (c.headwear) attachHeadwear(rig, head, headwearProp(c.headwear, v.dyes.turban ?? 0xd8cfb8));
  mergeSkinnedParts(rig);
  return fit;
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
  const colour = /Peasant|Ranger/.test(m.name) ? (v.dyes.main ?? 0x8a6a4a)
    : /Regular|Superhero/.test(m.name) ? v.skin
      : /Hair/.test(m.name) ? HAIR_COLOUR : null;
  if (colour === null) return m;
  const copy = m.clone();
  copy.color.setHex(colour);
  return copy;
}

function attachHeadwear(rig: Object3D, headMeshes: SkinnedMesh[], prop: Object3D): void {
  const box = new Box3();
  for (const m of headMeshes) expandByDrawnVertices(box, m);
  const centre = box.getCenter(new Vector3());
  const world = new Matrix4().makeTranslation(centre.x, box.max.y - 0.085, centre.z);
  const bone = rig.getObjectByName('Head');
  if (!bone) throw new Error('bone Head missing');
  attachAtWorld(bone, prop, world);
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

/** Bones whose triangles make up the head (and neck) of a full body mesh. */
const HEAD_BONES = ['Head', 'neck_01'];

/**
 * Indices of triangles whose three vertices are all driven mostly by `keep` bones.
 * Used to cut the head out of a full body so it can sit on top of an outfit.
 */
function trianglesForBones(
  index: ArrayLike<number>, skinIndex: ArrayLike<number>, skinWeight: ArrayLike<number>, keep: ReadonlySet<number>,
): number[] {
  const dominant = (v: number): number => {
    let best = 0;
    for (let k = 1; k < 4; k++) if (skinWeight[v * 4 + k] > skinWeight[v * 4 + best]) best = k;
    return skinIndex[v * 4 + best];
  };
  const out: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i], index[i + 1], index[i + 2]];
    if (tri.every((v) => keep.has(dominant(v)))) out.push(...tri);
  }
  return out;
}

/** A geometry sharing `source`'s vertex buffers but drawing only the head triangles. */
function headOnlyGeometry(source: BufferGeometry, skeleton: Skeleton): BufferGeometry {
  const keep = new Set(HEAD_BONES.map((n) => skeleton.bones.findIndex((b) => b.name === n)).filter((i) => i >= 0));
  const index = source.getIndex();
  const skinIndex = source.getAttribute('skinIndex');
  const skinWeight = source.getAttribute('skinWeight');
  if (!index || !skinIndex || !skinWeight) throw new Error('body mesh is not indexed and skinned');
  const head = new BufferGeometry();
  for (const [name, attr] of Object.entries(source.attributes)) head.setAttribute(name, attr);
  head.setIndex(trianglesForBones(index.array, skinIndex.array, skinWeight.array, keep));
  head.computeBoundingSphere();
  return head;
}

/** Re-points a skinned mesh at same-named bones under `rigRoot`, keeping its own inverse binds. */
function rebind(mesh: SkinnedMesh, rigRoot: Object3D): void {
  const bones = mesh.skeleton.bones.map((b) => {
    const target = rigRoot.getObjectByName(b.name);
    if (!target) throw new Error(`bone ${b.name} missing from rig`);
    return target;
  });
  mesh.bind(new Skeleton(bones as typeof mesh.skeleton.bones, mesh.skeleton.boneInverses), mesh.bindMatrix);
}

const dome = (): BufferGeometry => shared('dome', () => new SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2));
const ring = (): BufferGeometry => shared('ring', () => new TorusGeometry(1, 0.32, 8, 20).rotateX(Math.PI / 2));

/** Wrapped cloth: a squashed dome over stacked rings. */
function turban(color: number, size: number): Group {
  const g = new Group();
  const cloth = material(color);
  g.add(part(dome(), cloth, -0.02, [0.112 * size, 0.1 * size, 0.125 * size]));
  g.add(part(ring(), cloth, -0.035, [0.112 * size, 0.1 * size, 0.124 * size]));
  g.add(part(ring(), cloth, 0.0, [0.104 * size, 0.09 * size, 0.116 * size]));
  return fuse(g);
}

/** Rai Mukund's turban: a tall crown under fat wrapped layers, a gold band, a jewel and a plume. */
function grandTurban(color: number): Group {
  const g = new Group();
  const cloth = material(0xf7f0dc);
  const gold = material(color, 0.6, 0.4);
  g.add(part(dome(), cloth, -0.03, [0.13, 0.2, 0.145]));
  const wraps: [y: number, radius: number, tilt: number][] = [[-0.035, 0.135, 0.05], [0.005, 0.128, -0.06], [0.045, 0.112, 0.07], [0.085, 0.09, -0.05]];
  for (const [y, radius, tilt] of wraps) {
    const wrap = part(ring(), cloth, y, [radius, radius * 0.9, radius * 1.1]);
    wrap.rotation.z = tilt;
    g.add(wrap);
  }
  g.add(part(ring(), gold, -0.005, [0.138, 0.03, 0.152]));
  const jewel = part(shared('jewel', () => new SphereGeometry(0.024, 10, 8)), material(0xb3122e, 0.2, 0.3), 0.0);
  jewel.position.z = 0.155;
  const plume = part(shared('plume', () => new ConeGeometry(0.02, 0.2, 8)), gold, 0.15);
  plume.position.z = 0.14;
  plume.rotation.x = 0.35;
  g.add(jewel, plume);
  return fuse(g);
}

function helmet(): Group {
  const g = new Group();
  const steel = material(STEEL, 0.8, 0.35);
  g.add(part(dome(), steel, -0.03, [0.125, 0.13, 0.135]));
  g.add(part(ring(), steel, -0.03, [0.127, 0.04, 0.137]));
  g.add(part(shared('spike', () => new ConeGeometry(0.02, 0.1, 8)), steel, 0.14));
  return fuse(g);
}

function headwearProp(kind: Headwear, color: number): Group {
  switch (kind) {
    case 'turban': return turban(color, 1.1);
    case 'pagri': return turban(color, 1);
    case 'grand_turban': return grandTurban(color);
    case 'helmet': return helmet();
  }
}
