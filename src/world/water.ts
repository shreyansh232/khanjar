// Water: rivers, tanks, channels and basins. The mesh gives the place and, through its vertex colours, the colour of
// the water's body (silt at the edge, green in the deep; a fourth component is its opacity seen from above).
import { MeshStandardMaterial, NoColorSpace, RepeatWrapping, TextureLoader, type Texture } from 'three';
import { useSharedUniforms } from '../render/shaderGlobals';
import { WATER_NORMAL, WATER_PARS } from '../render/shaders/water';

export interface WaterLook {
  /** Steepness of the ripples: 0.05 for a sheltered basin, 0.25 for a wide river. */
  chop?: number;
  /** Current in metres per second along world x and z. */
  flow?: readonly [x: number, z: number];
  /** Uses the alpha of four-component vertex colours, so the bed shows through in the shallows. */
  transparent?: boolean;
}

let ripples: Promise<Texture> | undefined;

function rippleTexture(): Promise<Texture> {
  ripples ??= new TextureLoader().loadAsync(`${import.meta.env.BASE_URL}assets/world/ripples.webp`).then((t) => {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.colorSpace = NoColorSpace;
    t.anisotropy = 8;
    return t;
  });
  return ripples;
}

export async function waterMaterial({ chop = 0.06, flow = [0, 0], transparent = false }: WaterLook = {}): Promise<MeshStandardMaterial> {
  const texture = await rippleTexture();
  const material = new MeshStandardMaterial({ roughness: 0.05, metalness: 0, vertexColors: true, transparent });
  material.name = 'water';
  material.defines = {
    ...material.defines, KH_CHOP: chop.toFixed(4), KH_STILL: '0.05', KH_FLOW: `vec2( ${flow[0].toFixed(3)}, ${flow[1].toFixed(3)} )`,
  };
  material.onBeforeCompile = (shader) => {
    useSharedUniforms(shader);
    shader.uniforms.uRipples = { value: texture };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${WATER_PARS}\nvoid main() {`)
      .replace('#include <normal_fragment_maps>', WATER_NORMAL);
  };
  material.customProgramCacheKey = () => 'water';
  return material;
}
