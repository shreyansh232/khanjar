// Which wood of a tree stays whole when its crown thins out between the lens and the player (shaders/leaves.ts): the
// trunk, and the main boughs less and less towards their tips, where the thin limbs they carry are gone.
import { BufferAttribute, type BufferGeometry, MathUtils } from 'three';

/** Along a bough, from root (0) to tip (1), it is whole up to here. */
const WHOLE_TO = 0.5;

/**
 * Gives `wood` the attribute `bough`: 1 whole, 0 thins out. `boughs` is its first part, the trunk and the main boughs,
 * limb after limb and each from root to tip, as the tool that grows the trees writes them.
 */
export function markBoughs(wood: BufferGeometry, boughs: BufferGeometry): void {
  const index = boughs.getIndex()!;
  const marks = new Float32Array(wood.getAttribute('position').count);
  const roots = rootsOf(index);
  roots.forEach((root, limb) => {
    const end = roots[limb + 1] ?? index.count;
    for (let i = root; i < end; i++) {
      marks[index.getX(i)] = limb === 0 ? 1 : 1 - MathUtils.smoothstep((i - root) / (end - root), WHOLE_TO, 1);
    }
  });
  wood.setAttribute('bough', new BufferAttribute(marks, 1));
}

/** Where in the index each limb begins: with a triangle that shares no corner with any before it. */
function rootsOf(index: BufferAttribute): number[] {
  const roots: number[] = [];
  let last = -1;
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (Math.min(...corners) > last) roots.push(i);
    last = Math.max(last, ...corners);
  }
  return roots;
}
