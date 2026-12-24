// Birds over the roofs: pigeons wheeling in flocks above their lofts, kites gliding high over the fort and the markets.
// One draw for all of them, and nothing for the script to do: each keeps to a circle that the shader works out by the clock.
import { DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type Vector3Tuple } from 'three';
import { sharedUniforms } from '../../render/shaderGlobals';
import { createRng, range, type Rng } from '../rand';

interface Flock {
  readonly over: Vector3Tuple;
  readonly count: number;
  /** Of the circle they fly, m. */
  readonly radius: number;
  readonly kind: 'pigeon' | 'kite';
}

const FLOCKS: readonly Flock[] = [
  { over: [-22, 17, -80], count: 11, radius: 13, kind: 'pigeon' },
  { over: [52, 18, 60], count: 9, radius: 12, kind: 'pigeon' },
  { over: [-88, 24, 88], count: 12, radius: 17, kind: 'pigeon' },
  { over: [-108, 46, -10], count: 3, radius: 30, kind: 'kite' },
  { over: [-104, 38, -84], count: 2, radius: 22, kind: 'kite' },
  { over: [-10, 42, 20], count: 2, radius: 34, kind: 'kite' },
];

/** Wings, tail and body of a bird one unit from wing tip to body, flying along +z: x, y, z of each corner. */
const BIRD = [
  // Both halves of each wing: broad at the body, swept back to the tip.
  0, 0, 0.24, 0.55, 0, 0.2, 0, 0, -0.2, 0.55, 0, 0.2, 0.55, 0, -0.16, 0, 0, -0.2, 0.55, 0, 0.2, 1, 0, -0.08, 0.55, 0, -0.16,
  0, 0, 0.24, 0, 0, -0.2, -0.55, 0, 0.2, -0.55, 0, 0.2, 0, 0, -0.2, -0.55, 0, -0.16, -0.55, 0, 0.2, -0.55, 0, -0.16, -1, 0, -0.08,
  // Head to tail, and the fan of the tail.
  -0.08, 0, 0, 0, 0.03, 0.46, 0.08, 0, 0, 0, 0, -0.1, 0.17, 0, -0.56, -0.17, 0, -0.56,
];

const VERTEX = /* glsl */`
uniform float uTime;
/** xyz: middle of its circle, w: radius. */
attribute vec4 aRound;
/** x: where on it, y: turns a second (radians), z: length of a wing (m), w: 0 pigeon, 1 kite. */
attribute vec4 aBird;
varying vec3 vTint;
void main() {
	float t = aBird.x + uTime * aBird.y;
	float own = aBird.x * 7.0;
	vec3 at = aRound.xyz + aRound.w * vec3( cos( t ), 0.0, sin( t ) );
	at.y += 1.6 * sin( t * 1.7 + own ) + 0.5 * sin( uTime * 0.9 + own * 3.0 );
	vec3 ahead = sign( aBird.y ) * vec3( - sin( t ), 0.0, cos( t ) );
	vec3 inward = vec3( - cos( t ), 0.0, - sin( t ) );
	// A pigeon claps its wings in bursts and glides between them; a kite only tilts.
	float burst = smoothstep( - 0.2, 0.3, sin( uTime * 0.8 + own ) );
	float lift = mix( 0.16 + burst * 0.75 * sin( uTime * 21.0 + own * 5.0 ), 0.17 + 0.05 * sin( uTime * 1.3 + own ), aBird.w );
	vec3 up = normalize( vec3( 0.0, 1.0, 0.0 ) + inward * mix( 0.35, 0.5, aBird.w ) );
	vec3 side = normalize( cross( up, ahead ) );
	vec3 corner = position * aBird.z;
	corner.y += abs( corner.x ) * lift;
	gl_Position = projectionMatrix * viewMatrix * vec4( at + side * corner.x + up * corner.y + ahead * corner.z, 1.0 );
	vTint = mix( mix( vec3( 0.16, 0.17, 0.2 ), vec3( 0.62, 0.6, 0.56 ), step( 0.6, fract( own * 1.7 ) ) ), vec3( 0.1, 0.066, 0.04 ), aBird.w ) * ( 1.0 - 0.35 * abs( position.x ) );
}`;

const FRAGMENT = /* glsl */`
varying vec3 vTint;
void main() {
	gl_FragColor = vec4( vTint, 1.0 );
}`;

export function birds(): Mesh {
  const rng = createRng(1656);
  const [rounds, each]: [number[], number[]] = [[], []];
  for (const flock of FLOCKS) for (let i = 0; i < flock.count; i++) addBird(flock, i, rng, rounds, each);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(BIRD, 3));
  geometry.setAttribute('aRound', new InstancedBufferAttribute(new Float32Array(rounds), 4));
  geometry.setAttribute('aBird', new InstancedBufferAttribute(new Float32Array(each), 4));
  const mesh = new Mesh(geometry, new ShaderMaterial({ uniforms: { uTime: sharedUniforms.uTime }, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide }));
  mesh.name = 'world:birds';
  mesh.frustumCulled = false;
  return mesh;
}

/** Pigeons keep together, a few metres apart; kites spread round the whole circle. */
function addBird({ over: [x, y, z], count, radius, kind }: Flock, i: number, rng: Rng, rounds: number[], each: number[]): void {
  const pigeon = kind === 'pigeon';
  const apart = pigeon ? 2.2 : 6;
  rounds.push(x + range(rng, -apart, apart), y + range(rng, -apart, apart) * 0.5, z + range(rng, -apart, apart), radius * range(rng, 0.9, 1.12));
  each.push(pigeon ? i * 0.09 + range(rng, 0, 0.12) : (i / count) * Math.PI * 2 + range(rng, 0, 0.8), pigeon ? 0.62 : 0.2, pigeon ? 0.3 : 0.72, pigeon ? 0 : 1);
}
