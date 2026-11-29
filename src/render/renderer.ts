// PLACEHOLDER (world agent replaces): plain WebGL renderer, no post-processing.
import { WebGLRenderer } from 'three';
import type { Renderer } from '../core/types';

export function createRenderer(canvas: HTMLCanvasElement): Renderer {
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  return {
    renderer,
    render: (scene, camera) => renderer.render(scene, camera),
    resize: (w, h) => renderer.setSize(w, h, false),
  };
}
