// Makes a GLB file smaller without changing one value in it: each block of numbers goes through meshoptimizer's codec,
// then the whole through gzip. Triangles, vertices, joints and names keep their order, which the game relies on.
import { gzipSync } from 'node:zlib';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const EXTENSION = 'EXT_meshopt_compression';
const [JSON_CHUNK, BINARY_CHUNK] = [0x4e4f534a, 0x004e4942];
const COMPONENT_BYTES: Readonly<Record<number, number>> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const COMPONENTS: Readonly<Record<string, number>> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

interface View { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number; extensions?: Record<string, unknown> }
interface Accessor { bufferView?: number; componentType: number; type: string }
interface Model {
  buffers: { byteLength: number; extensions?: Record<string, unknown> }[];
  bufferViews: View[];
  accessors: Accessor[];
  meshes?: { primitives: { indices?: number }[] }[];
  extensionsUsed?: string[];
  extensionsRequired?: string[];
}

/** `glb` packed; loading/models.ts opens it again. */
export async function packModel(glb: Uint8Array): Promise<Uint8Array> {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const { model, binary } = readGlb(glb);
  const indexViews = new Set((model.meshes ?? []).flatMap((m) => m.primitives).map((p) => (p.indices === undefined ? -1 : model.accessors[p.indices].bufferView)));
  const parts: Uint8Array[] = [];
  let length = 0;
  for (const [i, view] of model.bufferViews.entries()) {
    const plain = binary.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const packed = packView(plain, strideOf(model, i), indexViews.has(i));
    const bytes = packed?.bytes ?? plain;
    if (packed) {
      const { byteStride, count, mode } = packed;
      view.extensions = { ...view.extensions, [EXTENSION]: { buffer: 0, byteOffset: length, byteLength: bytes.length, byteStride, count, mode } };
      view.buffer = 1;
    } else {
      view.byteOffset = length;
    }
    parts.push(bytes);
    length += bytes.length;
    const gap = -length & 3;
    parts.push(new Uint8Array(gap));
    length += gap;
  }
  // The second buffer only says how large everything is once unpacked; no bytes stand behind it.
  model.buffers = [{ byteLength: length }, { byteLength: binary.length, extensions: { [EXTENSION]: { fallback: true } } }];
  model.extensionsUsed = [...(model.extensionsUsed ?? []), EXTENSION];
  model.extensionsRequired = [...(model.extensionsRequired ?? []), EXTENSION];
  return gzipSync(writeGlb(model, Buffer.concat(parts, length)), { level: 9 });
}

type Mode = 'ATTRIBUTES' | 'INDICES';

/** One block of numbers through the codec, or null where it would not get smaller or does not fit the codec's rules. */
function packView(plain: Uint8Array, byteStride: number, indices: boolean): { bytes: Uint8Array; byteStride: number; count: number; mode: Mode } | null {
  const mode: Mode = indices ? 'INDICES' : 'ATTRIBUTES';
  const fits = indices ? byteStride === 2 || byteStride === 4 : byteStride % 4 === 0 && byteStride > 0 && byteStride <= 256;
  if (!fits || plain.length % byteStride) return null;
  const count = plain.length / byteStride;
  const bytes = MeshoptEncoder.encodeGltfBuffer(plain, count, byteStride, mode);
  if (bytes.length >= plain.length) return null;
  const back = new Uint8Array(plain.length);
  MeshoptDecoder.decodeGltfBuffer(back, count, byteStride, bytes, mode);
  if (Buffer.compare(back, plain) !== 0) throw new Error('a packed model does not come back as it was');
  return { bytes, byteStride, count, mode };
}

/** Bytes from one entry of a view to the next, or 0 if its accessors disagree. */
function strideOf({ bufferViews, accessors }: Model, index: number): number {
  const { byteStride } = bufferViews[index];
  if (byteStride) return byteStride;
  const sizes = new Set(accessors.filter((a) => a.bufferView === index).map((a) => COMPONENT_BYTES[a.componentType] * COMPONENTS[a.type]));
  return sizes.size === 1 ? [...sizes][0] : 0;
}

function readGlb(glb: Uint8Array): { model: Model; binary: Uint8Array } {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  const chunks = new Map<number, Uint8Array>();
  for (let at = 12; at < glb.length;) {
    const length = view.getUint32(at, true);
    chunks.set(view.getUint32(at + 4, true), glb.subarray(at + 8, at + 8 + length));
    at += 8 + length;
  }
  const model = JSON.parse(new TextDecoder().decode(chunks.get(JSON_CHUNK))) as Model;
  if (model.buffers.length !== 1) throw new Error('expected a GLB with one buffer');
  return { model, binary: chunks.get(BINARY_CHUNK)! };
}

function writeGlb(model: Model, binary: Uint8Array): Uint8Array {
  const text = Buffer.from(JSON.stringify(model));
  const json = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')]);
  const head = Buffer.alloc(20);
  const total = head.length + json.length + 8 + binary.length;
  [0x46546c67, 2, total, json.length, JSON_CHUNK].forEach((v, i) => head.writeUInt32LE(v, i * 4));
  const between = Buffer.alloc(8);
  between.writeUInt32LE(binary.length, 0);
  between.writeUInt32LE(BINARY_CHUNK, 4);
  return Buffer.concat([head, json, between, binary]);
}
