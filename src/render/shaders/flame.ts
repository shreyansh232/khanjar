// GLSL for open fire: tongues of flame that always face the camera, the smoke above them and the sparks they throw.

export const FIRE_VERTEX = /* glsl */`
uniform float uTime;
/** xyz: where, w: height (m). */
attribute vec4 aSite;
/** x: kind (0 flame, 1 smoke, 2 ember), y: seed 0..1. */
attribute vec2 aKind;
varying vec2 vAt;
varying float vKind;
varying float vSeed;
varying float vAge;
varying float vFlicker;
void main() {
	vAt = position.xy;
	vKind = aKind.x;
	vSeed = aKind.y;
	float h = aSite.w;
	vec3 centre = aSite.xyz;
	vec2 size;
	vAge = 0.0;
	vFlicker = 0.86 + 0.14 * sin( uTime * 11.0 + aKind.y * 40.0 ) * sin( uTime * 7.3 + aKind.y * 17.0 );
	if ( vKind < 0.5 ) {
		size = vec2( 0.62, 0.62 * vFlicker ) * h;
		centre.y += h * 0.5;
	} else {
		float pace = vKind < 1.5 ? 0.16 : 0.55;
		vAge = fract( uTime * pace * ( 0.8 + 0.4 * aKind.y ) + aKind.y * 7.0 );
		float turn = aKind.y * 40.0 + vAge * 3.0;
		vec2 drift = vec2( 0.55, 0.25 ) * vAge * vAge + 0.12 * vec2( sin( turn ), cos( turn * 1.3 ) ) * vAge;
		centre += vKind < 1.5 ? vec3( drift.x, 0.9 + 3.6 * vAge, drift.y ) * h * 1.6 : vec3( drift.x, 0.4 + 2.6 * vAge, drift.y ) * h;
		size = vKind < 1.5 ? vec2( ( 0.22 + 0.85 * vAge ) * h ) : vec2( 0.010 );
	}
	vec4 eye = viewMatrix * vec4( centre, 1.0 );
	// Flames stand upright whatever the camera's pitch; smoke and sparks have no up.
	vec3 up = vKind < 0.5 ? normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) : vec3( 0.0, 1.0, 0.0 );
	eye.xyz += normalize( vec3( up.y, - up.x, 0.0 ) ) * position.x * size.x + up * position.y * size.y;
	gl_Position = projectionMatrix * eye;
}`;

export const FIRE_FRAGMENT = /* glsl */`
uniform sampler2D uNoise;
uniform float uTime;
varying vec2 vAt;
varying float vKind;
varying float vSeed;
varying float vAge;
varying float vFlicker;
void main() {
	if ( vKind < 0.5 ) {
		float y = vAt.y * 0.5 + 0.5;
		vec2 rise = vec2( vSeed * 3.1, vSeed * 5.7 - uTime * 0.42 );
		float wave = texture2D( uNoise, vec2( vAt.x * 0.05, y * 0.12 ) + rise ).r - 0.5;
		float lick = texture2D( uNoise, vec2( vAt.x * 0.16, y * 0.20 ) + rise * 1.9 ).g;
		float x = abs( vAt.x + wave * y * 1.9 );
		float wide = 0.52 * smoothstep( 0.0, 0.16, y ) * pow( 1.0 - y, 0.75 );
		float body = smoothstep( wide, wide * 0.25, x ) * smoothstep( y * 1.15 - 0.42, y * 1.15 + 0.12, lick );
		float heart = smoothstep( wide * 0.62, 0.0, x ) * smoothstep( 0.85, 0.05, y );
		vec3 c = mix( vec3( 4.2, 0.85, 0.07 ), vec3( 13.0, 6.2, 1.5 ), heart );
		c += vec3( 0.05, 0.12, 0.6 ) * smoothstep( 0.14, 0.0, y );
		gl_FragColor = vec4( c * body * vFlicker, body * 0.25 );
	} else if ( vKind < 1.5 ) {
		float r = length( vAt );
		float cloud = texture2D( uNoise, vAt * 0.11 + vec2( vSeed * 9.0, vSeed * 4.0 - vAge * 0.12 ) ).r;
		float a = smoothstep( 1.0, 0.1, r + ( cloud - 0.5 ) * 1.1 ) * smoothstep( 0.0, 0.15, vAge ) * pow( 1.0 - vAge, 1.6 ) * 0.26;
		gl_FragColor = vec4( vec3( 0.42, 0.36, 0.31 ) * a, a );
	} else {
		float a = smoothstep( 1.0, 0.2, length( vAt ) ) * ( 1.0 - vAge ) * step( vSeed, 0.75 + 0.25 * sin( uTime + vSeed * 50.0 ) );
		gl_FragColor = vec4( vec3( 20.0, 6.0, 0.9 ) * a, 0.0 );
	}
}`;
