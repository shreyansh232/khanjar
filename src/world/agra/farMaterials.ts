// Materials for what lies across the river. Dust hides a real skyline at two kilometres, and ours stands at two hundred
// metres, so scenery outside the walkable city takes at most this much haze: the tomb stays a pale shape, not a blank.
import type { Material, MeshStandardMaterial } from 'three';
import type { MaterialKey } from '../materials';

const MOST_HAZE = 0.0018;

export function farMaterials(near: Record<MaterialKey, Material>): Record<MaterialKey, Material> {
  return Object.fromEntries(Object.entries(near).map(([key, m]) => [key, thinHaze(m as MeshStandardMaterial)])) as Record<MaterialKey, Material>;
}

export function thinHaze(base: MeshStandardMaterial): Material {
  const far = base.clone();
  // `clone` drops shader hooks and defines; keep the base material's own and add ours after them.
  far.defines = { ...base.defines };
  far.onBeforeCompile = (shader, renderer) => {
    base.onBeforeCompile(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      `#define fogDensity min(fogDensity, ${MOST_HAZE.toFixed(4)})\n#include <fog_fragment>\n#undef fogDensity`,
    );
  };
  far.customProgramCacheKey = () => `${base.customProgramCacheKey()}:far`;
  return far;
}
