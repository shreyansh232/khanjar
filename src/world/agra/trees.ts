// Trees of the Doab: broad neem and mango, date palms on the banks, dark cypress in the gardens. A crown is a cloud of
// leaf cards round a few boughs, its shading bent outward so it reads as one soft mass. Thousands of leaves, one draw
// call per species: every tree is an instance.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4,
  MeshStandardMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng, range, type Rng } from '../rand';

export type Species = 'neem' | 'pipal' | 'palm' | 'cypress';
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
};

/** A spray of small leaves on a clear ground. */
function leafTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable for leaves');
  const rng = createRng(77);
  for (let i = 0; i < 120; i++) {
    const r = Math.sqrt(rng()) * size * 0.44;
    const a = rng() * Math.PI * 2;
    const light = Math.round(range(rng, 130, 255));
    g.fillStyle = `rgb(${light},${light},${Math.round(light * 0.86)})`;
    g.beginPath();
    g.ellipse(size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r, range(rng, 4, 8), range(rng, 2, 3.4), rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** One leaf card at `at`, facing any way, lit as if it lay on the surface of the crown round `heart`. */
function card(at: Vector3, heart: Vector3, size: number, rng: Rng): BufferGeometry {
  const plane = new PlaneGeometry(size, size);
  const turn = new Quaternion().setFromUnitVectors(UP, new Vector3(range(rng, -1, 1), range(rng, -1, 1), range(rng, -1, 1)).normalize());
  plane.applyQuaternion(turn).translate(at.x, at.y, at.z);
  const normal = plane.getAttribute('normal');
  const position = plane.getAttribute('position');
  const colour = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const out = new Vector3().fromBufferAttribute(position, i).sub(heart).normalize();
    normal.setXYZ(i, out.x, out.y * 0.8 + 0.35, out.z);
    // Leaves low and deep in the crown sit in its own shade.
    colour.fill(0.5 + 0.5 * Math.max(0, Math.min(1, out.y * 0.6 + 0.6)), i * 3, i * 3 + 3);
  }
  plane.setAttribute('color', new BufferAttribute(colour, 3));
  return plane;
}

function branch(from: Vector3, to: Vector3, r0: number, r1: number): BufferGeometry {
  const axis = to.clone().sub(from);
  const g = new CylinderGeometry(r1, r0, axis.length(), 6, 1, true).translate(0, axis.length() / 2, 0);
  return g.applyQuaternion(new Quaternion().setFromUnitVectors(UP, axis.clone().normalize())).translate(from.x, from.y, from.z);
}

interface Model {
  leaves: BufferGeometry;
  wood: BufferGeometry;
}

/** Crown models are 1 m high in total; instances scale them. */
function broadTree(rng: Rng, spread: number, trunk: number): Model {
  const wood = [branch(new Vector3(), new Vector3(0.02, trunk, 0), 0.034, 0.024)];
  const leaves: BufferGeometry[] = [];
  const fork = new Vector3(0.02, trunk, 0);
  const boughs = 7;
  for (let b = 0; b < boughs; b++) {
    const a = (b / boughs) * Math.PI * 2 + range(rng, -0.3, 0.3);
    const reach = b === 0 ? 0.05 : spread * range(rng, 0.5, 0.8);
    const heart = new Vector3(Math.cos(a) * reach, range(rng, 0.56, 0.74) + (b === 0 ? 0.1 : 0), Math.sin(a) * reach);
    wood.push(branch(fork, heart, 0.018, 0.006));
    const r = range(rng, 0.15, 0.2);
    for (let i = 0; i < 36; i++) {
      const dir = new Vector3(range(rng, -1, 1), range(rng, -0.8, 1), range(rng, -1, 1)).normalize();
      leaves.push(card(heart.clone().addScaledVector(dir, r * range(rng, 0.55, 1)), heart.clone().setY(heart.y - 0.06), range(rng, 0.15, 0.22), rng));
    }
  }
  return { leaves: mergeGeometries(leaves)!, wood: mergeGeometries(wood)! };
}

function palmTree(rng: Rng): Model {
  const top = new Vector3(0.05, 0.84, 0);
  const wood = [branch(new Vector3(), new Vector3(0.03, 0.45, 0), 0.022, 0.017), branch(new Vector3(0.03, 0.45, 0), top, 0.017, 0.016)];
  const leaves: BufferGeometry[] = [];
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4;
    const lift = 1 - i / 14;
    for (let s = 0; s < 5; s++) {
      const t = (s + 0.7) / 5;
      const at = new Vector3(Math.cos(a) * t * 0.24, lift * t * 0.14 - t * t * 0.12, Math.sin(a) * t * 0.24).add(top);
      const strip = card(at, top.clone().setY(top.y - 0.1), 0.075, rng);
      leaves.push(strip);
    }
  }
  return { leaves: mergeGeometries(leaves)!, wood: mergeGeometries(wood)! };
}

function cypressTree(rng: Rng): Model {
  const leaves: BufferGeometry[] = [];
  for (let i = 0; i < 120; i++) {
    const y = range(rng, 0.08, 0.98);
    const r = 0.09 * Math.sin(Math.min(1, (1.02 - y) * 1.5) * Math.PI * 0.5) * range(rng, 0.7, 1);
    const a = rng() * Math.PI * 2;
    leaves.push(card(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), new Vector3(0, y - 0.05, 0), 0.07, rng));
  }
  return { leaves: mergeGeometries(leaves)!, wood: branch(new Vector3(), new Vector3(0, 0.2, 0), 0.02, 0.018) };
}

function models(): Record<Species, Model> {
  return {
    neem: broadTree(createRng(11), 0.36, 0.34), pipal: broadTree(createRng(23), 0.52, 0.26), palm: palmTree(createRng(31)), cypress: cypressTree(createRng(47)),
  };
}

function materials(patch: (m: MeshStandardMaterial) => Material): { leaf: Material; bark: Material } {
  const leaf = new MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.35, side: DoubleSide, roughness: 0.8, vertexColors: true });
  leaf.name = 'leaves';
  return { leaf: patch(leaf), bark: patch(new MeshStandardMaterial({ color: '#7c6350', roughness: 1 })) };
}

/** Grown trees as instances. `patch` adapts the materials (thinner haze for the far bank). */
export function plantTrees(specs: readonly TreeSpec[], shadows: boolean, patch: (m: MeshStandardMaterial) => Material = (m) => m): Group {
  const group = new Group();
  group.name = 'world:trees';
  const { leaf, bark } = materials(patch);
  const grown = models();
  for (const species of Object.keys(grown) as Species[]) {
    const own = specs.filter((s) => s.species === species);
    if (own.length === 0) continue;
    for (const [geometry, material, isLeaf] of [[grown[species].leaves, leaf, true], [grown[species].wood, bark, false]] as const) {
      const mesh = new InstancedMesh(geometry, material, own.length);
      const rng = createRng(own.length * 7 + species.length);
      own.forEach((s, i) => {
        const girth = s.h * range(rng, 0.88, 1.15);
        mesh.setMatrixAt(i, new Matrix4().compose(
          new Vector3(s.x, s.y ?? 0, s.z), new Quaternion().setFromAxisAngle(UP, rng() * Math.PI * 2), new Vector3(girth, s.h, girth),
        ));
        const tone = isLeaf ? new Color(TONES[species][i % TONES[species].length]).multiplyScalar(range(rng, 0.85, 1.15)) : new Color(1, 1, 1);
        mesh.setColorAt(i, tone);
      });
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }
  return group;
}
