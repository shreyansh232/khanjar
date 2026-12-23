// GLSL for baked large-scale light (see skyVolume.ts): how much of the sky each spot in the world can see, and the
// light bounced off sunlit walls and lamps around it. It turns flat ambient light into shade that deepens down an
// alley, a glow by a doorway and dusk inside a room.
export const SKY_LIGHT_PARS = /* glsl */`
uniform sampler3D uSkyVolume;
uniform sampler3D uBounceVolume;
uniform vec3 uVolumeMin;
uniform vec3 uVolumeSize;
uniform float uBounceScale;

/** Position in the volume, nudged off the surface so walls do not read the cells inside them. The volumes store height as
 * their third axis, because they are drawn one storey-slice at a time. */
vec3 khVolumeCoord( vec3 world, vec3 normal ) {
	return ( ( world + normal * 0.55 - uVolumeMin ) / uVolumeSize ).xzy;
}

/** 0..1: the share of the sky dome a surface facing \`normal\` sees here. Beyond the baked ground the sky is open. */
float khSkyVisibility( vec3 coord, vec3 normal, float baked ) {
	vec4 sh = texture( uSkyVolume, coord );
	return mix( 1.0, clamp( sh.a + dot( sh.rgb, normal ), 0.02, 1.0 ), baked );
}

vec3 khBounce( vec3 coord ) {
	vec3 b = texture( uBounceVolume, coord ).rgb;
	return b * b * uBounceScale;
}
`;

export const SKY_LIGHT_FRAGMENT = /* glsl */`
#if defined( RE_IndirectDiffuse )
	vec3 khWorld = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
	vec3 khNormal = inverseTransformDirection( geometryNormal, viewMatrix );
	vec3 khCoord = khVolumeCoord( khWorld, khNormal );
	vec2 khRim = abs( khCoord.xy - 0.5 );
	float khBaked = 1.0 - smoothstep( 0.485, 0.5, max( khRim.x, khRim.y ) );
	float khSky = khSkyVisibility( khCoord, khNormal, khBaked );
	iblIrradiance *= khSky;
	irradiance += khBounce( khCoord ) * khBaked;
	#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
		// Reflections of open sky fade where the sky is hidden; what they would show instead is the bounced light.
		float khOpen = smoothstep( 0.0, 0.55, khSky );
		radiance = radiance * khOpen + irradiance * RECIPROCAL_PI * ( 1.0 - khOpen );
	#endif
#endif
`;
