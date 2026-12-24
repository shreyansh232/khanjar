// Open fire wherever the fort burns something: torches, braziers and cook fires. One mesh draws every flame, puff of
// smoke and ember in place.
import {
  CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial,
} from 'three';
import { sharedUniforms } from '../render/shaderGlobals';
import { FIRE_FRAGMENT, FIRE_VERTEX } from '../render/shaders/flame';
import { noiseTexture } from './surfaces';

export interface Flame {
  readonly at: readonly [x: number, y: number, z: number];
  /** Height of the flame (m). */
  readonly height: number;
  /** Damp wood: smoke rises from it. */
  readonly smokes: boolean;
  /** Shut in a stove: only its smoke is seen. */
  readonly covered?: boolean;
}

const [FLAME, SMOKE, EMBER] = [0, 1, 2];
/** Tongues to a fire, and what a smoking one gives off. */
const TONGUES = 2;
const PUFFS = 9;
const EMBERS = 7;
/** A flame no higher than this (m) burns on a wick, and oil throws no sparks. */
const OIL = 0.15;

export function flameMesh(flames: readonly Flame[]): Mesh {
  const sites: number[] = [];
  const kinds: number[] = [];
  const add = ({ at, height }: Flame, kind: number, count: number, spread: number): void => {
    for (let i = 0; i < count; i++) {
      const seed = (Math.abs(at[0] * 12.9 + at[2] * 78.2) + i * 0.618) % 1;
      const turn = seed * 40;
      sites.push(at[0] + Math.sin(turn) * spread, at[1], at[2] + Math.cos(turn) * spread, height * (kind === FLAME ? 1 - i * 0.28 : 1));
      kinds.push(kind, seed);
    }
  };
  for (const f of flames) {
    if (f.smokes) add(f, SMOKE, PUFFS, f.height * 0.1);
    if (f.covered) continue;
    add(f, FLAME, TONGUES, f.height * 0.12);
    if (f.height > OIL) add(f, EMBER, f.smokes ? EMBERS : 2, f.height * 0.1);
  }
  const quad = new PlaneGeometry(2, 2);
  const geometry = new InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.getAttribute('position'));
  geometry.setAttribute('aSite', new InstancedBufferAttribute(new Float32Array(sites), 4));
  geometry.setAttribute('aKind', new InstancedBufferAttribute(new Float32Array(kinds), 2));
  const material = new ShaderMaterial({
    uniforms: { uNoise: { value: noiseTexture() }, uTime: sharedUniforms.uTime },
    vertexShader: FIRE_VERTEX, fragmentShader: FIRE_FRAGMENT, transparent: true, depthWrite: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'world:fire';
  mesh.frustumCulled = false;
  return mesh;
}
