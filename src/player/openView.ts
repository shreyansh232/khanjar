// Keeps him in view under trees: tree crowns thin out along the line from the lens to his chest (shaders/leaves.ts).
import type { PerspectiveCamera } from 'three';
import { sharedUniforms } from '../render/shaderGlobals';
import { CAMERA } from './cameraTuning';

/** A chest this near before the lens, m: nothing is drawn nearer, so nothing thins out. */
const NOBODY = -0.1;

/** Call right before drawing, once the camera is where it will be drawn from. `feet`: null when no one is followed (a cutscene, the title). */
export function openView(camera: PerspectiveCamera, feet: { x: number; y: number; z: number } | null): void {
  const him = sharedUniforms.uHim.value;
  if (!feet) {
    him.set(0, 0, NOBODY);
    return;
  }
  camera.updateMatrixWorld();
  him.set(feet.x, feet.y + CAMERA.chest, feet.z).applyMatrix4(camera.matrixWorldInverse);
}
