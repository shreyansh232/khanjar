// Lighting shared by every lit material in the game, whoever made it: three's own shader chunks are swapped for
// ours once at start-up (sun shadows, haze, baked sky light), and the uniforms they read live here as one set of
// shared objects, so changing a value here changes it everywhere.
import {
  Data3DTexture, type DepthTexture, LinearFilter, Material, MeshStandardMaterial, RGBAFormat, ShaderChunk, ShaderLib, UnsignedByteType, Vector2, Vector3, Vector4,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { FOG_FRAGMENT, FOG_PARS_FRAGMENT, FOG_PARS_VERTEX, FOG_VERTEX } from './shaders/haze';
import { SKY_LIGHT_FRAGMENT, SKY_LIGHT_PARS } from './shaders/skyLight';
import { SUN_LIGHT_LOOP, SUN_SHADOW_PARS } from './shaders/sunShadow';

/** A one-cell volume: open sky and no bounce, until the baked one has loaded. */
function plainVolume(rgba: [number, number, number, number]): Data3DTexture {
  const t = new Data3DTexture(new Uint8Array(rgba), 1, 1, 1);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

export const sharedUniforms = {
  /** Seconds since start, for wind and water. */
  uTime: { value: 0 },
  /** The depth seen from the sun: near, far and moving (sunRig.ts). */
  uSunMaps: { value: [null, null, null] as (DepthTexture | null)[] },
  uSunRange: { value: new Vector4(1, 1, 1, 1) },
  uMovingRange: { value: new Vector2(1, 1) },
  uSkyVolume: { value: plainVolume([0, 0, 0, 255]) },
  uBounceVolume: { value: plainVolume([0, 0, 0, 0]) },
  uVolumeMin: { value: new Vector3() },
  uVolumeSize: { value: new Vector3(1, 1, 1) },
  uBounceScale: { value: 1 },
  /** The player's chest in camera space: tree crowns between it and the lens thin out. */
  uHim: { value: new Vector3() },
};

export type ShaderParameters = WebGLProgramParametersWithUniforms;

/** Gives a compiling shader the shared uniforms. Materials with their own `onBeforeCompile` must call this in it. */
export function useSharedUniforms(shader: ShaderParameters): void {
  Object.assign(shader.uniforms, sharedUniforms);
}

const LAMP_LOOP_MARK = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
const LIGHT_IT = 'RE_Direct( directLight';

const SUN_LOOP_MARK = '#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n\tDirectionalLightShadow directionalLightShadow;';

/** Replaces the text between `from` and the first `to` after it; throws if three's source has changed under us. */
function splice(source: string, from: string, to: string, insert: (cut: string) => string): string {
  const a = source.indexOf(from);
  const b = source.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`shader chunk no longer contains: ${from.slice(0, 60)}`);
  return source.slice(0, a) + insert(source.slice(a, b + to.length)) + source.slice(b + to.length);
}

/** Share of the pixel's light that is ambient, kept in alpha: occlusion darkens that share only, never sunlight. */
const AMBIENT_SHARE = /* glsl */`
#if defined( OPAQUE ) && ! defined( KH_KEEP_ALPHA )
	float khAmbient = dot( reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular, vec3( 0.333 ) );
	gl_FragColor.a = clamp( khAmbient / max( dot( outgoingLight, vec3( 0.333 ) ), 1e-4 ), 0.0, 1.0 );
#endif
`;

let installed = false;

export function installShaderGlobals(): void {
  if (installed) return;
  installed = true;
  ShaderChunk.fog_pars_vertex = FOG_PARS_VERTEX;
  ShaderChunk.fog_vertex = FOG_VERTEX;
  ShaderChunk.fog_pars_fragment = FOG_PARS_FRAGMENT;
  ShaderChunk.fog_fragment = FOG_FRAGMENT;
  ShaderChunk.shadowmap_pars_fragment += SUN_SHADOW_PARS;
  ShaderChunk.lights_fragment_begin = splice(
    ShaderChunk.lights_fragment_begin, SUN_LOOP_MARK, '#pragma unroll_loop_end', (cut) => {
      const loop = cut.indexOf('#pragma unroll_loop_start');
      return `${cut.slice(0, loop)}${SUN_LIGHT_LOOP}${cut.slice(loop)}\n\t#endif`;
    },
  );
  // Most pixels stand outside every lamp's reach: three works out the full reflection of its darkness all the same.
  ShaderChunk.lights_fragment_begin = splice(
    ShaderChunk.lights_fragment_begin, LAMP_LOOP_MARK, LIGHT_IT, (cut) => cut.replace(LIGHT_IT, `if ( directLight.visible ) ${LIGHT_IT}`),
  );
  ShaderChunk.lights_fragment_maps += SKY_LIGHT_FRAGMENT;
  ShaderChunk.lights_physical_pars_fragment += SKY_LIGHT_PARS;
  // ShaderLib took its copy of the main program text at import, so that is the one to extend.
  ShaderLib.physical.fragmentShader = ShaderLib.physical.fragmentShader.replace(
    '#include <opaque_fragment>', `#include <opaque_fragment>${AMBIENT_SHARE}`,
  );
  MeshStandardMaterial.prototype.onBeforeCompile = (shader): void => useSharedUniforms(shader);
  MeshStandardMaterial.prototype.customProgramCacheKey = function key(this: Material): string {
    return Object.hasOwn(this, 'onBeforeCompile') ? this.onBeforeCompile.toString() : 'khanjar';
  };
}
