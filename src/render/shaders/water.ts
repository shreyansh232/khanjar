// GLSL for open water: three drifting layers of ripples laid in world space, so any mesh lying flat will do. The
// texture carries slope and slope squared, so ripples too small to see at a distance come back as roughness and the
// low sun draws a long broken path across the river instead of a single spot.
export const WATER_PARS = /* glsl */`
uniform sampler2D uRipples;
uniform float uTime;

/** Adds one layer: xy = slope, z = slope squared. \`size\` is the repeat in metres. */
vec3 khRipple( vec2 at, float size, vec2 drift, float height ) {
	vec3 t = texture2D( uRipples, at / size + drift * uTime / size ).xyz;
	return vec3( ( t.xy * 2.0 - 1.0 ) * height, t.z * height * height );
}
`;

export const WATER_NORMAL = /* glsl */`
	vec3 khAtWater = cameraPosition + vKhToPoint;
	float khReach = length( vKhToPoint );
	vec2 khFlow = vec2( KH_FLOW );
	vec3 khSwell = khRipple( khAtWater.xz, 17.0, khFlow * 0.7 + vec2( 0.10, 0.16 ), 0.55 );
	vec3 khChop = khRipple( khAtWater.zx, 5.3, khFlow.yx + vec2( - 0.14, 0.12 ), 0.75 );
	vec3 khFineChop = khRipple( khAtWater.xz + khSwell.xy, 1.7, khFlow * 1.2 + vec2( 0.09, - 0.13 ), 0.6 );
	// Wind comes in patches: glassy lanes between ruffled ones.
	float khGust = smoothstep( 0.3, 0.7, texture2D( uRipples, khAtWater.xz / 143.0 + uTime * 0.0011 ).x * 0.5 + texture2D( uRipples, khAtWater.zx / 61.0 - uTime * 0.0017 ).y * 0.5 );
	float khChopScale = KH_CHOP * mix( 0.45, 1.0, khGust );
	vec2 khSlope = ( khSwell.xy + khChop.xy + khFineChop.xy ) * khChopScale;
	float khLost = max( 0.0, khSwell.z + khChop.z + khFineChop.z - dot( khSwell.xy, khSwell.xy ) - dot( khChop.xy, khChop.xy ) - dot( khFineChop.xy, khFineChop.xy ) ) * khChopScale * khChopScale;
	normal = normalize( ( viewMatrix * vec4( - khSlope.x, 1.0, - khSlope.y, 0.0 ) ).xyz );
	roughnessFactor = clamp( sqrt( sqrt( pow( KH_STILL, 4.0 ) + khLost ) ), 0.03, 0.6 );
	// Seen steeply, water shows its own body; near the horizon it only mirrors.
	float khSteep = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
	diffuseColor.rgb *= mix( 0.55, 1.0, khSteep );
	#ifdef USE_COLOR_ALPHA
		diffuseColor.a = mix( 1.0, diffuseColor.a, khSteep );
	#endif
`;
