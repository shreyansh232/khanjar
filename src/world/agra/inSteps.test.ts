import { Mesh, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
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
