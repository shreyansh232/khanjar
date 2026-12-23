// GLSL for Agra's dusty air: haze that thins with height and glows toward the sun. One function serves every
// material's fog and the sky dome's horizon, so distant walls dissolve into the same colour as the sky behind them.
import { SUN_DIRECTION } from '../sun';

const f = (n: number): string => n.toFixed(5);

export const HAZE_COMMON = /* glsl */`
const vec3 KH_SUN = vec3( ${f(SUN_DIRECTION.x)}, ${f(SUN_DIRECTION.y)}, ${f(SUN_DIRECTION.z)} );

/** Colour of thick haze seen along a unit view ray. */
vec3 khHazeColor( vec3 ray ) {
	float toSun = max( 0.0, dot( ray, KH_SUN ) );
	vec3 cool = vec3( 0.50, 0.50, 0.53 );
	vec3 warm = vec3( 0.86, 0.66, 0.46 );
	vec3 base = mix( cool, warm, 0.42 + 0.58 * pow( toSun, 2.0 ) );
	return base * 0.92 + vec3( 1.5, 0.92, 0.46 ) * 0.55 * pow( toSun, 10.0 );
}

/**
 * Share of a surface's light lost to haze: exponential in distance, thinning with height (scale 26 m). The first sixty
 * metres count for little, so nothing across a street or a courtyard has a veil over it.
 */
float khHazeAmount( vec3 eye, vec3 toPoint, float density ) {
	float dist = length( toPoint );
	dist *= dist / ( dist + 60.0 );
	const float FALL = 0.038;
	float dy = toPoint.y;
	float lift = abs( dy ) < 0.01 ? 1.0 : ( 1.0 - exp( - FALL * dy ) ) / ( FALL * dy );
	float depth = density * exp( - FALL * max( 0.0, eye.y ) ) * dist * lift;
	return 1.0 - exp( - depth );
}
`;

export const FOG_PARS_VERTEX = /* glsl */`
#ifdef USE_FOG
	varying vec3 vKhToPoint;
#endif
`;

/** View-space position turned back to world axes, relative to the eye. */
export const FOG_VERTEX = /* glsl */`
#ifdef USE_FOG
	vKhToPoint = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;
#endif
`;

export const FOG_PARS_FRAGMENT = /* glsl */`
#ifdef USE_FOG
	varying vec3 vKhToPoint;
	uniform vec3 fogColor;
	uniform float fogDensity;
	${HAZE_COMMON}
#endif
`;

export const FOG_FRAGMENT = /* glsl */`
#ifdef USE_FOG
	float khFog = khHazeAmount( cameraPosition, vKhToPoint, fogDensity );
	#ifdef KH_ADDITIVE
		gl_FragColor.rgb *= 1.0 - khFog;
	#else
		gl_FragColor.rgb = mix( gl_FragColor.rgb, khHazeColor( normalize( vKhToPoint ) ) * fogColor, khFog );
	#endif
#endif
`;
