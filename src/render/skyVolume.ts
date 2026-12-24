// How much sky every cubic metre of the world can see, worked out on the graphics card at load: the world's depth is
// drawn from a few dozen directions across the sky, and each cell counts the directions that reach it.
import {
  CustomBlending, Data3DTexture, DepthTexture, DoubleSide, HalfFloatType, LinearFilter, Matrix4, MeshBasicMaterial, OneFactor,
  OrthographicCamera, Scene, UnsignedByteType, UnsignedIntType, Vector3, WebGL3DRenderTarget, WebGLRenderTarget,
  type Object3D, type Texture, type WebGLRenderer,
} from 'three';
import type { BounceVolume } from './bounce.worker';
import { ScreenPass } from './fullscreen';
import { sharedUniforms } from './shaderGlobals';

const DIRECTIONS = 48;
const DEPTH_SIZE = 1024;
/** Lowest direction sampled, as the sine of its elevation. */
const LOWEST = 0.08;
/** Finest cell across the ground (m), and the most cells along one side. */
const CELL = 1;
const MAX_CELLS = 640;

const CELL_COMMON = /* glsl */`
uniform vec3 volumeMin;
uniform vec3 volumeSize;
uniform float layer;
vec3 cellCentre() { return volumeMin + vec3( vUv.x * volumeSize.x, layer + 0.5, vUv.y * volumeSize.z ); }
`;

const COUNT_FRAGMENT = /* glsl */`
uniform sampler2D depthMap;
uniform mat4 toMap;
uniform vec3 direction;
const float DEPTH_BIAS = 0.0006;
${CELL_COMMON}
void main() {
	vec3 p = ( toMap * vec4( cellCentre(), 1.0 ) ).xyz * 0.5 + 0.5;
	float open = 0.0;
	vec2 texel = vec2( 1.2 / ${DEPTH_SIZE}.0 );
	for ( int i = 0; i < 4; i ++ ) {
		vec2 o = ( vec2( i & 1, i >> 1 ) - 0.5 ) * texel;
		open += step( p.z - DEPTH_BIAS, texture( depthMap, p.xy + o ).r ) * 0.25;
	}
	result = vec4( direction * open, open );
}`;

/** Turns the counts into a mean and a lean, and fills cells inside walls from the open ones beside them. */
const SETTLE_FRAGMENT = /* glsl */`
uniform highp sampler3D counts;
uniform highp sampler3D solid;
uniform vec3 meanDirection;
${CELL_COMMON}
void main() {
	ivec3 cells = textureSize( counts, 0 );
	ivec3 at = ivec3( ivec2( gl_FragCoord.xy ), int( layer ) );
	vec4 sum = vec4( 0.0 );
	float weight = 0.0;
	for ( int z = - 1; z <= 1; z ++ ) for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
		ivec3 c = clamp( at + ivec3( x, y, z ), ivec3( 0 ), cells - 1 );
		bool own = x == 0 && y == 0 && z == 0;
		float w = texture( solid, ( vec3( c ) + 0.5 ) / vec3( cells ) ).a < 0.5 ? 0.0001 : own ? 1.0 : 0.02;
		sum += texelFetch( counts, c, 0 ) * w;
		weight += w;
	}
	sum /= weight * ${DIRECTIONS}.0;
	result = vec4( ( sum.rgb - sum.a * meanDirection ) * 1.8, sum.a );
}`;

type VolumeUniforms = { volumeMin: { value: Vector3 }; volumeSize: { value: Vector3 } };

/** Bakes the volume for `world` and hands it, with the bounced light, to every material. May pause at every yield, if nothing else is drawn meanwhile, and wait for what it yields. */
export function* bakeSkyVolume(renderer: WebGLRenderer, world: Object3D, light: BounceVolume): Generator<unknown> {
  const { cells, size, min } = light.spec;
  const volume: VolumeUniforms = {
    volumeMin: { value: new Vector3(...min) },
    volumeSize: { value: new Vector3(cells[0] * size[0], cells[1] * size[1], cells[2] * size[2]) },
  };
  const { x, y: layers, z } = volume.volumeSize.value;
  const cell = Math.max(CELL, x / MAX_CELLS, z / MAX_CELLS);
  const across: [number, number, number] = [Math.ceil(x / cell), Math.ceil(z / cell), layers];
  const bounce = bounceTexture(light);
  const directions = skyDirections();
  const counts = volumeTarget(...across);
  yield* countOpenDirections(renderer, world, directions, counts, volume);
  const settled = volumeTarget(...across);
  const mean = directions.reduce((sum, d) => sum.add(d), new Vector3()).divideScalar(directions.length);
  const layer = { value: 0 };
  const settle = new ScreenPass({
    counts: { value: counts.texture }, solid: { value: bounce }, meanDirection: { value: mean }, ...volume, layer,
  }, SETTLE_FRAGMENT);
  yield settle.compile(renderer);
  for (layer.value = 0; layer.value < layers; layer.value++) settle.render(renderer, settled as unknown as WebGLRenderTarget, layer.value);
  renderer.setRenderTarget(null);
  counts.dispose();
  settle.material.dispose();
  sharedUniforms.uSkyVolume.value = settled.texture as Data3DTexture;
  sharedUniforms.uBounceVolume.value = bounce;
  sharedUniforms.uBounceScale.value = light.scale;
  sharedUniforms.uVolumeMin.value.copy(volume.volumeMin.value);
  sharedUniforms.uVolumeSize.value.copy(volume.volumeSize.value);
}

function* countOpenDirections(
  renderer: WebGLRenderer, world: Object3D, directions: Vector3[], counts: WebGL3DRenderTarget, volume: VolumeUniforms,
): Generator<unknown> {
  const map = new WebGLRenderTarget(DEPTH_SIZE, DEPTH_SIZE, { depthTexture: new DepthTexture(DEPTH_SIZE, DEPTH_SIZE, UnsignedIntType) });
  const scene = new Scene();
  scene.children.push(world); // borrowed, not re-parented
  const silhouette = new MeshBasicMaterial({ side: DoubleSide, colorWrite: false });
  scene.overrideMaterial = silhouette;
  const reach = volume.volumeSize.value.length() / 2 + 4;
  const camera = new OrthographicCamera(-reach, reach, reach, -reach, 1, reach * 2.4);
  const centre = volume.volumeMin.value.clone().addScaledVector(volume.volumeSize.value, 0.5);
  const layer = { value: 0 };
  const uniforms = {
    depthMap: { value: map.depthTexture as Texture }, toMap: { value: new Matrix4() }, direction: { value: new Vector3() }, ...volume, layer,
  };
  const count = new ScreenPass(uniforms, COUNT_FRAGMENT);
  yield count.compile(renderer);
  Object.assign(count.material, { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, transparent: true });
  const autoClear = renderer.autoClear;
  for (const [i, direction] of directions.entries()) {
    camera.position.copy(centre).addScaledVector(direction, reach * 1.2);
    camera.lookAt(centre);
    camera.updateMatrixWorld();
    renderer.setRenderTarget(map);
    renderer.autoClear = true;
    renderer.render(scene, camera);
    renderer.autoClear = i === 0; // the first direction clears the counts, the rest add to them
    uniforms.toMap.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    uniforms.direction.value.copy(direction);
    for (layer.value = 0; layer.value < volume.volumeSize.value.y; layer.value++) {
      count.render(renderer, counts as unknown as WebGLRenderTarget, layer.value);
    }
    renderer.autoClear = autoClear;
    yield;
  }
  scene.children.length = 0;
  silhouette.dispose();
  count.material.dispose();
  map.dispose();
}

/** Evenly spread directions over the upper half of the sky. */
function skyDirections(): Vector3[] {
  return Array.from({ length: DIRECTIONS }, (_, i) => {
    const y = LOWEST + (1 - LOWEST) * ((i + 0.5) / DIRECTIONS);
    const r = Math.sqrt(1 - y * y);
    const a = i * Math.PI * (3 - Math.sqrt(5));
    return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  });
}

function volumeTarget(w: number, h: number, layers: number): WebGL3DRenderTarget {
  const target = new WebGL3DRenderTarget(w, h, layers, { depthBuffer: false });
  // Three makes the 3D texture itself and does not pass it any options. Left at bytes, the counts stop at one direction
  // out of forty-eight and the whole world reads as if it saw no sky.
  Object.assign(target.texture, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
  return target;
}

function bounceTexture({ spec, data }: BounceVolume): Data3DTexture {
  const texture = new Data3DTexture(data, spec.cells[0], spec.cells[2], spec.cells[1]);
  texture.type = UnsignedByteType;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
