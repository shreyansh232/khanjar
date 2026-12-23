// The Yamuna in December: slow, grey-green, silty at the edge. A lit surface like everything else (so it follows the
// scene's sun, sky and haze) whose ripples are two drifting copies of one drawn wave texture.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, type IUniform,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useSharedUniforms } from '../../render/shaderGlobals';
import { inland, WATER_LEVEL } from './river';
import type { Rect } from './types';

const SIZE = 256;
const X = [-620, -178, 5] as const;
const Z = [-240, 320, 7] as const;
const DEEP = [0.2, 0.25, 0.2] as const;
const SILT = [0.46, 0.4, 0.28] as const;

/** Tileable ripples: sums of waves that fit the tile a whole number of times, stored as a normal map. */
function rippleTexture(): CanvasTexture {
  const waves = [[3, 1, 0.9], [2, -4, 0.7], [5, 3, 0.5], [-6, 5, 0.4], [9, 2, 0.28], [4, -10, 0.25], [13, 7, 0.16], [-11, 14, 0.12]] as const;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable for the river');
  const image = g.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let [dx, dy] = [0, 0];
      waves.forEach(([kx, ky, a], i) => {
        const slope = a * Math.cos(((kx * x + ky * y) / SIZE) * Math.PI * 2 + i * 1.9);
        const k = Math.hypot(kx, ky);
        dx += (slope * kx) / k;
        dy += (slope * ky) / k;
      });
      image.data.set([127.5 + dx * 34, 127.5 + dy * 34, 240, 255], (y * SIZE + x) * 4);
    }
  }
  g.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function riverMaterial(time: IUniform<number>): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    normalMap: rippleTexture(), roughness: 0.16, metalness: 0, vertexColors: true, transparent: true, envMapIntensity: 1.15,
  });
  material.onBeforeCompile = (shader) => {
    useSharedUniforms(shader);
    shader.uniforms.uRiverTime = time;
    shader.fragmentShader = `uniform float uRiverTime;\n${shader.fragmentShader}`.replace(
      '#include <normal_fragment_maps>',
      `vec2 flow = vec2(0.012, 0.045) * uRiverTime;
       vec3 r1 = texture2D(normalMap, vNormalMapUv * 0.16 + flow * 0.6).xyz * 2.0 - 1.0;
       vec3 r2 = texture2D(normalMap, vNormalMapUv.yx * 0.055 - flow.yx * 0.25).xyz * 2.0 - 1.0;
       float calm = 1.0 / (1.0 + length(vViewPosition) * 0.02);
       vec2 tilt = (r1.xy * 0.5 + r2.xy * 0.7) * mix(0.07, 0.24, calm);
       normal = normalize((viewMatrix * vec4(tilt.x, 1.0, tilt.y, 0.0)).xyz);`,
    );
  };
  material.customProgramCacheKey = () => 'river';
  return material;
}

/** The water surface, trimmed to a little under both banks; clearer and browner where it is shallow. */
function riverGeometry(): BufferGeometry {
  const [cols, rows] = [X, Z].map(([from, to, step]) => Math.round((to - from) / step) + 1);
  const position = new Float32Array(cols * rows * 3);
  const colour = new Float32Array(cols * rows * 4);
  const uv = new Float32Array(cols * rows * 2);
  const depth = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const [x, z, k] = [X[0] + i * X[2], Z[0] + j * Z[2], j * cols + i];
      const d = (depth[k] = -inland(x, z));
      const t = Math.min(1, Math.max(0, d / 16));
      position.set([x, WATER_LEVEL, z], k * 3);
      colour.set([...DEEP.map((c, c0) => SILT[c0] + (c - SILT[c0]) * t), 0.62 + 0.36 * Math.min(1, Math.max(0, d / 5))], k * 4);
      uv.set([x, z], k * 2);
    }
  }
  const index: number[] = [];
  for (let j = 0; j + 1 < rows; j++) {
    for (let i = 0; i + 1 < cols; i++) {
      const a = j * cols + i;
      const b = a + cols;
      if (Math.max(depth[a], depth[a + 1], depth[b], depth[b + 1]) < 0) continue;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(position.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute('color', new BufferAttribute(colour, 4));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** Garden pools and channels: the same water, dark over stone, hardly moving. */
function poolGeometry(pools: readonly { rect: Rect; y: number }[]): BufferGeometry | null {
  const quads = pools.map(({ rect: [x0, z0, x1, z1], y }) => {
    const quad = new PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const position = quad.getAttribute('position');
    const uv = quad.getAttribute('uv');
    for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) * 3, position.getZ(i) * 3);
    quad.setAttribute('color', new BufferAttribute(new Float32Array(position.count * 4).map((_, i) => [0.1, 0.15, 0.13, 0.94][i % 4]), 4));
    return quad;
  });
  return quads.length ? mergeGeometries(quads) : null;
}

/** The river and every pool in the city. */
export function waterMeshes(pools: readonly { rect: Rect; y: number }[]): Mesh[] {
  const time: IUniform<number> = { value: 0 };
  const material = riverMaterial(time);
  const still = poolGeometry(pools);
  return [waterMesh('river', riverGeometry(), material, time), ...(still ? [waterMesh('pools', still, material, time)] : [])];
}

function waterMesh(name: string, geometry: BufferGeometry, material: MeshStandardMaterial, time: IUniform<number>): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.name = `world:${name}`;
  mesh.receiveShadow = true;
  // The river needs no place in the game loop: it asks the clock whenever it is about to be drawn.
  mesh.onBeforeRender = () => { time.value = performance.now() / 1000; };
  return mesh;
}
