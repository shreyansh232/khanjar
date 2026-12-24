// GLSL for thin falling water: clear at the spout, white and torn into drops farther down.

export const WATER_JET_VERTEX = /* glsl */`
/** x: across the ribbon -1..1, y: seconds since the water left the spout, z: share of its way, w: seed 0..1. */
attribute vec4 aFlow;
varying vec4 vFlow;
void main() {
	vFlow = aFlow;
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;

export const WATER_JET_FRAGMENT = /* glsl */`
uniform sampler2D uNoise;
uniform float uTime;
varying vec4 vFlow;
void main() {
	// The pattern leaves the spout with the water, so it stretches as the water speeds up.
	float born = vFlow.y - uTime;
	float streaks = texture2D( uNoise, vec2( vFlow.w * 3.7 + vFlow.x * 0.018, born * 0.55 ) ).r;
	float drops = texture2D( uNoise, vec2( vFlow.w * 9.1 + vFlow.x * 0.05, born * 1.7 ) ).g;
	float edge = 1.0 - smoothstep( 0.25, 1.0, abs( vFlow.x ) + ( streaks - 0.5 ) * 0.9 );
	float whole = mix( 1.0, smoothstep( 0.42, 0.62, drops ), smoothstep( 0.1, 0.8, vFlow.z ) );
	float a = edge * whole * mix( 0.34, 0.62, vFlow.z );
	vec3 light = mix( vec3( 0.55, 0.68, 0.74 ), vec3( 1.0, 1.04, 1.06 ), smoothstep( 0.45, 0.7, streaks ) );
	gl_FragColor = vec4( light * a, a * 0.8 );
}`;
