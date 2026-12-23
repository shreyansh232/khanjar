import { BatchedMesh, BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { InSteps } from '../world/agra/inSteps';
import { letGoOfAll } from '../world/lean';
import { spaceAround } from './space';

describe('what a scene reads of the town around it', () => {
  const material = new MeshStandardMaterial();
  const wall = (x: number, width: number): Mesh => new Mesh(new BoxGeometry(width, 4, 4).translate(x, 2, 0), material);
  const [a, b] = [new Vector3(0, 1, 0), new Vector3(4, 1, 0)];

  it('goes by the full shapes, though the lens is far off and the plain ones are only on the graphics card', () => {
    const [full, plain] = [wall(2, 0.5), wall(2, 0.4)];
    letGoOfAll(plain.geometry);
    for (const numbers of [...Object.values(plain.geometry.attributes), plain.geometry.index!]) (numbers as { onUploadCallback?: () => void }).onUploadCallback?.();
    const town = new InSteps([{ at: new Vector3(), from: [0, 20], shown: [[full], [plain]] }], 'town');
    const camera = new PerspectiveCamera();
    camera.position.set(500, 0, 0);
    camera.updateMatrixWorld();
    town.update(camera);
    expect(town.children).toEqual([plain]);
    expect(spaceAround(new Group().add(town), [], a, 6).clear(a, b)).toBe(false);
  });

  it('is not misled by batches, whose shapes are stored in the middle of the map', () => {
    const box = new BoxGeometry(0.5, 4, 4).translate(2, 2, 0);
    const batch = new BatchedMesh(1, 24, 36, material);
    batch.addInstance(batch.addGeometry(box));
    expect(spaceAround(new Group().add(batch), [], a, 6).clear(a, b)).toBe(true);
  });
});
