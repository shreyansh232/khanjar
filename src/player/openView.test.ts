import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { sharedUniforms } from '../render/shaderGlobals';
import { CAMERA } from './cameraTuning';
import { openView } from './openView';

describe('openView', () => {
  it('tells the tree crowns where his chest is as the lens sees it, and of nobody in a cutscene', () => {
    const camera = new PerspectiveCamera();
    camera.position.set(10, 3, -4);
    camera.lookAt(new Vector3(14, 3, -4));
    openView(camera, { x: 14, y: 3 - CAMERA.chest, z: -4 });
    const { x, y, z } = sharedUniforms.uHim.value;
    expect([x, y, z].map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([0, 0, -4]);
    openView(camera, null);
    // The shader opens only what is nearer than he is: with him at the near plane, that is nothing.
    expect(-sharedUniforms.uHim.value.z).toBeLessThanOrEqual(camera.near);
  });
});
