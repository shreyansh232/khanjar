// Turns the linear picture into the one on screen, as a darkroom would: contact shading and dust go on, then
// exposure, a film-like tone curve and a restrained grade; then edges are smoothed and fine detail sharpened.
import { LinearFilter, Vector2, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { ScreenPass } from '../fullscreen';

const DEVELOP = /* glsl */`
uniform sampler2D scene;
uniform sampler2D surround;
uniform sampler2D bloom;
uniform float hasSurround;
uniform float exposure;

/** The half-size pass read back at full size, using only the texels at this pixel's own depth. */
vec2 surroundAt( float ownDepth ) {
	vec2 size = vec2( textureSize( surround, 0 ) );
	vec2 at = vUv * size - 0.5;
	ivec2 base = ivec2( floor( at ) );
	vec2 f = fract( at );
	vec2 sum = vec2( 0.0 );
	float weight = 0.0;
	for ( int i = 0; i < 4; i ++ ) {
		ivec2 o = ivec2( i & 1, i >> 1 );
		vec4 s = texelFetch( surround, clamp( base + o, ivec2( 0 ), ivec2( size ) - 1 ), 0 );
		vec2 b = mix( 1.0 - f, f, vec2( o ) );
		float w = b.x * b.y * ( 0.02 + 1.0 / ( 1.0 + 40.0 * abs( s.g - ownDepth ) / ownDepth ) );
		sum += s.rb * w;
		weight += w;
	}
	return sum / weight;
}

uniform sampler2D depthMap;
uniform vec2 nearFar;
float distanceAt( vec2 uv ) {
	float z = texture( depthMap, uv ).r * 2.0 - 1.0;
	return 2.0 * nearFar.x * nearFar.y / ( nearFar.y + nearFar.x - z * ( nearFar.y - nearFar.x ) );
}

/** AgX tone curve (after Troy Sobotka's transform): bright colours fade to white as film does, never to neon. */
vec3 filmCurve( vec3 c ) {
	const mat3 IN = mat3( 0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772,
		0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104 );
	const mat3 OUT = mat3( 1.19687900512017, - 0.0528968517574562, - 0.0529716355144438, - 0.0980208811401368, 1.15190312990417,
		- 0.0980434501171241, - 0.0990297440797205, - 0.0989611768448433, 1.15107367264116 );
	c = IN * c;
	c = clamp( ( log2( max( c, 1e-10 ) ) + 12.47393 ) / 16.5, 0.0, 1.0 );
	vec3 x2 = c * c; vec3 x4 = x2 * x2;
	c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
	// The look: more contrast through the middle, colour kept honest.
	float luma = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c = pow( max( c, 0.0 ), vec3( 1.22 ) ) * 1.06;
	c = mix( vec3( pow( luma, 1.22 ) * 1.06 ), c, 1.06 );
	return clamp( OUT * c, 0.0, 1.0 );
}

void main() {
	vec4 s = texture( scene, vUv );
	vec3 c = s.rgb;
	if ( hasSurround > 0.5 ) {
		vec2 around = surroundAt( distanceAt( vUv ) );
		c *= mix( 1.0, around.x, clamp( s.a * 0.9 + 0.1, 0.0, 1.0 ) );
		c += vec3( 1.0, 0.76, 0.5 ) * around.y * 0.0036;
	}
	c += texture( bloom, vUv ).rgb * 0.055;
	c = filmCurve( c * exposure );
	// Grade in display space. Open shade by day is bright to the eye, which opens up for it: lift the lower tones by
	// a share of themselves, so black stays black and a figure still stands out from the wall behind him.
	float luma = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c *= 1.0 + 0.55 * ( 1.0 - smoothstep( 0.04, 0.46, luma ) );
	luma = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c += ( 1.0 - smoothstep( 0.0, 0.45, luma ) ) * vec3( - 0.004, 0.002, 0.010 );
	c *= mix( vec3( 1.0 ), vec3( 1.02, 1.0, 0.965 ), smoothstep( 0.35, 0.9, luma ) );
	vec2 v = ( vUv - 0.5 ) * vec2( 1.0, 0.8 );
	c *= 1.0 - 0.55 * dot( v, v );
	result = vec4( c, dot( c, vec3( 0.299, 0.587, 0.114 ) ) );
}`;

const FINISH = /* glsl */`
uniform sampler2D source;
uniform vec2 texel;
uniform float sharpness;

vec4 at( float x, float y ) { return textureLod( source, vUv + vec2( x, y ) * texel, 0.0 ); }

/** Short-edge antialiasing (after Lottes): blends along the edge direction found from brightness. */
vec3 smoothEdges( vec4 m, vec4 nw, vec4 ne, vec4 sw, vec4 se ) {
	float lo = min( m.a, min( min( nw.a, ne.a ), min( sw.a, se.a ) ) );
	float hi = max( m.a, max( max( nw.a, ne.a ), max( sw.a, se.a ) ) );
	if ( hi - lo < max( 0.035, hi * 0.11 ) ) return m.rgb;
	vec2 dir = vec2( - ( ( nw.a + ne.a ) - ( sw.a + se.a ) ), ( nw.a + sw.a ) - ( ne.a + se.a ) );
	float shrink = 1.0 / ( min( abs( dir.x ), abs( dir.y ) ) + max( ( nw.a + ne.a + sw.a + se.a ) * 0.03125, 0.0078 ) );
	dir = clamp( dir * shrink, - 8.0, 8.0 );
	vec4 a = 0.5 * ( at( dir.x * - 0.1667, dir.y * - 0.1667 ) + at( dir.x * 0.1667, dir.y * 0.1667 ) );
	vec4 b = a * 0.5 + 0.25 * ( at( dir.x * - 0.5, dir.y * - 0.5 ) + at( dir.x * 0.5, dir.y * 0.5 ) );
	return b.a < lo || b.a > hi ? a.rgb : b.rgb;
}

void main() {
	vec4 m = at( 0.0, 0.0 );
	vec4 nw = at( - 1.0, 1.0 ); vec4 ne = at( 1.0, 1.0 ); vec4 sw = at( - 1.0, - 1.0 ); vec4 se = at( 1.0, - 1.0 );
	vec3 c = smoothEdges( m, nw, ne, sw, se );
	// Sharpen less where contrast is already high, so edges never ring.
	vec3 n = at( 0.0, 1.0 ).rgb; vec3 s = at( 0.0, - 1.0 ).rgb; vec3 e = at( 1.0, 0.0 ).rgb; vec3 w = at( - 1.0, 0.0 ).rgb;
	vec3 lo = min( c, min( min( n, s ), min( e, w ) ) );
	vec3 hi = max( c, max( max( n, s ), max( e, w ) ) );
	vec3 amount = sqrt( clamp( min( lo, 1.0 - hi ) / max( hi, 1e-3 ), 0.0, 1.0 ) ) * - 0.14 * sharpness;
	c = clamp( ( c + ( n + s + e + w ) * amount ) / ( 1.0 + 4.0 * amount ), 0.0, 1.0 );
	float grain = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5;
	result = vec4( c + grain / 255.0, 1.0 );
}`;

export interface DevelopInput {
  scene: Texture;
  depth: Texture;
  surround: Texture | null;
  bloom: Texture;
  near: number;
  far: number;
}

export class DevelopPass {
  exposure = 1;
  private readonly developed = new WebGLRenderTarget(1, 1, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  private readonly develop = new ScreenPass({
    scene: { value: null as Texture | null }, surround: { value: null as Texture | null }, bloom: { value: null as Texture | null },
    depthMap: { value: null as Texture | null }, hasSurround: { value: 0 }, exposure: { value: 1 }, nearFar: { value: new Vector2() },
  }, DEVELOP);
  private readonly finish = new ScreenPass({
    source: { value: this.developed.texture }, texel: { value: new Vector2() }, sharpness: { value: 0.75 },
  }, FINISH);

  resize(w: number, h: number): void {
    this.developed.setSize(w, h);
    this.finish.uniforms.texel.value.set(1 / w, 1 / h);
  }

  render(renderer: WebGLRenderer, input: DevelopInput): void {
    const u = this.develop.uniforms;
    u.scene.value = input.scene;
    u.depthMap.value = input.depth;
    u.surround.value = input.surround;
    u.hasSurround.value = input.surround ? 1 : 0;
    u.bloom.value = input.bloom;
    u.exposure.value = this.exposure;
    u.nearFar.value.set(input.near, input.far);
    this.develop.render(renderer, this.developed);
    this.finish.render(renderer, null);
  }
}
