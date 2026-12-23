// Everyone on stage, looked after once a frame just before drawing: whoever is near is drawn in full and has cloth
// that swings; whoever is far is drawn as a light stand-in, which also casts the shadows for both.
import type { BufferGeometry, Object3D, PerspectiveCamera, SkinnedMesh } from 'three';
import { Vector3 } from 'three';
import { frameTime } from '../core/frameTime';
import { hideBareBones } from './bareBones';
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
/** Cloth is worth moving out to here (m), and only before the camera, except where it casts its own shadow. */
const CLOTH_REACH = 18;
/** Past this (m) people are placed only when they are posed: a step of two frames is less than a pixel or two there. */
const REST_FROM = 14;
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
  /** From the camera at the last frame, m; 0 for somebody who was not on stage then. */
  distance: number;
  detailed: boolean;
  /** Placed or swung since his bones last went to the graphics card. */
  moved: boolean;
}

/** Strands are cut out by the hair shader, which a shadow would not know. */
const HAIR = 'hair';
const SHADOW_REACH = 24;

const cast = new Map<Object3D, Player>();
let fabric: Fabric | undefined;
const AT = new Vector3();
const AHEAD = new Vector3();
let last = 0;

/** The materials to draw everyone with, once they have loaded. */
export function wear(f: Fabric): void {
  fabric = f;
}

/** Starts looking after a character. `near` and `far` are its meshes; `far` begins as the drawn one. */
export function enter(root: Object3D, near: readonly SkinnedMesh[], far: SkinnedMesh): void {
  for (const mesh of near) mesh.visible = false;
  hideBareBones(root);
  const player: Player = {
    root, near, far, shapes: [far.geometry, thinned(far.geometry)], cloth: new HangingCloth(root), contacts: contactBones(root),
    distance: 0, detailed: false, moved: true,
  };
  cast.set(root, player);
  uploadWhenMoved(player);
}

/** three works out and uploads every bone of everyone in view for each frame; most of those far off have not stirred since the last one. */
function uploadWhenMoved(player: Player): void {
  const { root, far: { skeleton } } = player;
  const [place, upload] = [root.updateMatrixWorld, skeleton.update];
  root.updateMatrixWorld = function (force?: boolean): void {
    player.moved = true;
    place.call(this, force);
  };
  skeleton.update = function (): void {
    if (player.moved) upload.call(this);
    player.moved = false;
  };
}

/** Whether `root` is someone so far off that he can stay where his last pose put him, bones and all. */
export function rests(root: Object3D): boolean {
  return (cast.get(root)?.distance ?? 0) > REST_FROM;
}

/** Call once a frame, after everyone has been posed and world matrices are up to date. `reach` shortens every distance above. */
export function attend(camera: PerspectiveCamera, reach = 1): void {
  if (!fabric) return;
  const now = frameTime() / 1000;
  const dt = Math.min(0.1, now - last);
  last = now;
  // Zooming in brings people nearer in every way that matters.
  const zoom = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((60 * Math.PI) / 360) / reach;
  const touching: Player[] = [];
  camera.getWorldDirection(AHEAD);
  for (const p of cast.values()) {
    if (!p.root.visible || !p.root.parent) {
      p.distance = 0; // whoever comes back is placed at once, wherever he was before
      continue;
    }
    AT.copy(p.root.position).sub(camera.position); // people stand in the scene itself, so this is up to date even while they rest
    const distance = p.distance = AT.length() * zoom;
    const before = AT.dot(AHEAD) > 0;
    const detailed = distance < (p.detailed ? DETAIL_OFF : DETAIL_ON);
    if (detailed !== p.detailed) show(p, detailed, fabric);
    p.far.geometry = p.shapes[distance > THIN_FROM ? 1 : 0];
    if (distance < (before ? CLOTH_REACH : OWN_SHADOW)) {
      p.cloth.update(dt);
      p.moved = true;
    }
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
