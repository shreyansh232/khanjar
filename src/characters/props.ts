// Weapons people carry: spear, khanjar, talwar (sheathed and drawn). Geometry and materials are shared.
// Every prop is built in its own frame: +Y runs along the blade or shaft,
// and the origin is the grip.
import {
  BufferGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape,
  SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const materials = new Map<string, MeshStandardMaterial>();
export function material(color: number, metal = 0, roughness = 0.85): MeshStandardMaterial {
  const key = `${color}:${metal}:${roughness}`;
  let m = materials.get(key);
  if (!m) materials.set(key, (m = new MeshStandardMaterial({ color, metalness: metal, roughness })));
  return m;
}

export const STEEL = 0x9aa0a6;
export const GOLD = 0xd4a63a;
export const WOOD = 0x5a3b22;

const geometries = new Map<string, BufferGeometry>();
export function shared(key: string, make: () => BufferGeometry): BufferGeometry {
  let g = geometries.get(key);
  if (!g) geometries.set(key, (g = make()));
  return g;
}

export function part(geometry: BufferGeometry, mat: MeshStandardMaterial, y = 0, scale?: [number, number, number]): Mesh {
  const mesh = new Mesh(geometry, mat);
  mesh.position.y = y;
  if (scale) mesh.scale.set(...scale);
  mesh.castShadow = true;
  return mesh;
}

/** Replaces the direct mesh children of `g` by one mesh per material (their local transforms baked in): fewer draws. */
export function fuse(g: Group): Group {
  const byMaterial = new Map<MeshStandardMaterial, BufferGeometry[]>();
  for (const child of [...g.children]) {
    if (!(child as Mesh).isMesh) continue;
    const mesh = child as Mesh;
    mesh.updateMatrix();
    const baked = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrix);
    const material = mesh.material as MeshStandardMaterial;
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), baked]);
    g.remove(mesh);
  }
  for (const [material, geometries] of byMaterial) {
    const merged = mergeGeometries(geometries);
    if (!merged) throw new Error('could not merge prop geometry');
    g.add(part(merged, material));
  }
  return g;
}

/** Shaft through the fist: 0.9 m below the grip, 1.2 m above, steel leaf head on top. */
export function spearProp(): Group {
  const g = new Group();
  g.add(part(shared('shaft', () => new CylinderGeometry(0.016, 0.018, 2.1, 6)), material(WOOD), 0.15));
  g.add(part(shared('spearhead', () => new ConeGeometry(0.035, 0.26, 4)), material(STEEL, 0.8, 0.35), 1.33));
  return fuse(g);
}

/** Curved blade profile in the XY plane: base at y=0, tip at y=length, curving toward +X. */
function bladeShape(length: number, width: number): Shape {
  const s = new Shape();
  s.moveTo(-width / 2, 0);
  s.quadraticCurveTo(-width * 0.4, length * 0.6, width * 1.4, length);
  s.quadraticCurveTo(width * 0.6, length * 0.55, width / 2, 0);
  s.closePath();
  return s;
}

function curvedBlade(key: string, length: number, width: number): BufferGeometry {
  return shared(key, () => new ExtrudeGeometry(bladeShape(length, width), { depth: 0.006, bevelEnabled: false })
    .translate(0, 0, -0.003));
}

/** The khanjar: double-curved dagger, gold hilt. Blade points along +Y from the fist. */
export function khanjarProp(): Group {
  const g = new Group();
  g.add(part(curvedBlade('khanjar', 0.22, 0.04), material(0xd8dde2, 0.9, 0.25), 0.05));
  g.add(part(shared('hilt', () => new CylinderGeometry(0.014, 0.016, 0.11, 8)), material(GOLD, 0.7, 0.35), 0));
  return fuse(g);
}

/** Name of the hilt inside a sheathed talwar, hidden while the blade is drawn. */
export const SHEATHED_HILT = 'hilt';

/** A talwar in its scabbard, hilt at the origin, scabbard along +Y. */
export function sheathedTalwarProp(): Group {
  const g = new Group();
  g.add(part(curvedBlade('scabbard', 0.78, 0.05), material(0x3a1d14, 0, 0.6), 0.06, [1, 1, 3]));
  const hilt = new Group();
  hilt.name = SHEATHED_HILT;
  hilt.add(part(shared('hilt', () => new CylinderGeometry(0.014, 0.016, 0.11, 8)), material(GOLD, 0.7, 0.35), 0));
  hilt.add(part(shared('guard', () => new CylinderGeometry(0.008, 0.008, 0.12, 6).rotateZ(Math.PI / 2)),
    material(GOLD, 0.7, 0.35), 0.055));
  g.add(fuse(hilt));
  return fuse(g);
}

/** A drawn talwar: grip at the origin, blade of `length` along +Y curving toward +X, hilt and pommel below. */
export function drawnTalwarProp(length: number): Group {
  const g = new Group();
  const gold = material(GOLD, 0.7, 0.35);
  g.add(part(curvedBlade(`talwar${length}`, length, 0.038), material(0xc9ced4, 0.9, 0.22), 0.05));
  g.add(part(shared('hilt', () => new CylinderGeometry(0.014, 0.016, 0.11, 8)), gold, 0));
  g.add(part(shared('guard', () => new CylinderGeometry(0.008, 0.008, 0.12, 6).rotateZ(Math.PI / 2)), gold, 0.055));
  g.add(part(shared('pommel', () => new SphereGeometry(0.03, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), gold, -0.06,
    [1, -0.6, 1]));
  return fuse(g);
}
