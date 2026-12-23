// Everyone on stage, looked after once a frame just before drawing: whoever is near is drawn in full and has cloth
// that swings; whoever is far is drawn as a light stand-in, which also casts the shadows for both.
import type { BufferGeometry, Object3D, PerspectiveCamera, SkinnedMesh } from 'three';
import { Vector3 } from 'three';
import { HangingCloth } from './hangingCloth';
import { thinned } from './distant';
import type { Fabric } from './fabric';
import { contactBones, placeContacts } from '../render/contacts';

/** Within the first distance (m) people are drawn in full; past the second they are stand-ins again. */
const DETAIL_ON = 8;
const DETAIL_OFF = 9.5;
/** Within this (m) the full garment casts its own shadow; a stand-in's shadow would not follow its folds. */
const OWN_SHADOW = 4.5;
/** Past this (m) even the stand-in is drawn with a fraction of its triangles. */
const THIN_FROM = 32;
/** Cloth is worth moving out to here (m); beyond it hangs as it was cut. */
const CLOTH_REACH = 26;
/** Out to here (m) people darken the ground they stand on. */
const CONTACT_REACH = 28;

interface Player {
  readonly root: Object3D;
  readonly near: readonly SkinnedMesh[];
  readonly far: SkinnedMesh;
  /** What `far` is drawn with, nearer than THIN_FROM and beyond it. */
  readonly shapes: readonly [stand: BufferGeometry, thin: BufferGeometry];
  readonly cloth: HangingCloth;
  readonly contacts: readonly Object3D[];
  distance: number;
  detailed: boolean;
}

/** Strands are cut out by the hair shader, which a shadow would not know. */
const HAIR = 'hair';
const SHADOW_REACH = 24;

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
  cast.add({ root, near, far, shapes: [far.geometry, thinned(far.geometry)], cloth: new HangingCloth(root), contacts: contactBones(root), distance: Infinity, detailed: false });
}

/** Call once a frame, after everyone has been posed and world matrices are up to date. `reach` shortens every distance above. */
export function attend(camera: PerspectiveCamera, reach = 1): void {
  if (!fabric) return;
  const now = performance.now() / 1000;
  const dt = Math.min(0.1, now - last);
  last = now;
  // Zooming in brings people nearer in every way that matters.
  const zoom = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((60 * Math.PI) / 360) / reach;
  const touching: Player[] = [];
  for (const p of cast) {
    if (!p.root.visible || !p.root.parent) continue;
    const distance = p.distance = AT.setFromMatrixPosition(p.root.matrixWorld).distanceTo(camera.position) * zoom;
    const detailed = distance < (p.detailed ? DETAIL_OFF : DETAIL_ON);
    if (detailed !== p.detailed) show(p, detailed, fabric);
    p.far.geometry = p.shapes[distance > THIN_FROM ? 1 : 0];
    if (distance < CLOTH_REACH) p.cloth.update(dt);
    if (distance < CONTACT_REACH) touching.push(p);
    const own = distance < OWN_SHADOW;
    for (const mesh of p.near) mesh.castShadow = own && mesh.name !== HAIR;
    p.far.castShadow = !own && distance < SHADOW_REACH;
  }
  touching.sort((a, b) => a.distance - b.distance);
  placeContacts(touching.map((p) => p.contacts), camera);
}

function show(p: Player, detailed: boolean, fabric: Fabric): void {
  p.detailed = detailed;
  for (const mesh of p.near) mesh.visible = detailed;
  p.far.material = detailed ? fabric.shadowOnly : fabric.garment;
}
