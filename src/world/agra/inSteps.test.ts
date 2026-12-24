import { BoxGeometry, BufferAttribute, InstancedMesh, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { letGoOfAll } from '../lean';
import { InSteps } from './inSteps';

describe('things drawn in steps of distance', () => {
  const [full, plain, other] = [new Mesh(), new Mesh(), new Mesh()];
  const list = new InSteps([
    { at: new Vector3(), from: [0, 20, 50], shown: [[full], [plain]] },
    { at: new Vector3(100, 0, 0), from: [0, 20], shown: [[other]] },
  ], 'plots');
  const from = (x: number) => {
    const camera = new PerspectiveCamera();
    camera.position.x = x;
    camera.updateMatrixWorld();
    list.update(camera);
    return list.children;
  };

  it('has every full shape until somebody looks, for those who read the scenery at the start', () => {
    expect(list.children).toEqual([full, other]);
    expect(list.levels[0].object.children).toEqual([full, other]);
  });

  it('holds only what is shown at each distance', () => {
    expect(from(0)).toEqual([full]);
    expect(from(30)).toEqual([plain]);
    expect(from(60)).toEqual([]);
    expect(from(95)).toEqual([other]);
    expect([list.stepOf(0), list.stepOf(1)]).toEqual([2, 0]);
  });

  it('goes back to the nearer shape only a little closer, so standing on the line does not flicker', () => {
    from(21);
    expect(from(19)).toEqual([plain]);
    expect(from(18)).toEqual([full]);
  });
});

describe('shapes sent ahead', () => {
  const plot = (x: number, corners = 6000) => {
    const box = new BoxGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) box.setAttribute(name, new BufferAttribute(new Float32Array(corners * size), size));
    return { at: new Vector3(x, 0, 0), from: [0, 20], shown: [[new Mesh(letGoOfAll(box))]] };
  };
  const beds = { at: new Vector3(300, 0, 0), from: [0, 20], shown: [[new InstancedMesh(new BoxGeometry(), undefined, 1)]] };
  const plots = [plot(0), plot(400), plot(100), plot(200)];
  const [here, far, near, middle] = plots.map((p) => p.shown[0][0]);
  const list = new InSteps([...plots, beds], 'plots');
  const camera = new PerspectiveCamera();
  /** One look, and what three does with whatever it comes upon. */
  const look = (): Mesh[] => {
    list.update(camera);
    const ahead = (list.children as Mesh[]).filter((m) => m.geometry.drawRange.count === 0);
    for (const mesh of ahead) {
      expect(mesh.frustumCulled).toBe(false);
      for (const a of Object.values(mesh.geometry.attributes)) (a as BufferAttribute).onUploadCallback();
    }
    return ahead;
  };

  it('leaves the first looks alone, then sends the nearest first, a few a frame, and puts each back as it was', () => {
    for (let i = 0; i < 120; i++) expect(look()).toEqual([]);
    expect([look(), look(), look()]).toEqual([[near, middle], [far], []]);
    for (const mesh of [near, middle, far]) expect([mesh.frustumCulled, mesh.geometry.drawRange.count]).toEqual([true, Infinity]);
    expect(list.children).toEqual([here]);
  });

  it('still sends what stood behind him unseen, once he has left it', () => {
    camera.position.x = 1000;
    camera.updateMatrixWorld();
    expect(look()).toEqual([here]);
    expect(look()).toEqual([]);
  });
});
