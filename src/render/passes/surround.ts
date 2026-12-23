// Half-resolution pass for what the main drawing cannot know: how enclosed each pixel is (contact shading under
// feet, in corners, behind carvings) and how much sunlit dust lies between it and the eye (light shafts).
// r: openness, g: distance from the eye in metres, b: shaft light.
import {
  HalfFloatType, Matrix4, NearestFilter, RGBAFormat, Vector2, Vector3, WebGLRenderTarget,
  type PerspectiveCamera, type Texture, type WebGLRenderer,
} from 'three';
import { ScreenPass } from '../fullscreen';
import type { QualityLevel } from '../quality';
import type { SunRig } from '../sunRig';

const DEPTH_COMMON = /* glsl */`
uniform sampler2D depthMap;
uniform mat4 unproject;
/** View-space position of a screen point, from the depth buffer. */
vec3 viewAt( vec2 uv ) {
	vec4 p = unproject * vec4( vec3( uv, texture( depthMap, uv ).r ) * 2.0 - 1.0, 1.0 );
	return p.xyz / p.w;
}
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
`;

const FRAGMENT = /* glsl */`
#include <packing>
${DEPTH_COMMON}
uniform mat4 toWorld;
uniform vec2 texel;
uniform float focal;
uniform sampler2D sunMap;
uniform mat4 toSun;
uniform vec3 eye;

vec3 normalAt( vec2 uv, vec3 p ) {
	vec3 r = viewAt( uv + vec2( texel.x, 0.0 ) ) - p; vec3 l = p - viewAt( uv - vec2( texel.x, 0.0 ) );
	vec3 u = viewAt( uv + vec2( 0.0, texel.y ) ) - p; vec3 d = p - viewAt( uv - vec2( 0.0, texel.y ) );
	return normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( u.z ) < abs( d.z ) ? u : d ) );
}

/** Horizon-style occlusion: three slices, near samples for contact and far ones for the shape of the space. */
float openness( vec2 uv, vec3 p, float noise ) {
	vec3 n = normalAt( uv, p );
	p += n * 0.004 * - p.z * 0.2;
	float radius = min( 0.3, 1.3 * focal / - p.z );
	float sum = 0.0;
	for ( int s = 0; s < 3; s ++ ) {
		float a = ( float( s ) + noise ) * 1.0471976;
		vec2 dir = vec2( cos( a ), sin( a ) ) * vec2( texel.x / texel.y, 1.0 );
		for ( int side = - 1; side <= 1; side += 2 ) {
			float worst = 0.0;
			for ( int i = 0; i < 5; i ++ ) {
				float t = ( float( i ) + fract( noise * 7.13 + float( s ) * 0.37 ) + 0.15 ) / 5.0;
				vec3 v = viewAt( uv + dir * float( side ) * radius * t * t ) - p;
				float d = length( v );
				worst = max( worst, max( 0.0, dot( n, v ) / d - 0.1 ) * smoothstep( 1.5, 0.2, d ) );
			}
			sum += worst;
		}
	}
	return clamp( 1.0 - sum / 6.0 * 1.35, 0.0, 1.0 );
}

/** Walks the view ray through the sun's shadow map, adding up sunlit dust. */
float shaft( vec3 world, float noise ) {
	vec3 ray = world - eye;
	float dist = length( ray );
	float reach = min( dist, 34.0 );
	ray *= reach / dist;
	float lit = 0.0;
	for ( int i = 0; i < SHAFT_STEPS; i ++ ) {
		vec3 p = eye + ray * ( ( float( i ) + noise ) / float( SHAFT_STEPS ) );
		vec3 c = ( toSun * vec4( p, 1.0 ) ).xyz;
		float dust = exp( - max( 0.0, p.y ) * 0.09 );
		lit += step( c.z - 0.0008, unpackRGBAToDepth( texture( sunMap, c.xy ) ) ) * dust;
	}
	return lit / float( SHAFT_STEPS ) * reach;
}

void main() {
	float noise = ign( gl_FragCoord.xy );
	if ( texture( depthMap, vUv ).r > 0.999999 ) {
		vec3 far = ( toWorld * vec4( viewAt( vUv ), 1.0 ) ).xyz;
		result = vec4( 1.0, 400.0, SHAFT_STEPS > 1 ? shaft( far, noise ) : 0.0, 1.0 );
		return;
	}
	vec3 p = viewAt( vUv );
	result = vec4( openness( vUv, p, noise ), - p.z, SHAFT_STEPS > 1 ? shaft( ( toWorld * vec4( p, 1.0 ) ).xyz, noise ) : 0.0, 1.0 );
}`;

/** 4x4 average that ignores texels at another depth: removes the noise pattern without smearing across edges. */
const BLUR_FRAGMENT = /* glsl */`
uniform sampler2D source;
void main() {
	ivec2 at = ivec2( gl_FragCoord.xy );
	ivec2 last = textureSize( source, 0 ) - 1;
	vec4 centre = texelFetch( source, at, 0 );
	vec2 sum = vec2( 0.0 );
	float weight = 0.0;
	for ( int y = - 2; y <= 2; y ++ ) for ( int x = - 2; x <= 2; x ++ ) {
		vec4 s = texelFetch( source, clamp( at + ivec2( x, y ), ivec2( 0 ), last ), 0 );
		float w = exp( - abs( s.g - centre.g ) / ( 0.03 * centre.g + 0.02 ) );
		sum += s.rb * w;
		weight += w;
	}
	sum /= weight;
	result = vec4( sum.x, centre.g, sum.y, 1.0 );
}`;

const SHAFT_STEPS = 14;

export class SurroundPass {
  private readonly raw = halfTarget();
  private readonly smooth = halfTarget();
  private readonly gather: ScreenPass<ReturnType<typeof gatherUniforms>>;
  private readonly blur = new ScreenPass({ source: { value: null as Texture | null } }, BLUR_FRAGMENT);

  constructor(level: QualityLevel) {
    this.gather = new ScreenPass(gatherUniforms(), FRAGMENT, { SHAFT_STEPS: level.shafts ? SHAFT_STEPS : 0 });
  }

  get texture(): Texture { return this.smooth.texture; }

  resize(w: number, h: number): void {
    for (const t of [this.raw, this.smooth]) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.gather.uniforms.texel.value.set(2 / w, 2 / h);
  }

  render(renderer: WebGLRenderer, depth: Texture, camera: PerspectiveCamera, sun: SunRig): void {
    const u = this.gather.uniforms;
    u.depthMap.value = depth;
    u.unproject.value.copy(camera.projectionMatrixInverse);
    u.toWorld.value.copy(camera.matrixWorld);
    u.focal.value = camera.projectionMatrix.elements[5] / 2;
    u.sunMap.value = sun.near.shadow.map?.texture ?? null;
    u.toSun.value.copy(sun.near.shadow.matrix);
    u.eye.value.setFromMatrixPosition(camera.matrixWorld);
    this.gather.render(renderer, this.raw);
    this.blur.uniforms.source.value = this.raw.texture;
    this.blur.render(renderer, this.smooth);
  }

  dispose(): void {
    this.raw.dispose();
    this.smooth.dispose();
    this.gather.material.dispose();
    this.blur.material.dispose();
  }
}

function gatherUniforms() {
  return {
    depthMap: { value: null as Texture | null }, unproject: { value: new Matrix4() }, toWorld: { value: new Matrix4() },
    texel: { value: new Vector2() }, focal: { value: 1 }, sunMap: { value: null as Texture | null },
    toSun: { value: new Matrix4() }, eye: { value: new Vector3() },
  };
}

function halfTarget(): WebGLRenderTarget {
  return new WebGLRenderTarget(1, 1, {
    type: HalfFloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false,
  });
}
