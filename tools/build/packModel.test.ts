import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { BufferAttribute, BufferGeometry, Mesh, Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { describe, expect, it } from 'vitest';
import { packModel } from './packModel';

const read = (path: string): Uint8Array => readFileSync(new URL(`../../public/assets/${path}`, import.meta.url));

/** What the game reads out of a model file. */
function open(glb: Uint8Array): Promise<GLTF> {
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(glb).buffer, '');
}

/** Every number in a model, by what it belongs to. */
function numbers({ scene, animations }: GLTF): Map<string, ArrayLike<number>> {
  const all = new Map<string, ArrayLike<number>>();
  scene.traverse((o: Object3D) => {
    const geometry = (o as Mesh).geometry as BufferGeometry | undefined;
    if (!geometry) return;
    for (const [name, attribute] of Object.entries(geometry.attributes)) all.set(`${o.name}.${name}`, [...(attribute as BufferAttribute).array]);
    if (geometry.index) all.set(`${o.name}.index`, [...geometry.index.array]);
  });
  for (const clip of animations) for (const track of clip.tracks) all.set(`${clip.name}.${track.name}`, [...track.times, ...track.values]);
  return all;
}

describe('packModel', () => {
  for (const path of ['characters/arms.glb', 'characters/agile.glb', 'characters/animations.glb', 'world/plants.glb']) {
    it(`gives ${path} back number for number, and smaller`, async () => {
      const plain = read(path);
      const packed = await packModel(plain);
      expect(packed.length).toBeLessThan(plain.length * 0.6);
      const [before, after] = [numbers(await open(plain)), numbers(await open(gunzipSync(packed)))];
      expect(before.size).toBeGreaterThan(0);
      expect([...after.keys()]).toEqual([...before.keys()]);
      for (const [name, values] of before) expect(after.get(name), name).toEqual(values);
    }, 30_000);
  }
});
