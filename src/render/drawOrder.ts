// The order solid things are drawn in. A graphics card skips pixels that something nearer already covers, but not once
// it has started on a material that cuts holes (leaves, lattice, hair), whose shape it only learns by shading it. So those
// come after everything whole, and what stands behind a house costs nothing.
import type { Material } from 'three';

/** What three's lists hold for each thing to draw; the part of it that decides the order. */
export interface DrawItem {
  readonly groupOrder: number;
  readonly renderOrder: number;
  readonly material: Material;
  /** Distance into the picture. */
  readonly z: number;
  readonly id: number;
}

const cutsHoles = (m: Material): number => (m.alphaTest > 0 || m.alphaToCoverage ? 1 : 0);

/** Three's own order (fewest changes of material, then nearest first), with what cuts holes last. */
export function wholeFirst(a: DrawItem, b: DrawItem): number {
  return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || cutsHoles(a.material) - cutsHoles(b.material)
    || a.material.id - b.material.id || a.z - b.z || a.id - b.id;
}
