import { BoxGeometry, BufferAttribute, Group, type Material, Matrix4, type Mesh, MeshStandardMaterial, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { piecesOf, shapeOf } from '../player/scenery';
import { readCorners } from '../player/shape';
import { terrainMesh } from './agra/terrain';
import { Batcher } from './batch';
import { letGoOfAll, letGoOfLooks, packed } from './lean';
import type { MaterialKey } from './materials';
import { putUp } from './meshes';

const painted = (): BufferGeometry => {
  const box = new BoxGeometry(1, 2, 3).rotateY(0.4).rotateX(0.2);
  const colours = Float32Array.from({ length: box.getAttribute('position').count * 3 }, (_, i) => ((Math.floor(i / 6) * 21 + (i % 3) * 7) % 120) / 100); // in pairs of one colour, some brighter than white
  return box.setAttribute('color', new BufferAttribute(colours, 3));
};
/** What three does after it has copied an attribute to the graphics card. */
const upload = (shape: BufferGeometry): void => {
  for (const a of [...Object.values(shape.attributes), shape.index!]) (a as BufferAttribute).onUploadCallback();
};

describe('shapes in as little memory as they need', () => {
  it('keeps directions to half a degree and colours to a hair', () => {
    const [plain, small] = [painted(), packed(painted())];
    const [a, b] = [new Vector3(), new Vector3()];
    for (let i = 0; i < plain.getAttribute('position').count; i++) {
      a.fromBufferAttribute(plain.getAttribute('normal'), i);
      b.fromBufferAttribute(small.getAttribute('normal'), i);
      expect((a.angleTo(b) * 180) / Math.PI).toBeLessThan(0.5);
      a.fromBufferAttribute(plain.getAttribute('color'), i);
      b.fromBufferAttribute(small.getAttribute('color'), i);
      expect(a.distanceTo(b)).toBeLessThan(2e-3); // a thousandth a channel, all that half floats can tell apart near white
      expect(small.getAttribute('color').getW(i)).toBe(1);
    }
  });

  it('lets go of what is on the graphics card, and keeps the places that cameras go by', () => {
    for (const [letGo, left] of [[letGoOfLooks, 1], [letGoOfAll, 0]] as const) {
      const shape = letGo(packed(painted()));
      const corners = shape.getAttribute('position').count;
      upload(shape);
      expect(shape.getAttribute('position').array.length).toBe(corners * 3 * left);
      expect(shape.index!.array.length).toBe(36 * left);
      for (const name of ['normal', 'color', 'uv']) expect(shape.getAttribute(name).array.length).toBe(0);
      expect([shape.getAttribute('normal').count, shape.index!.count]).toEqual([corners, 36]);
      expect(shape.boundingSphere!.radius).toBeGreaterThan(1);
    }
  });

  it('leaves the camera every triangle it goes by, of the houses and of the ground if that ever rises into its way', () => {
    const world = new Group();
    const material = new MeshStandardMaterial();
    const batch = new Batcher();
    batch.add('plaster', new BoxGeometry(6, 5, 6), new Matrix4().makeTranslation(3, 2.5, 3));
    putUp(world, batch.rest(), { plaster: material } as Partial<Record<MaterialKey, Material>> as Record<MaterialKey, Material>, true);
    world.add(terrainMesh(material));
    const pieces = piecesOf(world, 1.1, 18);
    expect(pieces.length).toBeGreaterThan(0);
    world.traverse((o) => { if ((o as Mesh).isMesh) upload((o as Mesh).geometry); });
    const corners = new Float64Array(9);
    for (const piece of pieces) {
      upload(piece.geometry);
      readCorners(shapeOf(piece), piece.triangles - 1, corners);
      expect([...corners].every(Number.isFinite)).toBe(true);
    }
  });
});
