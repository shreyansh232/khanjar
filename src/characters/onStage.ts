// Everyone on stage, looked after once a frame just before drawing: whoever is near is drawn in full and has cloth
// that swings; whoever is far is drawn as a light stand-in, which also casts the shadows for both.
import type { Object3D, PerspectiveCamera, SkinnedMesh } from 'three';
import { Vector3 } from 'three';
import { HangingCloth } from './hangingCloth';
import type { Fabric } from './fabric';

/** Within the first distance (m) people are drawn in full; past the second they are stand-ins again. */
const DETAIL_ON = 13;
const DETAIL_OFF = 15;

interface Player {
  readonly root: Object3D;
  readonly near: readonly SkinnedMesh[];
  readonly far: SkinnedMesh;
  readonly cloth: HangingCloth;
  detailed: boolean;
}

const cast = new Set<Player>();
let fabric: Fabric | undefined;
const AT = new Vector3();
let last = 0;

/** The materials to draw everyone with, once they have loaded. */
export function wear(f: Fabric): void {
  fabric = f;
}

/** Starts looking after a character. `near` and `far` are its meshes; `far` begins as the drawn one. */
export function enter(root: Object3D, near: readonly SkinnedMesh[], far: SkinnedMesh): void {
  for (const mesh of near) mesh.visible = false;
  cast.add({ root, near, far, cloth: new HangingCloth(root), detailed: false });
}

/** Call once a frame, after everyone has been posed and world matrices are up to date. */
export function attend(camera: PerspectiveCamera): void {
  if (!fabric) return;
  const now = performance.now() / 1000;
  const dt = Math.min(0.1, now - last);
  last = now;
  // Zooming in brings people nearer in every way that matters.
  const zoom = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((60 * Math.PI) / 360);
  for (const p of cast) {
    if (!p.root.visible || !p.root.parent) continue;
    const distance = AT.setFromMatrixPosition(p.root.matrixWorld).distanceTo(camera.position) * zoom;
    const detailed = distance < (p.detailed ? DETAIL_OFF : DETAIL_ON);
    if (detailed !== p.detailed) show(p, detailed, fabric);
    if (detailed) p.cloth.update(dt);
    for (const mesh of p.near) mesh.castShadow = false;
  }
}

function show(p: Player, detailed: boolean, fabric: Fabric): void {
  p.detailed = detailed;
  for (const mesh of p.near) mesh.visible = detailed;
  p.far.material = detailed ? fabric.shadowOnly : fabric.garment;
}
