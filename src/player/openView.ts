// Keeps him in view under trees: tree crowns thin out along the line from the lens to his chest (shaders/leaves.ts).
import type { PerspectiveCamera } from 'three';
import { sharedUniforms } from '../render/shaderGlobals';
import { CAMERA } from './cameraTuning';

/** Call right before drawing, once the camera is where it will be drawn from. `feet`: null when no one is followed (a cutscene). */
export function openView(camera: PerspectiveCamera, feet: { x: number; y: number; z: number } | null): void {
  const him = sharedUniforms.uHim.value;
  if (!feet) {
    him.set(0, 0, 0);
    return;
  }
  camera.updateMatrixWorld();
  him.set(feet.x, feet.y + CAMERA.chest, feet.z).applyMatrix4(camera.matrixWorldInverse);
}
