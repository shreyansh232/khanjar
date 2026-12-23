// Trees of the Doab: broad neem and mango, date palms on the banks, dark cypress in the gardens. A crown is a cloud of
// leaf cards round a few boughs, its shading bent outward so it reads as one soft mass. Thousands of leaves, one draw
// call per species: every tree is an instance.
import {
  Color, DoubleSide, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry, type Material,
} from 'three';
import { createRng, range } from '../rand';
import { leafTexture, models, petalTexture } from './plantModels';

export type Species = 'neem' | 'pipal' | 'palm' | 'cypress' | 'rose' | 'marigold' | 'wheat' | 'mustard';
export interface TreeSpec {
  readonly species: Species;
  readonly x: number;
  readonly z: number;
  /** Height, metres. */
  readonly h: number;
  /** Ground under the trunk. */
  readonly y?: number;
}

const UP = new Vector3(0, 1, 0);
const TONES: Record<Species, readonly string[]> = {
  neem: ['#7d8a4c', '#8b9656', '#6f7d45'], pipal: ['#7c8f4a', '#8c9a50'], palm: ['#8a9355', '#98985a'], cypress: ['#4f5f3a', '#586842'],
  rose: ['#6f7d45', '#7d8a4c'], marigold: ['#7f8f48', '#8b9656'], wheat: ['#8fa653', '#9bb05c', '#86994c'], mustard: ['#8a9c4c', '#95a653'],
};
/** Colours of the flowers on those that bloom. */
const BLOOMS: Partial<Record<Species, readonly string[]>> = {
  rose: ['#c23a35', '#d98a94', '#e9ddcf', '#a62c48'], marigold: ['#e8932a', '#e6b52f', '#d96d1f'], mustard: ['#f0cf3a', '#e6c22e', '#f4d95a'],
};

function leafMaterials(patch: (m: MeshStandardMaterial) => Material): { leaf: Material; petal: Material } {
  const leaf = new MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.35, side: DoubleSide, roughness: 0.8, vertexColors: true });
  leaf.name = 'leaves';
  const petal = new MeshStandardMaterial({ map: petalTexture(), alphaTest: 0.4, side: DoubleSide, roughness: 0.7, vertexColors: true });
  petal.name = 'petals';
  return { leaf: patch(leaf), petal: patch(petal) };
}

/** Side of the squares of ground whose plants are drawn, or left out, together. */
const PLOT = 64;

/** Plants of one kind standing near one another. */
function byPlot(specs: readonly TreeSpec[]): TreeSpec[][] {
  const plots = new Map<string, TreeSpec[]>();
  for (const s of specs) {
    const key = `${s.species}:${Math.floor(s.x / PLOT)}:${Math.floor(s.z / PLOT)}`;
    const plot = plots.get(key);
    if (plot) plot.push(s);
    else plots.set(key, [s]);
  }
  return [...plots.values()];
}

/** Grown trees as instances. `patch` adapts the materials (thinner haze for the far bank). */
export function plantTrees(
  specs: readonly TreeSpec[], barkSurface: Material, shadows: boolean, patch: (m: MeshStandardMaterial) => Material = (m) => m,
): Group {
  const group = new Group();
  group.name = 'world:trees';
  const { leaf, petal } = leafMaterials(patch);
  const bark = patch(barkSurface as MeshStandardMaterial);
  const grown = models();
  for (const own of byPlot(specs)) {
    const { species } = own[0];
    const { leaves, wood, blooms } = grown[species];
    const parts: [BufferGeometry, Material, readonly string[]][] = [[leaves, leaf, TONES[species]], [wood, bark, ['#9a8069', '#86705c', '#a68d74']]];
    if (blooms) parts.push([blooms, petal, BLOOMS[species]!]);
    for (const [geometry, material, tones] of parts) {
      const mesh = instances(geometry, material, own, tones);
      mesh.castShadow = mesh.receiveShadow = shadows;
      group.add(mesh);
    }
  }
  return group;
}

/** One part of every tree of a kind. The same seed each time, so crown, trunk and flowers turn together. */
function instances(geometry: BufferGeometry, material: Material, own: readonly TreeSpec[], tones: readonly string[]): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, own.length);
  const rng = createRng(own.length * 7 + own[0].species.length);
  own.forEach((s, i) => {
    const girth = s.h * range(rng, 0.88, 1.15);
    mesh.setMatrixAt(i, new Matrix4().compose(
      new Vector3(s.x, s.y ?? 0, s.z), new Quaternion().setFromAxisAngle(UP, rng() * Math.PI * 2), new Vector3(girth, s.h, girth),
    ));
    mesh.setColorAt(i, new Color(tones[i % tones.length]).multiplyScalar(range(rng, 0.88, 1.12)));
  });
  mesh.computeBoundingSphere();
  return mesh;
}
