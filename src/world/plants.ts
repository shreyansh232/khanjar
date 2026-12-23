// Everything that grows: neem, pipal, fig, mango, palm, cypress, flowers and grass. Each kind is one grown model
// (plants.glb) drawn as instances, a plot of ground at a time, with fewer and larger leaves when far away.
import {
  BufferAttribute, Color, DoubleSide, Group, InstancedMesh, LOD, Matrix4, MeshStandardMaterial, Quaternion, SRGBColorSpace, TextureLoader,
  Vector3, type BufferGeometry, type Material, type Mesh,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useSharedUniforms } from '../render/shaderGlobals';
import { LEAF_ALPHA, LEAF_LIGHT, LEAF_NORMAL, LEAF_SWAY } from '../render/shaders/leaves';
import { plantStand } from './plantStands';
import { createRng, range } from './rand';

export type Species = 'neem' | 'neem2' | 'pipal' | 'fig' | 'mango' | 'palm' | 'cypress' | 'rose' | 'marigold' | 'hedge' | 'grass' | 'reed';

export interface Plant {
  readonly species: Species;
  readonly x: number;
  readonly z: number;
  /** Height (m). */
  readonly h: number;
  /** Spread relative to the height it was grown at. */
  readonly girth?: number;
  /** Ground under it. */
  readonly y?: number;
  /** Colour of its flowers. */
  readonly bloom?: number;
  /** Which way it faces (rad); left out, it stands as it happened to grow. */
  readonly turn?: number;
}

interface Model {
  /** Low plants have no `sparse` and `sparsest` shapes: they are not drawn from afar. */
  readonly parts: readonly ModelPart[];
}
interface ModelPart { readonly geometry: BufferGeometry; readonly sparse?: BufferGeometry; readonly sparsest?: BufferGeometry; readonly part: Part }
type Part = 'leaves' | 'wood' | 'bloom';

/** Side of the squares of ground whose plants are drawn, or left out, together (m). */
const PLOT = 40;
/** From this far off (m) a tree is drawn with a smaller share of its leaves, each larger, and only its main boughs. */
const SPARSE = { from: 55, leaves: 0.3, spread: 1.7, wood: 0.35 } as const;
/** Farther still, all the trees on a stretch of ground at least `side` wide are drawn together, whatever their kind. */
const SPARSEST = { from: 160, side: 80, leaves: 0.1, spread: 2.9, wood: 0.06 } as const;
/** A step changes back only this share of its distance nearer, so standing on the line does not make it flicker. */
const RELUCTANCE = 0.08;
/** Low plants are not drawn at all beyond this (m). */
const LOW_REACH = 48;
const LOW: ReadonlySet<Species> = new Set<Species>(['grass', 'reed', 'marigold', 'rose', 'hedge']);
const BLADES: ReadonlySet<Species> = new Set<Species>(['grass', 'reed']);
/** How far (as a share of height) wind carries the top. */
const SWAY: Partial<Record<Species, number>> = { palm: 0.02, cypress: 0.012, grass: 0.12, reed: 0.1, rose: 0.03, marigold: 0.03, hedge: 0.01 };
const TREE_SWAY = 0.007;

/** Leaf and grass tints laid over the painted leaves: midsummer dust, new growth, dry stems. */
const TINTS: Partial<Record<Species, readonly number[]>> = {
  grass: [0xb9b36a, 0x9fae5c, 0xc9b878, 0x8ba052], reed: [0xc7b77c, 0xb5a768, 0xa3a35c],
};
const LEAF_TINTS = [0xffffff, 0xf2eed0, 0xe6f0d8, 0xfaf2dc] as const;
const BARK_TINTS = [0x9a8069, 0x86705c, 0xa68d74] as const;
const UP = new Vector3(0, 1, 0);

const models = new Map<Species, Model>();
let leafPicture: MeshStandardMaterial['map'] = null;
const materials = new Map<Species, MeshStandardMaterial>();

/** Loads the grown models once; planting before that plants nothing, which is all a test without files needs. */
export async function loadPlants(): Promise<void> {
  const base = `${import.meta.env.BASE_URL}assets/world/`;
  const [{ scene }, picture] = await Promise.all([new GLTFLoader().loadAsync(`${base}plants.glb`), new TextureLoader().loadAsync(`${base}leaves.webp`)]);
  picture.colorSpace = SRGBColorSpace;
  picture.anisotropy = 4;
  picture.flipY = false;
  leafPicture = picture;
  const parts = new Map<Species, ModelPart[]>();
  for (const node of scene.children) {
    const [species, part] = node.name.split('_') as [Species, Part];
    const { geometry } = node as Mesh;
    const thinned = ({ leaves, spread, wood }: typeof SPARSE | typeof SPARSEST) => (part === 'wood' ? firstShare(geometry, wood) : sparse(geometry, leaves, spread));
    const own = LOW.has(species) ? { geometry, part } : { geometry, part, sparse: thinned(SPARSE), sparsest: thinned(SPARSEST) };
    parts.set(species, [...(parts.get(species) ?? []), own]);
  }
  for (const [species, list] of parts) models.set(species, { parts: list });
}

/** The same shape drawn only as far as its first `share` of triangles (the tool puts the thickest limbs first). */
function firstShare(source: BufferGeometry, share: number): BufferGeometry {
  const out = source.clone();
  const index = source.getIndex()!;
  const count = Math.ceil((index.count * share) / 3) * 3;
  out.setIndex(new BufferAttribute(index.array.slice(0, count), 1));
  return out;
}

/** A crown of fewer cards, each grown about its middle to cover the same sky. Cards are four corners, in random order. */
function sparse(source: BufferGeometry, share: number, spread: number): BufferGeometry {
  if (source.getAttribute('position').count % 4) return source;
  const out = firstShare(source, share);
  const position = (source.getAttribute('position') as BufferAttribute).clone();
  const [middle, corner] = [new Vector3(), new Vector3()];
  for (let card = 0; card < position.count; card += 4) {
    middle.set(0, 0, 0);
    for (let i = 0; i < 4; i++) middle.add(corner.fromBufferAttribute(position, card + i));
    middle.divideScalar(4);
    for (let i = 0; i < 4; i++) {
      corner.fromBufferAttribute(position, card + i).sub(middle).multiplyScalar(spread).add(middle);
      position.setXYZ(card + i, corner.x, corner.y, corner.z);
    }
  }
  return out.setAttribute('position', position);
}

function leafMaterial(species: Species): MeshStandardMaterial {
  let material = materials.get(species);
  if (material) return material;
  material = new MeshStandardMaterial({ map: leafPicture, alphaTest: 0.42, side: DoubleSide, roughness: 0.62, vertexColors: true });
  material.name = 'leaves';
  material.defines = { ...material.defines, KH_THROUGH: 1, KH_SWAY: (SWAY[species] ?? TREE_SWAY).toFixed(4), ...(BLADES.has(species) && { KH_BLADES: 1 }) };
  material.onBeforeCompile = (shader) => {
    useSharedUniforms(shader);
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'uniform float uTime;\nvoid main() {')
      .replace('#include <begin_vertex>', `#include <begin_vertex>${LEAF_SWAY}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', LEAF_ALPHA)
      .replace('#include <normal_fragment_begin>', LEAF_NORMAL)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${LEAF_LIGHT}`);
  };
  material.customProgramCacheKey = () => 'leaves';
  materials.set(species, material);
  return material;
}

/** Plants standing near one another, those of each `kind` apart. */
function byPlot(plants: readonly Plant[], side: number, kind: (p: Plant) => string = () => ''): Plant[][] {
  const plots = new Map<string, Plant[]>();
  for (const p of plants) {
    const key = `${kind(p)}:${Math.floor(p.x / side)}:${Math.floor(p.z / side)}`;
    const plot = plots.get(key);
    if (plot) plot.push(p);
    else plots.set(key, [p]);
  }
  return [...plots.values()];
}

/** Grown plants as instances. `patch` adapts the materials, for example to a thinner haze over far country; far country also wants larger plots. */
export function plantAll(
  plants: readonly Plant[], bark: Material, shadows: boolean, patch: (m: MeshStandardMaterial) => Material = (m) => m,
  plot = PLOT,
): Group {
  const group = new Group();
  group.name = 'world:plants';
  const known = plants.filter((p) => models.has(p.species));
  const wood = patch(bark as MeshStandardMaterial);
  const material = (species: Species, part: Part) => (part === 'wood' ? wood : patched(leafMaterial(species), patch));
  for (const stretch of byPlot(known, Math.max(SPARSEST.side, plot))) {
    const plots = byPlot(stretch, plot, (p) => p.species).map((own) => plotOf(own, material, shadows));
    const trees = stretch.filter((p) => !LOW.has(p.species));
    if (trees.length === 0) {
      group.add(...plots);
      continue;
    }
    const lod = new LOD();
    lod.position.copy(middleOf(stretch));
    const near = new Group();
    near.position.copy(lod.position).negate();
    near.add(...plots);
    lod.addLevel(near, 0);
    lod.addLevel(standOf(trees, lod.position, material), SPARSEST.from, RELUCTANCE);
    group.add(lod);
  }
  return group;
}

type MaterialOf = (species: Species, part: Part) => Material;

/** `patch` makes a new material each time, and one for each kind of leaf is enough. */
const patches = new Map<unknown, Map<MeshStandardMaterial, Material>>();
function patched(leaves: MeshStandardMaterial, patch: (m: MeshStandardMaterial) => Material): Material {
  const known = patches.get(patch) ?? new Map<MeshStandardMaterial, Material>();
  patches.set(patch, known);
  if (!known.has(leaves)) known.set(leaves, patch(leaves));
  return known.get(leaves)!;
}

const middleOf = (own: readonly Plant[]): Vector3 => own.reduce((sum, p) => sum.add(new Vector3(p.x, p.y ?? 0, p.z)), new Vector3()).divideScalar(own.length);

/** Plants of one kind on one plot: whole near by, with fewer leaves farther off; low ones then not at all. */
function plotOf(own: readonly Plant[], material: MaterialOf, shadows: boolean): LOD {
  const { species } = own[0];
  const lod = new LOD();
  lod.position.copy(middleOf(own));
  const [near, far] = [new Group(), new Group()];
  for (const { geometry, sparse: thin, part } of models.get(species)!.parts) {
    near.add(instances(geometry, material(species, part), own, lod.position, part, shadows));
    if (thin) far.add(instances(thin, material(species, part), own, lod.position, part, shadows));
  }
  lod.addLevel(near, 0);
  lod.addLevel(far, LOW.has(species) ? LOW_REACH : SPARSE.from, RELUCTANCE);
  return lod;
}

/** All trees of a stretch of ground in two draws, one for leaves and one for wood. They sway as the broad trees do. */
function standOf(trees: readonly Plant[], centre: Vector3, material: MaterialOf): Group {
  const stand = new Group();
  for (const part of ['leaves', 'wood'] as const) {
    const shapes = trees.flatMap((p) => models.get(p.species)!.parts.filter((m) => m.part === part).map((m) => ({ geometry: m.sparsest!, matrix: standing(p, centre), color: tintOf(p, part) })));
    stand.add(plantStand(shapes, material('neem', part)));
  }
  return stand;
}

/** One part of every plant in a plot. */
function instances(geometry: BufferGeometry, material: Material, own: readonly Plant[], centre: Vector3, part: Part, shadows: boolean): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, own.length);
  own.forEach((p, i) => {
    mesh.setMatrixAt(i, standing(p, centre));
    mesh.setColorAt(i, tintOf(p, part));
  });
  mesh.computeBoundingSphere();
  mesh.castShadow = shadows && !LOW.has(own[0].species);
  mesh.receiveShadow = shadows;
  return mesh;
}

/** Plants are turned, widened and tinted by the place they stand on, so crown, trunk and flowers agree at any distance. */
function chances(p: Plant): { turn: number; wide: number; pick: number; shade: number } {
  const rng = createRng(Math.floor(Math.abs(p.x * 131.7 + p.z * 71.3) * 10) + 1);
  const wide = range(rng, 0.9, 1.12);
  return { wide, turn: p.turn ?? rng() * Math.PI * 2, pick: rng(), shade: range(rng, 0.9, 1.1) };
}

function standing(p: Plant, centre: Vector3): Matrix4 {
  const { wide, turn } = chances(p);
  const across = p.h * (p.girth ?? 1) * wide;
  return new Matrix4().compose(
    new Vector3(p.x - centre.x, (p.y ?? 0) - centre.y, p.z - centre.z), new Quaternion().setFromAxisAngle(UP, turn), new Vector3(across, p.h, across),
  );
}

function tintOf(p: Plant, part: Part): Color {
  const { pick, shade } = chances(p);
  const tints = part === 'wood' ? BARK_TINTS : TINTS[p.species] ?? LEAF_TINTS;
  return new Color(part === 'bloom' ? p.bloom ?? 0xe8932a : tints[Math.floor(pick * tints.length)]).multiplyScalar(shade);
}
