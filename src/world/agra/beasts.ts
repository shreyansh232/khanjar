// The city's animals: pack camels, elephants, humped cattle and horses. One small file of models, drawn as instances cut
// into plots so a far market costs nothing, and kept alive in the vertex shader: they breathe, nod and flick their tails.
import {
  CanvasTexture, ClampToEdgeWrapping, Color, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SRGBColorSpace, Vector3, type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useSharedUniforms } from '../../render/shaderGlobals';
import { createRng, range } from '../rand';
import { within } from './fading';
import { InSteps } from './inSteps';

export type Beast = 'camel' | 'elephant' | 'zebu' | 'horse';
export interface BeastSpec {
  readonly kind: Beast;
  readonly x: number;
  readonly z: number;
  /** Heading: 0 looks along +Z. */
  readonly yaw: number;
}

/** Half length and half width of the body on the ground, metres. */
export const BEAST_SIZE: Record<Beast, readonly [number, number]> = { camel: [1.25, 0.42], elephant: [1.75, 0.75], zebu: [1.1, 0.36], horse: [1, 0.32] };
/** Where the neck begins (m ahead of the middle), how far the head travels, and where the tail begins behind. */
const LIFE: Record<Beast, { neck: number; nod: number; tail: number }> = {
  camel: { neck: 0.55, nod: 0.07, tail: 1.2 }, elephant: { neck: 0.95, nod: 0.09, tail: 1.45 },
  zebu: { neck: 0.75, nod: 0.09, tail: 1.05 }, horse: { neck: 0.45, nod: 0.08, tail: 0.85 },
};
const COATS: Record<Beast, readonly string[]> = {
  camel: ['#ffffff', '#e6d3bd', '#cdb8a0'], elephant: ['#ffffff', '#e2dcd6'],
  zebu: ['#ffffff', '#e8dccb', '#c39a72', '#b9b4ae', '#6e5a4a'], horse: ['#7a4a2c', '#a87f56', '#5a3a28', '#c9beb0'],
};
/** Saddle cloths, madder and indigo, under a printed border. */
const CLOTHS = ['#a03a2c', '#3d4680', '#b27a2e', '#7a2842', '#3f6a50'];
/** Beasts farther off than this (m, from the middle of their plot) are not drawn. */
const RANGE = 170;
const PLOT = 48;

export async function herd(specs: readonly BeastSpec[]): Promise<Object3D> {
  const { scene } = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/world/beasts.glb`);
  scene.updateMatrixWorld(true);
  const parts: Mesh[] = [];
  scene.traverse((o) => { if (o instanceof Mesh) parts.push(o); });
  const plots = parts.flatMap((part) => {
    const kind = part.name.split('_')[0] as Beast;
    const material = alive(part.material as MeshStandardMaterial, kind);
    if (part.name.endsWith('_cloth')) material.map = clothPattern();
    part.geometry.applyMatrix4(part.matrixWorld);
    return byPlot(specs.filter((s) => s.kind === kind)).map((own) => within(RANGE, instances(part, material, own)));
  });
  return new InSteps(plots, 'world:beasts');
}

/** A saddle cloth's print: a wide border with a running line, and a scatter of flowers. */
function clothPattern(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable for saddle cloths');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, size, size);
  for (const [inset, width, tone] of [[7, 14, '#e9c877'], [24, 4, '#3a2c28'], [34, 5, '#f3e6c4']] as const) {
    g.strokeStyle = tone;
    g.lineWidth = width;
    g.strokeRect(inset, -size, size - inset * 2, size * 2 - inset);
  }
  g.fillStyle = '#f0d9a0';
  for (let y = 24; y < size - 50; y += 32) for (let x = 60; x < size - 50; x += 30) {
    for (let p = 0; p < 5; p++) g.fillRect(x + ((y / 32) % 2) * 15 + Math.cos(p * 1.257) * 5 - 1.5, y + Math.sin(p * 1.257) * 5 - 1.5, 3.4, 3.4);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  return texture;
}

function byPlot(specs: readonly BeastSpec[]): BeastSpec[][] {
  const plots = new Map<string, BeastSpec[]>();
  for (const s of specs) {
    const key = `${Math.floor(s.x / PLOT)},${Math.floor(s.z / PLOT)}`;
    plots.set(key, [...(plots.get(key) ?? []), s]);
  }
  return [...plots.values()];
}

function instances(part: Mesh, material: MeshStandardMaterial, own: readonly BeastSpec[]): InstancedMesh {
  const mesh = new InstancedMesh(part.geometry, material, own.length);
  own.forEach((s, i) => {
    const rng = createRng(Math.abs(Math.round(s.x * 31 + s.z * 17)));
    const size = range(rng, 0.92, 1.06);
    mesh.setMatrixAt(i, new Matrix4().compose(new Vector3(s.x, 0, s.z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), s.yaw), new Vector3(size, size, size)));
    const coats = part.name.endsWith('_cloth') ? CLOTHS : COATS[s.kind];
    mesh.setColorAt(i, part.name.endsWith('_horn') ? new Color(1, 1, 1) : new Color(coats[Math.floor(rng() * coats.length)]));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** The model's material with slow movement bent into it, each animal in its own time. */
function alive(base: MeshStandardMaterial, kind: Beast): MeshStandardMaterial {
  const material = base.clone();
  const { neck, nod, tail } = LIFE[kind];
  const life = { value: new Vector3(neck, nod, tail) }; // not numbers in the text: one program moves every kind
  material.onBeforeCompile = (shader) => {
    useSharedUniforms(shader);
    shader.uniforms.uLife = life;
    shader.vertexShader = `uniform float uTime;\nuniform vec3 uLife;\n${shader.vertexShader}`.replace('#include <begin_vertex>', /* glsl */`
      #include <begin_vertex>
      float phase = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3;
      float head = max(0.0, position.z - uLife.x);
      float rump = max(0.0, - position.z - uLife.z);
      float graze = sin(uTime * 0.31 + phase) * 0.6 + sin(uTime * 0.83 + phase * 2.0) * 0.4;
      transformed.y += graze * head * uLife.y;
      transformed.x += sin(uTime * 0.23 + phase * 1.3) * head * head * uLife.y * 1.6;
      transformed.x += sin(uTime * 2.3 + phase) * smoothstep(0.2, 1.0, sin(uTime * 0.4 + phase)) * rump * 0.45;
      transformed.x *= 1.0 + 0.012 * sin(uTime * 1.4 + phase) * step(0.6, position.y);`);
  };
  material.customProgramCacheKey = () => 'beast';
  return material;
}
