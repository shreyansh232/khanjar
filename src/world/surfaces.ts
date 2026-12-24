// Photographed surfaces and how each is laid: which texture, how big it is in the world, what shows through where
// it is worn, and how the weather treats it. The shader is in render/shaders/surface.ts.
import {
  Color, DataTexture, FrontSide, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, RGBAFormat,
  SRGBColorSpace, TextureLoader, Vector3, type Side, type Texture,
} from 'three';
import { SURFACE_COLOR, SURFACE_NORMAL, SURFACE_PARS, SURFACE_ROUGHNESS } from '../render/shaders/surface';
import { useSharedUniforms } from '../render/shaderGlobals';
import { createRng } from './rand';

/** Average linear colour of each texture, measured when it was packed; tints are relative to it. */
const MEAN = {
  ashlar: [0.6744, 0.5173, 0.3166],
  rubble: [0.5694, 0.4489, 0.3038],
  slabs: [0.5162, 0.3813, 0.2855],
  limewash: [0.583, 0.529, 0.4278],
  brick: [0.6275, 0.364, 0.24],
  earth: [0.6405, 0.3578, 0.1758],
  gravel: [0.2675, 0.167, 0.0801],
  planks: [0.5154, 0.4057, 0.2933],
  timber: [0.5118, 0.1711, 0.0458],
  weave: [0.3979, 0.5696, 0.8563],
  sacking: [0.5552, 0.3935, 0.2113],
  iron: [0.8261, 0.575, 0.2703],
  thatch: [0.3759, 0.3402, 0.2906],
  turf: [0.4689, 0.3463, 0.1555],
  bark: [0.2789, 0.2292, 0.1399],
  tiles: [0.7964, 0.3992, 0.17],
  leather: [0.4488, 0.147, 0.0294],
  marble: [0.7726, 0.7824, 0.8716],
} as const satisfies Record<string, readonly [number, number, number]>;

export type TextureName = keyof typeof MEAN;

export interface Surface {
  texture: TextureName;
  /** Real-world size of one repeat, metres. */
  tile: number;
  /** Brightness of the finished colour beside the piece's tint. */
  level?: number;
  /** How much of the tint's own saturation, and of the texture's own colour, to keep: 0..1. */
  tint?: number;
  hue?: number;
  /** Broad light-and-dark variation, 0..1. */
  macro?: number;
  /** Dirt, streaks and algae out of doors, 0..1; and dust on what faces up. */
  weather?: number;
  dust?: number;
  bump?: number;
  /** Roughness = texture x scale + base. */
  rough?: readonly [scale: number, base: number];
  metalness?: number;
  side?: Side;
  /** Laid in slabs of this size (m). */
  slabs?: readonly [number, number];
  /** What shows through where the surface has worn away; `from` is how bad it must get (0..1), higher is rarer. */
  patch?: { texture: TextureName; tile: number; from: number; tint: string; own: number };
}

const BASE = `${import.meta.env.BASE_URL}assets/world/`;
const loader = new TextureLoader();
const loaded = new Map<string, Promise<Texture>>();

function load(file: string, srgb: boolean): Promise<Texture> {
  let texture = loaded.get(file);
  if (!texture) {
    texture = loader.loadAsync(`${BASE}${file}.webp`).then((t) => {
      t.wrapS = t.wrapT = RepeatWrapping;
      t.anisotropy = 4;
      if (srgb) t.colorSpace = SRGBColorSpace;
      return t;
    });
    loaded.set(file, texture);
  }
  return texture;
}

export async function surfaceMaterial(name: string, s: Surface): Promise<MeshStandardMaterial> {
  const patch = s.patch ?? { texture: s.texture, tile: s.tile, from: 1, tint: '#ffffff', own: 0 };
  const [color, detail, patchColor, patchDetail] = await Promise.all([
    load(`${s.texture}_c`, true), load(`${s.texture}_n`, false), load(`${patch.texture}_c`, true), load(`${patch.texture}_n`, false),
  ]);
  // Clones share the image but carry their own scale.
  const map = color.clone();
  map.repeat.setScalar(1 / s.tile);
  const material = new MeshStandardMaterial({
    map, normalMap: detail, vertexColors: true, metalness: s.metalness ?? 0, side: s.side ?? FrontSide,
  });
  material.name = name;
  const uniforms = {
    uNoise: { value: noiseTexture() },
    uPatchMap: { value: patchColor },
    uPatchDetail: { value: patchDetail },
    uMean: { value: new Vector3(...MEAN[s.texture]) },
    uPatchMean: { value: new Vector3(...MEAN[patch.texture]) },
    uPatchTint: { value: new Color(patch.tint) },
  };
  const defines = surfaceDefines(s, patch);
  material.defines = { ...material.defines, ...defines };
  material.onBeforeCompile = (shader) => {
    useSharedUniforms(shader);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${SURFACE_PARS}\nvoid main() {`)
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', SURFACE_COLOR)
      .replace('#include <roughnessmap_fragment>', SURFACE_ROUGHNESS)
      .replace('#include <normal_fragment_maps>', SURFACE_NORMAL);
  };
  material.customProgramCacheKey = () => 'surface';
  return material;
}

function surfaceDefines(s: Surface, patch: NonNullable<Surface['patch']>): Record<string, string> {
  const n = (v: number): string => v.toFixed(4);
  const [scale, base] = s.rough ?? [1, 0];
  const defines: Record<string, string> = {
    KH_LEVEL: n(s.level ?? 1), KH_TINT: n(s.tint ?? 0.85), KH_HUE: n(s.hue ?? 0.6), KH_MACRO: n(s.macro ?? 0.6),
    KH_WEATHER: n(s.weather ?? 0), KH_DUST: n(s.dust ?? 1), KH_BUMP: n(s.bump ?? 1), KH_ROUGH_SCALE: n(scale), KH_ROUGH_BASE: n(base),
  };
  if (s.slabs) Object.assign(defines, { KH_SLABS: `vec2( ${n(s.slabs[0])}, ${n(s.slabs[1])} )`, KH_TILE: n(s.tile) });
  if (s.patch) Object.assign(defines, { KH_PATCH: n(patch.from), KH_PATCH_SCALE: n(s.tile / patch.tile), KH_PATCH_OWN: n(patch.own) });
  return defines;
}

let noise: DataTexture | undefined;

/** Four channels of smooth, repeating noise, 256 cells of it rounded off by interpolation. */
export function noiseTexture(): DataTexture {
  if (noise) return noise;
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let c = 0; c < 4; c++) {
    const field = smoothNoise(size, c + 1);
    for (let i = 0; i < field.length; i++) data[i * 4 + c] = Math.round(field[i] * 255);
  }
  noise = new DataTexture(data, size, size, RGBAFormat);
  noise.wrapS = noise.wrapT = RepeatWrapping;
  noise.magFilter = LinearFilter;
  noise.minFilter = LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  return noise;
}

/** Layered value noise that repeats every `size` samples, stretched to fill 0..1. */
function smoothNoise(size: number, seed: number): Float32Array {
  const random = createRng(seed * 7919);
  const out = new Float32Array(size * size);
  for (let cells = 8, weight = 1; cells <= 128; cells *= 2, weight *= 0.55) {
    const lattice = Float32Array.from({ length: cells * cells }, random);
    const at = (x: number, y: number): number => lattice[(x % cells) + (y % cells) * cells];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const [u, v] = [(x / size) * cells, (y / size) * cells];
        const [i, j] = [Math.floor(u), Math.floor(v)];
        const [a, b] = [ease(u - i), ease(v - j)];
        out[x + y * size] += weight * (
          (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
        );
      }
    }
  }
  let [low, high] = [Infinity, -Infinity];
  for (const v of out) {
    low = Math.min(low, v);
    high = Math.max(high, v);
  }
  return out.map((v) => (v - low) / (high - low));
}

function ease(t: number): number {
  return t * t * (3 - 2 * t);
}
