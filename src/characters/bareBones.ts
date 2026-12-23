// three goes through every visible object of the scene for the picture and again for every shadow map. A person has
// about a hundred bones and none of them can be drawn, so sixty people made it look at thousands of things for nothing.
import type { Object3D } from 'three';

/**
 * Marks bones that carry nothing as invisible, which ends the search there. The body is not hidden: its meshes hang
 * beside the bones, not on them. A bone that is given something to carry later shows itself.
 */
export function hideBareBones(root: Object3D): void {
  root.traverse((bone) => {
    if (!isBone(bone)) return;
    bone.visible = false;
    bone.addEventListener('childadded', ({ child }) => { if (!isBone(child)) showWayTo(bone); });
  });
  root.traverse((o) => { if (!isBone(o) && o.parent && isBone(o.parent)) showWayTo(o.parent); });
}

function showWayTo(bone: Object3D): void {
  for (let b: Object3D | null = bone; b && isBone(b); b = b.parent) b.visible = true;
}

function isBone(o: Object3D): boolean {
  return (o as { isBone?: boolean }).isBone === true;
}
