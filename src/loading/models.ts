// Reads model files that came through the common queue (line.ts).
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { fetchFile, NEED } from './line';

const loader = new GLTFLoader();

/** The model in the file `path` under assets/. */
export async function loadModel(path: string, need: number = NEED.opening): Promise<GLTF> {
  return loader.parseAsync(await fetchFile(path, need), '');
}
