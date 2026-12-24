// Reads model files that came through the common queue (line.ts), packed by the build (tools/build/packModel.ts) or plain.
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { fetchFile, NEED } from './line';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** The model in the file `path` under assets/. */
export async function loadModel(path: string, need: number = NEED.opening): Promise<GLTF> {
  return loader.parseAsync(await unzipped(await fetchFile(path, need)), '');
}

/** Some hosts unzip such files on the way out, so the bytes decide, not the name. */
async function unzipped(bytes: ArrayBuffer): Promise<ArrayBuffer> {
  const [first, second] = new Uint8Array(bytes, 0, 2);
  if (first !== 0x1f || second !== 0x8b) return bytes;
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
