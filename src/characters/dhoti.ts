// Two faults of the dhoti as it is cut, put right once as the figure is loaded. Its fan of pleats hangs by itself from
// the waist, a flat board that swings out from the legs: it is laid on the cloth behind it and held by the same bones.
// And his legs come through the cloth when they bend: the skin above the knee, which the cloth always covers, is left
// out, and the knee under its hem is drawn in.
// The fan is what tells a dhoti: the only cloth of its own colour that hangs on a sash's chain.
import { type BufferAttribute, type Object3D, type SkinnedMesh } from 'three';
import { SLOTS } from './dye';

const PALE = SLOTS.indexOf('pale');
const SKIN = SLOTS.indexOf('skin');
/** The fan lies no farther than this before the cloth behind it, m. */
const PROUD = 0.012;
/** Cloth this near a point of the fan, sideways and up or down, is what lies behind it, m. */
const BEHIND = { across: 0.07, up: 0.05 } as const;
/** A point takes its hold from the cloth round it, the nearer the more: the breadth of that, m. */
const SPREAD = 0.05;
/** The leg is drawn in by this much, m, wholly from this far above the hem, over this height; none of it from the knee up. */
const UNDER = { in: 0.016, from: 0.02, over: 0.07 } as const;
/** Skin from this far under the knee's joint upward is left out, m. */
const BARE_TO = 0.075;

/** A point of the cloth: where it is cut and the bones that hold it. */
interface Stitch { readonly x: number; readonly y: number; readonly z: number; readonly held: readonly (readonly [bone: number, share: number])[] }

export function fitDhoti(person: Object3D): void {
  const meshes = ['garment', 'skin', 'far'].map((name) => person.getObjectByName(name) as SkinnedMesh | undefined);
  const [garment, skin, far] = meshes;
  if (!garment) return;
  const cloth = clothOf(garment);
  if (!cloth) return;
  const hem = Math.min(...cloth.map(({ y }) => y));
  for (const mesh of [garment, far]) if (mesh) layFan(mesh, cloth);
  for (const mesh of [skin, far]) if (mesh) tuckLegs(mesh, hem);
}

/** The cloth of the dhoti but for its fan, or null on somebody who wears none. */
function clothOf(mesh: SkinnedMesh): Stitch[] | null {
  const at = mesh.geometry.getAttribute('position');
  const slot = slotsOf(mesh);
  const chain = bonesNamed(mesh, /^sash/);
  const cloth: Stitch[] = [];
  let fans = false;
  for (let i = 0; i < at.count; i++) {
    if (slot(i) !== PALE) continue;
    if (share(mesh, i, chain) > 0) fans = true;
    else cloth.push({ x: at.getX(i), y: at.getY(i), z: at.getZ(i), held: holdOf(mesh, i) });
  }
  return fans ? cloth : null;
}

function layFan(mesh: SkinnedMesh, cloth: readonly Stitch[]): void {
  const at = mesh.geometry.getAttribute('position') as BufferAttribute;
  const slot = slotsOf(mesh);
  const chain = bonesNamed(mesh, /^sash/);
  for (let i = 0; i < at.count; i++) {
    if (slot(i) !== PALE || share(mesh, i, chain) === 0) continue;
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    let front = -Infinity;
    for (const near of cloth) if (Math.abs(near.x - x) < BEHIND.across && Math.abs(near.y - y) < BEHIND.up) front = Math.max(front, near.z);
    hold(mesh, i, around(cloth, x, y, z));
    if (front > -Infinity) at.setZ(i, Math.min(z, front + PROUD));
  }
}

function tuckLegs(mesh: SkinnedMesh, hem: number): void {
  const { geometry, skeleton } = mesh;
  const at = geometry.getAttribute('position') as BufferAttribute;
  const normal = geometry.getAttribute('normal');
  const slot = slotsOf(mesh);
  const legs = bonesNamed(mesh, /^(thigh|calf)_/);
  const calf = skeleton.bones.findIndex((bone) => bone.name === 'calf_l');
  const bare = skeleton.boneInverses[calf].clone().invert().elements[13] - BARE_TO;
  const covered = (i: number): boolean => at.getY(i) > bare && slot(i) === SKIN && share(mesh, i, legs) > 0.5;
  for (let i = 0; i < at.count; i++) {
    const deep = UNDER.in * Math.min(1, (at.getY(i) - hem - UNDER.from) / UNDER.over);
    if (deep <= 0 || slot(i) !== SKIN || share(mesh, i, legs) < 0.5) continue;
    at.setXYZ(i, at.getX(i) - normal.getX(i) * deep, at.getY(i), at.getZ(i) - normal.getZ(i) * deep);
  }
  const corners = geometry.getIndex()!.array;
  const kept: number[] = [];
  for (let c = 0; c < corners.length; c += 3) {
    const [a, b, d] = [corners[c], corners[c + 1], corners[c + 2]];
    if (!(covered(a) && covered(b) && covered(d))) kept.push(a, b, d);
  }
  geometry.setIndex(kept);
}

/** How the cloth round a place is held, as shares that add up to 1. */
function around(cloth: readonly Stitch[], x: number, y: number, z: number): [number, number][] {
  const held = new Map<number, number>();
  let whole = 0;
  for (const s of cloth) {
    const near = Math.exp(-((s.x - x) ** 2 + (s.y - y) ** 2 + (s.z - z) ** 2) / (2 * SPREAD * SPREAD));
    for (const [bone, weight] of s.held) held.set(bone, (held.get(bone) ?? 0) + near * weight);
    whole += near;
  }
  return [...held].map(([bone, weight]) => [bone, weight / whole]);
}

function holdOf({ geometry }: SkinnedMesh, i: number): [number, number][] {
  const [bones, weights] = [geometry.getAttribute('skinIndex'), geometry.getAttribute('skinWeight')];
  return [0, 1, 2, 3].map((k) => [bones.getComponent(i, k), weights.getComponent(i, k)]);
}

/** Holds point `i` by the four strongest of `shares`. */
function hold({ geometry }: SkinnedMesh, i: number, shares: readonly (readonly [number, number])[]): void {
  const [bones, weights] = [geometry.getAttribute('skinIndex') as BufferAttribute, geometry.getAttribute('skinWeight') as BufferAttribute];
  const strongest = [...shares].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const whole = strongest.reduce((sum, [, weight]) => sum + weight, 0);
  for (let k = 0; k < 4; k++) {
    const [bone, weight] = strongest[k] ?? [0, 0];
    bones.setComponent(i, k, weight > 0 ? bone : 0);
    weights.setComponent(i, k, weight / whole);
  }
}

function slotsOf({ geometry }: SkinnedMesh): (i: number) => number {
  const look = geometry.getAttribute('_look');
  return (i) => Math.round(look.getX(i) * (look.normalized ? 255 : 1));
}

function bonesNamed({ skeleton }: SkinnedMesh, name: RegExp): ReadonlySet<number> {
  return new Set(skeleton.bones.flatMap((bone, i) => (name.test(bone.name) ? [i] : [])));
}

/** How much of point `i` hangs on `bones`. */
function share(mesh: SkinnedMesh, i: number, bones: ReadonlySet<number>): number {
  return holdOf(mesh, i).reduce((sum, [bone, weight]) => (bones.has(bone) ? sum + weight : sum), 0);
}
