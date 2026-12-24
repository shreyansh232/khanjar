// The falling water of the courtyard fountain: thin arcs that thicken, break up and speed up on their way down.
import {
  BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3,
} from 'three';
import { sharedUniforms } from '../render/shaderGlobals';
import { WATER_JET_FRAGMENT, WATER_JET_VERTEX } from '../render/shaders/waterJet';
import { noiseTexture } from './surfaces';

/** A thread of water: where it leaves the spout, how fast (m/s), and the height of the water it falls into. */
export interface Jet {
  readonly from: readonly [x: number, y: number, z: number];
  readonly speed: readonly [x: number, y: number, z: number];
  readonly down: number;
}

const GRAVITY = 9.8;
const STEPS = 14;
/** Half its width at the spout and where it lands, m. */
const THIN = 0.007;
const WIDE = 0.032;

/** Jets that rise at `rise` m/s from a spout in the middle, or spill over a rim of `radius`, and land `reach` farther out. */
export function ringOfJets(count: number, centre: readonly [number, number, number], radius: number, reach: number, rise: number, down: number, turn = 0): Jet[] {
  const airborne = (rise + Math.sqrt(rise * rise + 2 * GRAVITY * (centre[1] - down))) / GRAVITY;
  const out = reach / airborne;
  return Array.from({ length: count }, (_, i) => {
    const a = turn + (i / count) * Math.PI * 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    return { from: [centre[0] + cos * radius, centre[1], centre[2] + sin * radius], speed: [cos * out, rise, sin * out], down };
  });
}

/** Every jet in one mesh: each is two ribbons crossed along its path, so that it has a width from every side. */
export function waterJets(jets: readonly Jet[]): Mesh {
  const [at, flow, corners]: [number[], number[], number[]] = [[], [], []];
  jets.forEach((jet, i) => { for (const across of sides(jet)) ribbon(jet, across, (i * 0.618) % 1, at, flow, corners); });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute('aFlow', new BufferAttribute(new Float32Array(flow), 4));
  geometry.setIndex(corners);
  const material = new ShaderMaterial({
    uniforms: { uNoise: { value: noiseTexture() }, uTime: sharedUniforms.uTime },
    vertexShader: WATER_JET_VERTEX, fragmentShader: WATER_JET_FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'world:jets';
  return mesh;
}

/** Two directions across the jet, square to each other. */
function sides({ speed: [x, , z] }: Jet): [Vector3, Vector3] {
  const level = new Vector3(-z, 0, x).normalize();
  return [level, new Vector3(x, 0, z).normalize().addScaledVector(new Vector3(0, 1, 0), 0.4).normalize()];
}

function ribbon({ from, speed, down }: Jet, across: Vector3, seed: number, at: number[], flow: number[], corners: number[]): void {
  const [vx, vy, vz] = speed;
  const airborne = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * (from[1] - down))) / GRAVITY;
  const first = at.length / 3;
  for (let i = 0; i <= STEPS; i++) {
    const share = i / STEPS;
    const t = share * airborne;
    const half = THIN + (WIDE - THIN) * share;
    for (const side of [-1, 1]) {
      const w = side * half;
      at.push(from[0] + vx * t + across.x * w, from[1] + vy * t - 0.5 * GRAVITY * t * t + across.y * w, from[2] + vz * t + across.z * w);
      flow.push(side, t, share, seed);
    }
    if (i < STEPS) {
      const a = first + 2 * i;
      corners.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
}
