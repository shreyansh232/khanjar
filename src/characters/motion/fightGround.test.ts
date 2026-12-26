// The fighting stance and the footwork together, on the people and the clips the game ships.
import { Group, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { CharacterRole } from '../../core/types';
import { buildOf } from '../build';
import { AnimatedCharacter } from '../character';
import { shareSkeleton } from '../rig';
import { type ClipName, pickVariant } from '../variants';
import { BakedClip } from './bakedClip';
import { Pose } from './pose';

// The project has no Node types; as in garments.test.ts, only the test reads from the disk.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

const DT = 1 / 60;
/** A ball of the foot is on the ground within this of its lowest, rising or falling no faster than this (m, m/s). */
const DOWN = 0.012;
const SETTLED = 0.12;
/** Which way he goes in his own frame, and how fast, m/s. */
const WAYS: ReadonlyArray<readonly [string, number, number, number]> = [
  ['waiting', 0, 0, 0], ['to his left', 1, 0, 1.9], ['to his right', -1, 0, 1.9],
  ['closing', 0, 1, 1.4], ['backing', 0, -1, 1.4], ['charging', 0, 1, 2.6],
];

async function load(name: string) {
  const bytes = readFileSync(`public/assets/characters/${name}.glb`);
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new GLTFLoader().parseAsync(data, '');
}

/** Makes men of `role` as the factory does, without their clothes and arms. */
async function maker(role: CharacterRole): Promise<() => { root: Object3D; man: AnimatedCharacter }> {
  const variant = pickVariant(role, 3);
  const [anims, person] = await Promise.all([load('animations'), load(variant.person)]);
  const baked = new Map<ClipName, BakedClip>();
  const clip = (name: ClipName): BakedClip => {
    let b = baked.get(name);
    if (!b) baked.set(name, (b = new BakedClip(anims.animations.find((c) => c.name === name)!, anims.scene)));
    return b;
  };
  const rig = new Group();
  rig.add(cloneSkinned(person.scene));
  rig.scale.setScalar(variant.height / (rig.getObjectByName('Armature')!.userData.height as number));
  const template = new Group().add(rig);
  template.scale.set(variant.girth, 1, variant.girth);
  const standing = new Pose();
  clip('Idle_Loop').sample(0, false, standing);
  const build = buildOf(cloneSkinned(template), anims.scene, standing);
  return () => {
    const root = cloneSkinned(template);
    shareSkeleton(root);
    const man = new AnimatedCharacter(root, { clip, of: (anim) => variant.clips[anim] }, build);
    man.standOn(() => 0);
    man.play('guard');
    return { root, man };
  };
}

interface Picture {
  readonly balls: readonly Vector3[];
  readonly knees: readonly number[];
}

/** Five seconds of a man on guard who sets off `way` at half a second and stops a little before the end. */
function film({ root, man }: { root: Object3D; man: AnimatedCharacter }, [, x, z, speed]: (typeof WAYS)[number]): Picture[] {
  const at = (name: string): Vector3 => root.getObjectByName(name)!.getWorldPosition(new Vector3());
  let pace = 0;
  return Array.from({ length: 300 }, (_, i) => {
    pace = i > 30 && i < 220 ? Math.min(speed, pace + 10 * DT) : Math.max(0, pace - 14 * DT);
    root.position.add(new Vector3(x, 0, z).multiplyScalar(pace * DT));
    man.update(DT);
    root.updateMatrixWorld(true);
    return {
      balls: [at('ball_l'), at('ball_r')],
      knees: ['l', 'r'].map((s) => at(`calf_${s}`).sub(at(`thigh_${s}`)).angleTo(at(`foot_${s}`).sub(at(`calf_${s}`))) * (180 / Math.PI)),
    };
  });
}

/** The furthest a foot drifts while it stays on the ground, m. */
function slide(pictures: readonly Picture[]): number {
  let worst = 0;
  for (const foot of [0, 1]) {
    const lowest = Math.min(...pictures.map((p) => p.balls[foot].y));
    let from: Vector3 | null = null;
    pictures.forEach(({ balls }, i) => {
      const at = balls[foot];
      const down = i > 0 && at.y < lowest + DOWN && Math.abs(at.y - pictures[i - 1].balls[foot].y) < SETTLED * DT;
      from = down ? (from ?? at) : null;
      if (from) worst = Math.max(worst, Math.hypot(at.x - from.x, at.z - from.z));
    });
  }
  return worst;
}

describe.each(['player', 'guard'] as const)('the %s on guard', (role) => {
  let make: Awaited<ReturnType<typeof maker>>;
  beforeAll(async () => {
    make = await maker(role);
  });

  it.each(WAYS)('keeps a planted foot where it is, %s', (...way) => {
    expect(slide(film(make(), way))).toBeLessThan(0.02);
  });

  it('stands with his knees bent', () => {
    const knees = film(make(), WAYS[0]).slice(30).flatMap((p) => p.knees);
    const mean = knees.reduce((sum, knee) => sum + knee, 0) / knees.length;
    expect(mean).toBeGreaterThan(40);
    expect(mean).toBeLessThan(55);
  });
});
