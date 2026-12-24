import type { BufferAttribute, SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { PERSON_IDS, type PersonId } from './variants';

/** Points nearer than this in the cut of the cloth, m, belong to one fold or to two that touch. */
const TOUCHING = 0.04;

// The project has no Node types, and nothing but this file reads from the disk.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

async function garmentOf(id: PersonId): Promise<SkinnedMesh> {
  const bytes = readFileSync(`public/assets/characters/${id}.glb`);
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return (await new GLTFLoader().parseAsync(data, '')).scene.getObjectByName('garment') as SkinnedMesh;
}

/** How much of point `i` hangs on each group of bones; `groupOf` names a bone's group, or null for a bone of no interest. */
function hold(mesh: SkinnedMesh, i: number, groupOf: (bone: string) => string | null): Map<string, number> {
  const [bones, weights] = [mesh.geometry.getAttribute('skinIndex'), mesh.geometry.getAttribute('skinWeight')];
  const held = new Map<string, number>();
  for (let k = 0; k < 4; k++) {
    const group = groupOf(mesh.skeleton.bones[bones.getComponent(i, k)].name);
    if (group) held.set(group, (held.get(group) ?? 0) + weights.getComponent(i, k));
  }
  return held;
}

const arm = (bone: string): string | null => (/arm|hand|thumb|index|middle|ring|pinky/i.test(bone) ? 'arm' : null);
const panel = (bone: string): string | null => /^skirt\d+/.exec(bone)?.[0] ?? null;

/** The largest share by which two touching points of a skirt hang on different panels, and where that is. */
function worstTear(mesh: SkinnedMesh): { share: number; at: number[] } {
  const at = mesh.geometry.getAttribute('position') as BufferAttribute;
  const corners = mesh.geometry.getIndex()!.array;
  const held = Array.from({ length: at.count }, (_, i) => hold(mesh, i, panel));
  let worst = { share: 0, at: [0, 0, 0] };
  for (let c = 0; c < corners.length; c++) {
    const [a, b] = [corners[c], corners[c % 3 === 2 ? c - 2 : c + 1]];
    if (Math.hypot(at.getX(a) - at.getX(b), at.getY(a) - at.getY(b), at.getZ(a) - at.getZ(b)) > TOUCHING) continue;
    let share = 0;
    for (const p of new Set([...held[a].keys(), ...held[b].keys()])) share = Math.max(share, Math.abs((held[a].get(p) ?? 0) - (held[b].get(p) ?? 0)));
    if (share > worst.share) worst = { share, at: [at.getX(a), at.getY(a), at.getZ(a)] };
  }
  return worst;
}

describe.each(PERSON_IDS)('the clothes of %s', (id) => {
  it('do not hang on an arm below the hips, or a swinging hand would pull them along', async () => {
    const mesh = await garmentOf(id);
    const thigh = mesh.skeleton.bones.findIndex((b) => b.name === 'thigh_l');
    const hips = mesh.skeleton.boneInverses[thigh].clone().invert().elements[13];
    const at = mesh.geometry.getAttribute('position');
    const pulled = Array.from({ length: at.count }, (_, i) => i).filter((i) => at.getY(i) < hips && (hold(mesh, i, arm).get('arm') ?? 0) > 0.05);
    expect(pulled.map((i) => [at.getX(i), at.getY(i), at.getZ(i)])).toEqual([]);
  });

  it('keep folds that touch on the same panels, or the skirt breaks into shards as soon as the panels swing apart', async () => {
    const { share, at } = worstTear(await garmentOf(id));
    expect(share, `at ${at.map((x) => x.toFixed(2)).join(', ')}`).toBeLessThan(0.5);
  });
});
