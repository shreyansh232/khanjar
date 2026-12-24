// The materials people are made of: one for everything worn (cloth, leather, steel), one for skin and eyes, one for
// hair. They are shared by every character; dye and wear come from the geometry.
import { DoubleSide, MeshBasicMaterial, MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, TextureLoader, type Side, type Texture } from 'three';
import {
  GARMENT_COLOR, GARMENT_LIGHT, GARMENT_METALNESS, GARMENT_NORMAL, GARMENT_ROUGHNESS, HAIR_COLOR, HAIR_LIGHT, PERSON_FRAGMENT_PARS,
  PERSON_VERTEX, PERSON_VERTEX_DEPTH, PERSON_VERTEX_PARS, SKIN_COLOR, SKIN_LIGHT, SKIN_ROUGHNESS,
} from '../render/shaders/person';
import { useSharedUniforms } from '../render/shaderGlobals';
import { noiseTexture } from '../world/surfaces';

const url = (path: string): string => `${import.meta.env.BASE_URL}assets/${path}`;

export interface Fabric {
  readonly garment: MeshStandardMaterial;
  /**
   * The same for what is carried. Weapons do not bend, and three.js looks a material's program up afresh whenever it goes
   * from a mesh that bends to one that does not: with one material for both that was 27 times a frame.
   */
  readonly arms: MeshStandardMaterial;
  readonly hair: MeshStandardMaterial;
  /** Draws nothing but still casts: distant-detail bodies stand in for detailed ones in the shadow map. */
  readonly shadowOnly: MeshBasicMaterial;
  skin(name: string): MeshStandardMaterial;
}

export async function loadFabric(skins: readonly string[]): Promise<Fabric> {
  const loader = new TextureLoader();
  const picture = async (path: string, srgb: boolean): Promise<Texture> => {
    const t = await loader.loadAsync(url(path));
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    t.anisotropy = 4;
    t.flipY = false; // pictures here follow the GLBs' convention, top row first
    return t;
  };
  const [weave, strands, ...faces] = await Promise.all([
    picture('characters/weave.webp', false), picture('characters/hair.webp', true), ...skins.map((s) => picture(`characters/${s}_skin.webp`, true)),
  ]);
  weave.wrapS = weave.wrapT = RepeatWrapping;
  strands.wrapS = strands.wrapT = RepeatWrapping;
  const garment = (): MeshStandardMaterial => personMaterial('garment', weave, {
    '#include <color_fragment>': GARMENT_COLOR, '#include <roughnessmap_fragment>': GARMENT_ROUGHNESS,
    '#include <metalnessmap_fragment>': GARMENT_METALNESS, '#include <normal_fragment_maps>': GARMENT_NORMAL,
    '#include <lights_fragment_end>': `#include <lights_fragment_end>\n${GARMENT_LIGHT}`,
  }, { side: DoubleSide });
  const hair = personMaterial('hair', weave, {
    '#include <map_fragment>': HAIR_COLOR, '#include <color_fragment>': '', '#include <lights_fragment_end>': `#include <lights_fragment_end>\n${HAIR_LIGHT}`,
  }, { map: strands, side: DoubleSide, roughness: 0.55 });
  hair.alphaToCoverage = true;
  const skins_ = new Map(skins.map((name, i) => [name, personMaterial('skin', weave, {
    '#include <map_fragment>': SKIN_COLOR, '#include <color_fragment>': '', '#include <roughnessmap_fragment>': SKIN_ROUGHNESS,
    '#include <lights_fragment_end>': `#include <lights_fragment_end>\n${SKIN_LIGHT}`,
  }, { map: faces[i], defines: { KH_THROUGH: 1 } })]));
  const shadowOnly = new MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
  return {
    garment: garment(), arms: garment(), hair, shadowOnly,
    skin(name) {
      const m = skins_.get(name);
      if (!m) throw new Error(`no skin called ${name}`);
      return m;
    },
  };
}

function personMaterial(
  name: string, weave: Texture, swaps: Readonly<Record<string, string>>, { defines, ...look }: { map?: Texture; side?: Side; roughness?: number; defines?: Record<string, number> },
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, ...look });
  Object.assign(material.defines!, defines);
  material.name = name;
  material.onBeforeCompile = (shader) => {
    useSharedUniforms(shader);
    Object.assign(shader.uniforms, { uNoise: { value: noiseTexture() }, uWeave: { value: weave } });
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${PERSON_VERTEX_PARS}\nvoid main() {${PERSON_VERTEX}`)
      .replace('#include <project_vertex>', `#include <project_vertex>${PERSON_VERTEX_DEPTH}`);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${PERSON_FRAGMENT_PARS}\nvoid main() {`);
    for (const [chunk, code] of Object.entries(swaps)) shader.fragmentShader = shader.fragmentShader.replace(chunk, code);
  };
  material.customProgramCacheKey = () => `person:${name}`;
  return material;
}
