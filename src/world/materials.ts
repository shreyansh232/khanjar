// Every material in the bazaar. PBR sets come from Poly Haven (see
// public/assets/world/ATTRIBUTION.md); the rest are flat-coloured and tinted per piece
// via vertex colours, so one material serves many objects (one draw call each).
import {
  Color, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader,
  type Material, type Texture,
} from 'three';
import { useSharedUniforms } from '../render/shaderGlobals';
import { carpetTexture, dustTexture, jaliTexture } from './canvasTextures';

export type MaterialKey =
  | 'sandstone' | 'plaster' | 'brick' | 'paving' | 'dirt' | 'wood'
  | 'dark' | 'interior' | 'cloth' | 'plain' | 'brass' | 'glow' | 'jali' | 'carpet' | 'dust' | 'marble' | 'foliage';

/** Pieces that should not cast shadows (flat decals, light sources). */
export const NO_SHADOW: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['dust', 'glow']);

interface PbrSpec {
  file: string;
  /** Real-world size of one texture tile, metres. */
  tile: number;
  /** Use only the texture's brightness, so vertex colour sets the hue. */
  lumaGain?: number;
  /** Strength of large-scale brightness variation that hides tiling. */
  macro: number;
  /** 1 keeps the texture's own contrast; lower values pull it toward a flat 0.75 (use with lumaGain). */
  contrast?: number;
}

const PBR: Record<'sandstone' | 'plaster' | 'brick' | 'paving' | 'dirt' | 'wood', PbrSpec> = {
  sandstone: { file: 'red_sandstone_wall', tile: 2, lumaGain: 2.6, macro: 0.5 },
  plaster: { file: 'white_plaster_rough_02', tile: 2.5, lumaGain: 3.6, macro: 0.3, contrast: 0.45 },
  brick: { file: 'red_brick_plaster_patch_02', tile: 1.5, macro: 0.4 },
  paving: { file: 'red_sandstone_pavement', tile: 2.15, lumaGain: 2.8, macro: 0.7 },
  dirt: { file: 'dry_ground_01', tile: 5, lumaGain: 3.2, macro: 0.8, contrast: 0.6 },
  wood: { file: 'weathered_brown_planks', tile: 1.8, macro: 0.3 },
};

const BASE = `${import.meta.env.BASE_URL}assets/world/`;

export async function createMaterials(): Promise<Record<MaterialKey, Material>> {
  const entries = await Promise.all(
    Object.entries(PBR).map(async ([key, spec]) => [key, await pbrMaterial(spec)] as const),
  );
  const pbr = Object.fromEntries(entries) as Record<keyof typeof PBR, MeshStandardMaterial>;
  return {
    ...pbr,
    dark: new MeshStandardMaterial({ color: 0x140d0a, roughness: 1, vertexColors: true }),
    interior: new MeshStandardMaterial({
      color: 0x2a1a12, emissive: 0x1c0c04, roughness: 1, vertexColors: true,
    }),
    cloth: new MeshStandardMaterial({ roughness: 0.85, side: DoubleSide, vertexColors: true }),
    plain: new MeshStandardMaterial({ roughness: 0.85, vertexColors: true }),
    brass: new MeshStandardMaterial({ color: 0xc89a48, metalness: 0.85, roughness: 0.35, vertexColors: true }),
    glow: new MeshBasicMaterial({ color: new Color(1.0, 0.5, 0.16), vertexColors: true }),
    jali: new MeshStandardMaterial({
      map: repeat(jaliTexture(), 1), alphaTest: 0.5, side: DoubleSide, roughness: 0.9, vertexColors: true,
    }),
    carpet: new MeshStandardMaterial({ map: carpetTexture(), roughness: 1, side: DoubleSide, vertexColors: true }),
    dust: new MeshBasicMaterial({
      map: dustTexture(), color: 0xc7a47a, transparent: true, depthWrite: false, opacity: 0.55,
      polygonOffset: true, polygonOffsetFactor: -2, vertexColors: true,
    }),
    marble: new MeshStandardMaterial({ color: 0xf1eadc, roughness: 0.3, vertexColors: true }),
    foliage: new MeshStandardMaterial({ roughness: 0.95, flatShading: true, vertexColors: true }),
  };
}

async function pbrMaterial(spec: PbrSpec): Promise<MeshStandardMaterial> {
  const loader = new TextureLoader();
  const [map, normalMap, arm] = await Promise.all(
    ['diff', 'nor_gl', 'arm'].map((kind) => loader.loadAsync(`${BASE}${spec.file}_${kind}_1k.jpg`)),
  );
  map.colorSpace = SRGBColorSpace;
  for (const tex of [map, normalMap, arm]) repeat(tex, 1 / spec.tile);
  const material = new MeshStandardMaterial({
    map, normalMap, roughnessMap: arm, aoMap: arm, aoMapIntensity: 0.8, vertexColors: true,
  });
  addTextureDetail(material, spec);
  return material;
}

function repeat(tex: Texture, scale: number): Texture {
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(scale, scale);
  tex.anisotropy = 8;
  return tex;
}

/** Shader tweak: optional greyscale-and-tint, plus low-frequency variation against visible tiling. */
function addTextureDetail(material: MeshStandardMaterial, spec: PbrSpec): void {
  const luma = spec.lumaGain
    ? `texel.rgb = vec3(dot(texel.rgb, vec3(0.2126, 0.7152, 0.0722))) * ${spec.lumaGain.toFixed(2)};`
    : '';
  const contrast = (spec.contrast ?? 1).toFixed(2);
  const chunk = `
#ifdef USE_MAP
  vec4 texel = texture2D(map, vMapUv);
  ${luma}
  texel.rgb = mix(vec3(0.75), texel.rgb, ${contrast});
  float macroTone = dot(texture2D(map, vMapUv * 0.071 + 0.37).rgb, vec3(0.333))
    * dot(texture2D(map, vMapUv * 0.023 + 0.11).rgb, vec3(0.333));
  texel.rgb *= mix(1.0, 0.55 + macroTone * 6.0, ${spec.macro.toFixed(2)});
  diffuseColor *= texel;
#endif`;
  material.onBeforeCompile = (shader) => {
    useSharedUniforms(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', chunk);
  };
  material.customProgramCacheKey = () => `detail:${spec.file}`;
}
