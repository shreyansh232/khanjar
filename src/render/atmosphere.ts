// Late afternoon over Agra: a photographed sky (Poly Haven, CC0) on a dome, blended at the horizon into the same dusty
// haze the world fades into, with the sun's glow added where our sun stands.
import { BackSide, FogExp2, Mesh, RepeatWrapping, ShaderMaterial, SphereGeometry, type Scene, type Texture } from 'three';
import { NEED } from '../loading/line';
import { arrived, picture } from '../loading/pictures';
import { HAZE_COMMON } from './shaders/haze';
import type { StillWorld } from './stillLight';
import { SunRig } from './sunRig';

export const SKY_NAME = 'sky';
/** A light by this name points from the sun to its target; the scenes' camera asks it where the sun stands. */
export const SUN_NAME = 'sun';
/** Haze per metre at street level, once it has set in (see khHazeAmount). */
const HAZE_DENSITY = 0.0024;
/** Turn of the panorama that brings its bright quarter round to our sun. */
const SKY_TURN = 0;
/** The panorama is stored log-encoded (tools: see public/assets/world/ATTRIBUTION.md): value = log2(1 + 8x) / LOG_MAX. */
const LOG_MAX = 7.0;
/** Lowest elevation in the panorama, as a fraction of the half-sphere below the horizon. */
const BELOW = 1 / 16;

const DOME_VERTEX = /* glsl */`
varying vec3 vRay;
void main() {
	vRay = ( modelMatrix * vec4( position, 0.0 ) ).xyz;
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
	gl_Position.z = gl_Position.w;
}`;

const DOME_FRAGMENT = /* glsl */`
uniform sampler2D sky;
uniform float turn;
uniform float discStrength;
varying vec3 vRay;
#include <common>
${HAZE_COMMON}
void main() {
	vec3 ray = normalize( vRay );
	float azimuth = atan( ray.z, ray.x ) - atan( KH_SUN.z, KH_SUN.x );
	float elevation = asin( clamp( ray.y, - 1.0, 1.0 ) ) / PI2 * 4.0; // -1..1
	float v = ( max( elevation, - ${BELOW.toFixed(5)} ) + ${BELOW.toFixed(5)} ) / ( 1.0 + ${BELOW.toFixed(5)} );
	vec2 uv = vec2( azimuth / PI2 + 0.5 + turn, v );
	// The seam at the wrap would pick a tiny mip level, so take gradients from an unwrapped coordinate.
	vec2 wide = vec2( fract( uv.x + 0.5 ) - 0.5, uv.y );
	vec2 dx = dFdx( uv ); vec2 dy = dFdy( uv );
	if ( abs( dx.x ) > 0.5 || abs( dy.x ) > 0.5 ) { dx = dFdx( wide ); dy = dFdy( wide ); }
	vec3 coded = textureGrad( sky, uv, dx, dy ).rgb;
	vec3 light = ( exp2( coded * ${LOG_MAX.toFixed(1)} ) - 1.0 ) / 8.0;
	light *= vec3( 1.0, 0.94, 0.88 );
	float toSun = max( 0.0, dot( ray, KH_SUN ) );
	light += vec3( 1.0, 0.72, 0.42 ) * ( 0.35 * pow( toSun, 24.0 ) + 1.6 * pow( toSun, 400.0 ) );
	light += vec3( 1.0, 0.86, 0.66 ) * discStrength * smoothstep( 0.99985, 0.99994, toSun );
	float haze = exp( - max( ray.y, 0.0 ) * 9.0 );
	light = mix( light, khHazeColor( ray ), haze * 0.9 );
	gl_FragColor = vec4( light, 0.0 );
}`;

function domeMaterial(sky: Texture, discStrength: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { sky: { value: sky }, turn: { value: SKY_TURN }, discStrength: { value: discStrength } },
    vertexShader: DOME_VERTEX,
    fragmentShader: DOME_FRAGMENT,
    side: BackSide,
    depthWrite: false,
    fog: false,
  });
}

export interface Atmosphere {
  still?: StillWorld;
  readonly sun: SunRig;
  readonly dome: Mesh;
  /** The same sky without the sun's disc, for baking the environment map (the sun itself is a light). */
  readonly domeForLight: Mesh;
}

export async function addAtmosphere(scene: Scene): Promise<Atmosphere> {
  const sky = picture('world/sky_4k.webp', { need: NEED.opening });
  sky.wrapS = RepeatWrapping;
  await arrived(sky); // the light of the whole world is made from it
  const geometry = new SphereGeometry(300, 48, 32);
  const dome = new Mesh(geometry, domeMaterial(sky, 60));
  dome.name = SKY_NAME;
  dome.frustumCulled = false;
  dome.renderOrder = 1000; // after the opaque world, so hidden sky costs nothing
  scene.add(dome);
  scene.fog = new FogExp2(0xffffff, HAZE_DENSITY);
  const sun = new SunRig(scene);
  sun.moving.name = SUN_NAME;
  const atmosphere: Atmosphere = { sun, dome, domeForLight: new Mesh(geometry, domeMaterial(sky, 0)) };
  scene.userData.atmosphere = atmosphere;
  return atmosphere;
}

/** The atmosphere `addAtmosphere` left on the scene, once the world has been built. */
export function atmosphereOf(scene: Scene): Atmosphere | undefined {
  return scene.userData.atmosphere as Atmosphere | undefined;
}
