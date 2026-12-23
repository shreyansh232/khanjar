// GLSL for what flies when steel meets something: droplets and sparks drawn out along their path, dust that swells.

export const SPRAY_VERTEX = /* glsl */`
attribute vec3 aCentre;
attribute vec3 aVelocity;
/** x: kind (0 blood, 1 spark, 2 dust), y: age 0..1, z: size (m), w: seed. */
attribute vec4 aLook;
varying vec2 vAt;
varying vec4 vLook;
void main() {
	vAt = position.xy;
	vLook = aLook;
	vec4 centre = viewMatrix * vec4( aCentre, 1.0 );
	vec3 going = ( viewMatrix * vec4( aVelocity, 0.0 ) ).xyz;
	float pace = length( going.xy );
	vec2 along = pace > 0.05 ? going.xy / pace : vec2( 0.0, 1.0 );
	float size = aLook.z * ( aLook.x > 1.5 ? 0.5 + 2.4 * sqrt( aLook.y ) : 1.0 );
	// What the eye keeps of a moving point: how far it goes in a fiftieth of a second.
	float drawn = aLook.x > 1.5 ? 1.0 : 1.0 + pace * 0.02 / size;
	centre.xy += ( along * position.y * drawn + vec2( - along.y, along.x ) * position.x ) * size;
	gl_Position = aLook.y >= 1.0 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * centre;
}`;

export const SPRAY_FRAGMENT = /* glsl */`
uniform sampler2D uNoise;
varying vec2 vAt;
varying vec4 vLook;
void main() {
	float r = length( vAt );
	if ( r > 1.0 ) discard;
	if ( vLook.x < 0.5 ) {
		// Blood is dark with a wet light on its upper side.
		float edge = smoothstep( 1.0, 0.7, r );
		vec3 c = mix( vec3( 0.20, 0.010, 0.008 ), vec3( 0.055, 0.002, 0.002 ), r * r );
		c += vec3( 0.55, 0.42, 0.36 ) * pow( max( 0.0, 1.0 - length( vAt - vec2( - 0.3, 0.35 ) ) * 2.2 ), 3.0 );
		gl_FragColor = vec4( c, edge * smoothstep( 1.0, 0.75, vLook.y ) );
	} else if ( vLook.x < 1.5 ) {
		// Filings burn white, then orange, then go out.
		float heat = 1.0 - vLook.y;
		vec3 c = mix( vec3( 5.0, 0.9, 0.08 ), vec3( 26.0, 17.0, 8.0 ), heat * heat );
		gl_FragColor = vec4( c * smoothstep( 1.0, 0.1, r ), smoothstep( 1.0, 0.4, r ) * smoothstep( 0.0, 0.25, heat ) );
	} else {
		float cloud = texture2D( uNoise, vAt * 0.12 + vLook.w * vec2( 7.3, 3.1 ) + vLook.y * 0.05 ).r;
		float body = smoothstep( 1.0, 0.15, r + ( cloud - 0.5 ) * 0.9 );
		gl_FragColor = vec4( vec3( 0.62, 0.46, 0.30 ), body * 0.30 * smoothstep( 1.0, 0.2, vLook.y ) * smoothstep( 0.0, 0.08, vLook.y ) );
	}
}`;

/** Blood on the ground. \`vPool\`: age (s), seed, reach (m). */
export const POOL_VERTEX = /* glsl */`
	vPool = aPool;
	vPoolAt = transformed.xz;
`;

/**
 * It creeps out along whatever is lowest, so the edge is ragged and grows in runs; it stands proud and shines while
 * wet, then sinks in and browns from the edge inwards.
 */
export const POOL_COLOR = /* glsl */`
	vec2 khP = vPoolAt + vPool.y * vec2( 3.7, 9.1 );
	float khRun = texture2D( uNoise, khP * 0.16 ).r - 0.5;
	float khFray = texture2D( uNoise, khP * 0.55 ).g - 0.5;
	float khFine = texture2D( uNoise, khP * 1.9 ).b - 0.5;
	float khFar = length( vPoolAt * vec2( 1.0, 0.8 + 0.4 * fract( vPool.y * 5.3 ) ) ) + khRun * 0.75 + khFray * 0.16 + khFine * 0.035;
	float khOut = vPool.z * ( 1.0 - exp( - vPool.x * 0.13 ) );
	float khDeep = khOut - khFar;
	if ( khDeep < 0.0 ) discard;
	float khDry = smoothstep( 25.0, 80.0, vPool.x + 18.0 * smoothstep( 0.10, 0.0, khDeep ) );
	diffuseColor.rgb = mix( mix( vec3( 0.115, 0.006, 0.005 ), vec3( 0.030, 0.0015, 0.0015 ), smoothstep( 0.0, 0.10, khDeep ) ), vec3( 0.040, 0.013, 0.008 ), khDry );
	diffuseColor.a = smoothstep( 0.0, 0.012, khDeep ) * mix( 0.96, 0.80, khDry );
`;
export const POOL_ROUGHNESS = /* glsl */`float roughnessFactor = mix( 0.2, 0.72, khDry );`;
/** A film on rough stone never turns into the full mirror a deep liquid is from a flat angle: it would be a puddle of sky. */
export const POOL_SHINE = /* glsl */`
	#include <lights_physical_fragment>
	material.specularColor = vec3( 0.040, 0.018, 0.016 );
	material.specularF90 = 0.16;
`;
/** The skin of the liquid curves down at its edge, which is what catches the light. */
export const POOL_NORMAL = /* glsl */`
	{
		vec3 khFall = vec3( dFdx( khDeep ), dFdy( khDeep ), 0.0 ) / max( length( dFdx( vViewPosition ) ), 1e-5 );
		normal = normalize( normal - khFall * 0.55 * smoothstep( 0.035, 0.0, khDeep ) * ( 1.0 - khDry ) );
	}
`;
