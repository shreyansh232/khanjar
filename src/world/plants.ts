// Everything that grows: neem, pipal, fig, mango, palm, cypress, flowers and grass. Each kind is one grown model
// (plants.glb): trees in stands (treeStand.ts) with fewer and larger leaves the farther off they are, low plants as
// instances, a plot of ground at a time, and only near by.
import {
  BufferAttribute, Color, DoubleSide, Group, InstancedMesh, LOD, Matrix4, MeshStandardMaterial, Quaternion, SRGBColorSpace, TextureLoader,
  Vector3, type BufferGeometry, type Material, type Mesh,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useSharedUniforms } from '../render/shaderGlobals';
import { CROWN_GAP, LEAF_ALPHA, LEAF_LIGHT, LEAF_NORMAL, LEAF_PARS, LEAF_SWAY, WOOD_PARS, WOOD_VERTEX } from '../render/shaders/leaves';
import { createRng, range } from './rand';
import { TreeStand } from './treeStand';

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
  readonly parts: readonly ModelPart[];
  /** The trunk and the main boughs alone; low plants have none. */
  readonly boughs?: BufferGeometry;
}
/** `shapes`: one for each step of `STEPS`, or of `LOW_STEPS` for low plants. */
interface ModelPart { readonly shapes: readonly BufferGeometry[]; readonly part: Part }
type Part = 'leaves' | 'wood' | 'bloom';

/** Side of the squares of ground whose low plants are drawn, or left out, together (m). */
const PLOT = 10;
/** From each distance (m) on, a tree has this share of its leaves, each larger, and only its main boughs. */
const STEPS = [
  { from: 0, leaves: 1, spread: 1, wood: 1 }, { from: 32, leaves: 0.55, spread: 1.3, wood: 0.6 },
  { from: 60, leaves: 0.3, spread: 1.7, wood: 0.35 }, { from: 130, leaves: 0.1, spread: 2.9, wood: 0.06 },
  { from: 210, leaves: 0.025, spread: 5.4, wood: 0.02 },
] as const;
/** The same for a plot of low plants, by the distance to its middle; beyond the last they are not drawn at all. */
const LOW_STEPS = [{ from: 0, leaves: 1, spread: 1, wood: 1 }, { from: 16, leaves: 0.4, spread: 1.5, wood: 0.3 }] as const;
const LOW_REACH = 29;
const RELUCTANCE = 0.08;
/** Share of a tree's wood, thickest first, that is its trunk and main boughs. Palm and cypress are all trunk. */
const BOUGHS = 0.17;
const ALL_TRUNK: ReadonlySet<Species> = new Set<Species>(['palm', 'cypress']);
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
const ORIGIN = new Vector3();

const models = new Map<Species, Model>();
let leafPicture: MeshStandardMaterial['map'] = null;
/** Leaves that sway alike share a material, so that they can share a draw. */
const materials = new Map<string, MeshStandardMaterial>();
const woods = new Map<Material, MeshStandardMaterial>();

/** Loads the grown models once; planting before that plants nothing, which is all a test without files needs. */
export async function loadPlants(): Promise<void> {
  const base = `${import.meta.env.BASE_URL}assets/world/`;
  const [{ scene }, picture] = await Promise.all([new GLTFLoader().loadAsync(`${base}plants.glb`), new TextureLoader().loadAsync(`${base}leaves.webp`)]);
  picture.colorSpace = SRGBColorSpace;
  picture.anisotropy = 4;
  picture.flipY = false;
  leafPicture = picture;
  const parts = new Map<Species, ModelPart[]>();
  const boughs = new Map<Species, BufferGeometry>();
  for (const node of scene.children) {
    const [species, part] = node.name.split('_') as [Species, Part];
    const { geometry } = node as Mesh;
    if (part === 'wood' && !LOW.has(species)) boughs.set(species, markBoughs(geometry, ALL_TRUNK.has(species) ? 1 : BOUGHS));
    const thinned = (LOW.has(species) ? LOW_STEPS : STEPS).slice(1).map(({ leaves, spread, wood }) => (part === 'wood' ? firstShare(geometry, wood) : sparse(geometry, leaves, spread)));
    parts.set(species, [...(parts.get(species) ?? []), { shapes: [geometry, ...thinned], part }]);
  }
  for (const [species, list] of parts) models.set(species, { parts: list, boughs: boughs.get(species) });
}

/** The same shape drawn only as far as its first `share` of triangles (the tool puts the thickest limbs first). */
function firstShare(source: BufferGeometry, share: number): BufferGeometry {
  const out = source.clone();
  const index = source.getIndex()!;
  const count = Math.ceil((index.count * share) / 3) * 3;
  out.setIndex(new BufferAttribute(index.array.slice(0, count), 1));
  return out;
}

/** Marks the first `share` of the wood as boughs (attribute `bough`), and returns them as a shape of their own. */
function markBoughs(wood: BufferGeometry, share: number): BufferGeometry {
  const boughs = firstShare(wood, share);
  const marks = new Float32Array(wood.getAttribute('position').count);
  for (const corner of boughs.getIndex()!.array) marks[corner] = 1;
  wood.setAttribute('bough', new BufferAttribute(marks, 1));
  return boughs;
}

/** A crown of fewer cards, each grown about its middle to cover the same sky. Cards are four corners, in random order; tufts of grass are single blades and only lose some. */
function sparse(source: BufferGeometry, share: number, spread: number): BufferGeometry {
  if (source.getAttribute('position').count % 4) return firstShare(source, share);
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
  const defines = { KH_THROUGH: 1, KH_SWAY: (SWAY[species] ?? TREE_SWAY).toFixed(4), ...(BLADES.has(species) && { KH_BLADES: 1 }), ...(!LOW.has(species) && { KH_CROWN: 1 }) };
  const kind = JSON.stringify(defines);
  let material = materials.get(kind);
  if (material) return material;
  material = new MeshStandardMaterial({ map: leafPicture, alphaTest: 0.42, side: DoubleSide, roughness: 0.62, vertexColors: true });
  material.name = 'leaves';
  material.defines = { ...material.defines, ...defines };
  material.userData.thinsOut = !LOW.has(species); // the camera asks: a crown opens where it stands between the lens and the player
  material.onBeforeCompile = (shader) => {
    useSharedUniforms(shader);
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'uniform float uTime;\nvoid main() {')
      .replace('#include <begin_vertex>', `#include <begin_vertex>${LEAF_SWAY}`);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${LEAF_PARS}\nvoid main() {${CROWN_GAP}`)
      .replace('#include <map_fragment>', LEAF_ALPHA)
      .replace('#include <normal_fragment_begin>', LEAF_NORMAL)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${LEAF_LIGHT}`);
  };
  material.customProgramCacheKey = () => 'leaves';
  materials.set(kind, material);
  return material;
}

/** The wood of a tree: twigs and thin limbs thin out with the leaves, the trunk and the main boughs never. */
function crownWood(bark: MeshStandardMaterial): MeshStandardMaterial {
  let wood = woods.get(bark);
  if (wood) return wood;
  wood = bark.clone();
  wood.name = 'wood';
  wood.defines = { ...bark.defines, KH_CROWN: 1, KH_BOUGHS: 1 };
  wood.userData = { ...bark.userData, thinsOut: true };
  wood.onBeforeCompile = (shader, renderer) => {
    bark.onBeforeCompile(shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('void main() {', `${WOOD_PARS}\nvoid main() {${WOOD_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${LEAF_PARS}\nvoid main() {${CROWN_GAP}`);
  };
  wood.customProgramCacheKey = () => `${bark.customProgramCacheKey()}:crown`;
  woods.set(bark, wood);
  return wood;
}

/** Plants that belong together, by the key each is given. */
function grouped<K>(plants: readonly Plant[], key: (p: Plant) => K): Map<K, Plant[]> {
  const groups = new Map<K, Plant[]>();
  for (const p of plants) {
    const own = groups.get(key(p));
    if (own) own.push(p);
    else groups.set(key(p), [p]);
  }
  return groups;
}

/** Grown plants under one group. `patch` adapts the materials, for example to a thinner haze over far country. */
export function plantAll(plants: readonly Plant[], bark: Material, shadows: boolean, patch: (m: MeshStandardMaterial) => Material = (m) => m): Group {
  const group = new Group();
  group.name = 'world:plants';
  const known = plants.filter((p) => models.has(p.species));
  const wood = patch(bark as MeshStandardMaterial);
  const trees = known.filter((p) => !LOW.has(p.species));
  if (trees.length) group.add(standOf(trees, 'wood', patch(crownWood(bark as MeshStandardMaterial)), shadows));
  for (const [boughs, own] of grouped(trees, (p) => models.get(p.species)!.boughs!)) group.add(solidBoughs(boughs, bark, own));
  for (const [leaves, own] of grouped(trees, (p) => leafMaterial(p.species))) group.add(standOf(own, 'leaves', patch(leaves), shadows));
  const plots = grouped(known.filter((p) => LOW.has(p.species)), (p) => `${p.species}:${Math.floor(p.x / PLOT)}:${Math.floor(p.z / PLOT)}`);
  for (const own of plots.values()) group.add(lowPlot(own, wood, patch(leafMaterial(own[0].species)), shadows));
  return group;
}

/** What of the trees stops the lens and hides the player. Never drawn: it is there for the camera to read, once (player/lensGrid.ts). */
function solidBoughs(boughs: BufferGeometry, bark: Material, own: readonly Plant[]): InstancedMesh {
  const mesh = instances(boughs, bark, own, ORIGIN, 'wood', true);
  mesh.name = 'boughs';
  mesh.visible = false;
  return mesh;
}

/** The leaves, or the wood, of many trees. */
function standOf(trees: readonly Plant[], part: Part, material: Material, shadows: boolean): TreeStand {
  const standing = trees.flatMap((p) => models.get(p.species)!.parts.filter((m) => m.part === part).map(({ shapes }) => ({ shapes, matrix: placed(p), color: tintOf(p, part) })));
  const stand = new TreeStand(standing, STEPS.map((s) => s.from), material);
  stand.castShadow = stand.receiveShadow = shadows;
  return stand;
}

/** Low plants of one kind on one plot, drawn near by only. */
function lowPlot(own: readonly Plant[], wood: Material, leaves: Material, shadows: boolean): LOD {
  const lod = new LOD();
  lod.position.copy(own.reduce((sum, p) => sum.add(new Vector3(p.x, p.y ?? 0, p.z)), new Vector3()).divideScalar(own.length));
  LOW_STEPS.forEach(({ from }, step) => {
    const level = new Group();
    for (const { shapes, part } of models.get(own[0].species)!.parts) level.add(instances(shapes[step], part === 'wood' ? wood : leaves, own, lod.position, part, shadows));
    lod.addLevel(level, from, RELUCTANCE);
  });
  lod.addLevel(new Group(), LOW_REACH, RELUCTANCE);
  return lod;
}

/** One part of every plant in a plot. */
function instances(geometry: BufferGeometry, material: Material, own: readonly Plant[], centre: Vector3, part: Part, shadows: boolean): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, own.length);
  own.forEach((p, i) => {
    mesh.setMatrixAt(i, placed(p, centre));
    mesh.setColorAt(i, tintOf(p, part));
  });
  mesh.computeBoundingSphere();
  mesh.receiveShadow = shadows;
  return mesh;
}

/** Plants are turned, widened and tinted by the place they stand on, so crown, trunk and flowers agree at any distance. */
function chances(p: Plant): { turn: number; wide: number; pick: number; shade: number } {
  const rng = createRng(Math.floor(Math.abs(p.x * 131.7 + p.z * 71.3) * 10) + 1);
  const wide = range(rng, 0.9, 1.12);
  return { wide, turn: p.turn ?? rng() * Math.PI * 2, pick: rng(), shade: range(rng, 0.9, 1.1) };
}

function placed(p: Plant, centre = ORIGIN): Matrix4 {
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
