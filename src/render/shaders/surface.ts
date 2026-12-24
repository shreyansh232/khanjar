// GLSL for built surfaces. A tint per piece sets the colour; photographed textures supply how it varies, a second
// texture shows through in worn patches, and weather finishes it: dirt splashed up from the ground, rain streaks,
// dust on ledges, black algae where the sun never reaches. Sheltered places (rooms, arcades) stay clean.
export const SURFACE_PARS = /* glsl */`
uniform sampler2D uNoise;
uniform sampler2D uPatchMap;
uniform sampler2D uPatchDetail;
uniform vec3 uMean;
uniform vec3 uPatchMean;
uniform vec3 uPatchTint;

/** Two octaves of smooth noise, 0..1, at \`scale\` metres. */
float khNoise( vec2 p, float scale ) {
	return texture2D( uNoise, p / ( scale * 8.0 ) ).r * 0.65 + texture2D( uNoise, p / ( scale * 2.7 ) + 0.37 ).g * 0.35;
}

vec2 khHash2( vec2 p ) {
	vec3 q = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
	q += dot( q, q.yzx + 33.33 );
	return fract( ( q.xx + q.yz ) * q.zy );
}

/** A texture's departure from its own average, so any tint can carry it. HUE keeps some of its own colour. */
vec3 khVariation( vec3 texel, vec3 mean ) {
	vec3 own = texel / mean;
	float light = dot( texel, vec3( 0.333 ) ) / dot( mean, vec3( 0.333 ) );
	return mix( vec3( light ), own, KH_HUE );
}
`;

export const SURFACE_COLOR = /* glsl */`
	vec3 khAt = cameraPosition + vKhToPoint;
	vec3 khUp = inverseTransformDirection( normalize( vNormal ), viewMatrix );
	float khFar = length( vKhToPoint );
	// A flat coordinate on whichever plane the surface lies nearest to: x along a wall, y up it.
	float khLevel = abs( khUp.y );
	vec2 khPlane = khLevel > 0.7 ? khAt.xz : vec2( khAt.x + khAt.z, khAt.y );
	vec2 khUv = vMapUv;
	vec2 khDx = dFdx( vMapUv ); vec2 khDy = dFdy( vMapUv );
	float khJoint = 0.0;
	#ifdef KH_SLABS
		// Laid stone: each slab is cut from another part of the block, with a fine dark joint between.
		vec2 khGrid = ( khLevel > 0.7 ? khAt.xz : vec2( dot( khAt.xz, vec2( abs( khUp.z ), abs( khUp.x ) ) ), khAt.y ) ) / vec2( KH_SLABS );
		vec2 khCell = floor( khGrid );
		vec2 khLot = khHash2( khCell + 7.0 );
		vec2 khEdge = ( 0.5 - abs( fract( khGrid ) - 0.5 ) ) * vec2( KH_SLABS );
		// Seen from far or at a slant a joint is thinner than a pixel. It is drawn a pixel wide then, and as much paler:
		// drawn as it is, it would come and go from pixel to pixel as a row of dots.
		vec2 khHalf = max( vec2( 0.003 ), 0.75 * fwidth( khGrid ) * vec2( KH_SLABS ) );
		vec2 khLines = ( 1.0 - smoothstep( 0.4 * khHalf, 1.6 * khHalf, khEdge ) ) * 0.003 / khHalf;
		khJoint = max( khLines.x, khLines.y );
		khUv += khLot * 3.7;
		vec3 khTexel = textureGrad( map, khUv, khDx, khDy ).rgb;
		vec3 khDetail = textureGrad( normalMap, khUv, khDx, khDy ).rgb;
	#else
		vec3 khTexel = texture2D( map, khUv ).rgb;
		vec3 khDetail = texture2D( normalMap, khUv ).rgb;
	#endif
	vec3 khTint = vColor.rgb * KH_LEVEL;
	float khTintLuma = dot( khTint, vec3( 0.2126, 0.7152, 0.0722 ) );
	khTint = mix( vec3( khTintLuma ), khTint, KH_TINT );
	float khBroad = khNoise( khPlane, 5.0 );
	float khFine = khNoise( khPlane + 3.1, 0.7 );
	vec3 khColor = khTint * khVariation( khTexel, uMean );
	float khOpenSky = clamp( texture( uSkyVolume, khVolumeCoord( khAt, khUp ) ).a * 3.4 - 0.25, 0.0, 1.0 );
	float khWeather = KH_WEATHER * khOpenSky;
	#ifdef KH_SLABS
		khColor *= 0.92 + 0.14 * khLot.x;
	#endif

	#ifdef KH_PATCH
		// Where the skin has gone: more of it low down and in blotches, with a broken edge that follows the texture.
		float khLow = ( 1.0 - khLevel ) * exp( - max( 0.0, khAt.y ) * 0.8 ) * 0.16;
		float khMask = khBroad * 0.62 + khFine * 0.38 + khLow + ( dot( khTexel, vec3( 0.333 ) ) - dot( uMean, vec3( 0.333 ) ) ) * - 0.25;
		khMask = smoothstep( KH_PATCH, KH_PATCH + 0.035, khMask * mix( 0.8, 1.0, khOpenSky ) );
		// Most of a wall is whole; only worn pixels pay for the second surface.
		if ( khMask > 0.0 ) {
			vec2 khPuv = vMapUv * KH_PATCH_SCALE;
			vec2 khPdx = khDx * KH_PATCH_SCALE; vec2 khPdy = khDy * KH_PATCH_SCALE;
			vec3 khPatchTexel = textureGrad( uPatchMap, khPuv, khPdx, khPdy ).rgb;
			vec3 khPatchNra = textureGrad( uPatchDetail, khPuv, khPdx, khPdy ).rgb;
			vec3 khUnder = mix( khTint, uPatchTint, KH_PATCH_OWN ) * khVariation( khPatchTexel, uPatchMean );
			khColor = mix( khColor, khUnder, khMask );
			khDetail = mix( khDetail, khPatchNra, khMask );
		}
	#endif

	khColor *= mix( 1.0, 0.72 + 0.56 * khBroad, KH_MACRO );
	float khRough = clamp( khDetail.b * KH_ROUGH_SCALE + KH_ROUGH_BASE, 0.05, 1.0 );
	if ( khWeather > 0.01 ) {
		float khWall = smoothstep( 0.75, 0.3, khLevel );
		vec3 khSoil = vec3( 0.30, 0.205, 0.125 );
		float khSplash = khWall * smoothstep( 1.25, 0.0, khAt.y - khFine * 0.7 ) * 0.62;
		float khLane = texture2D( uNoise, vec2( khPlane.x * 0.16, khPlane.y * 0.012 ) ).b;
		float khThread = texture2D( uNoise, vec2( khPlane.x * 0.9, khPlane.y * 0.03 + 0.4 ) ).g;
		float khStreak = khWall * smoothstep( 0.52, 0.86, khLane * 0.6 + khThread * 0.5 );
		float khShade = smoothstep( 0.25, - 0.5, dot( khUp, KH_SUN ) );
		float khAlgae = smoothstep( 0.55, 0.85, khBroad * 0.55 + khFine * 0.3 + khShade * 0.22 + khThread * khWall * 0.12 );
		float khDust = smoothstep( 0.55, 0.95, khUp.y ) * ( 0.18 + 0.5 * khFine ) * KH_DUST;
		khColor *= 1.0 - khStreak * 0.38 * khWeather;
		// Rain stands on a terrace and leaves brown rings and washed hollows in the lime.
		if ( khUp.y > 0.9 ) khColor *= mix( vec3( 1.0 ), vec3( 0.62, 0.54, 0.45 ), smoothstep( 0.42, 0.68, khNoise( khPlane + 11.0, 2.3 ) ) * 0.6 * khWeather );
		khColor = mix( khColor, vec3( 0.075, 0.07, 0.055 ), khAlgae * 0.5 * khWeather );
		khColor = mix( khColor, khSoil, clamp( khSplash + khDust, 0.0, 0.85 ) * khWeather );
		khRough = mix( khRough, 0.95, clamp( khSplash + khDust + khAlgae * 0.5, 0.0, 1.0 ) * khWeather );
	}
	khColor *= 1.0 - 0.6 * khJoint;
	khRough = mix( khRough, 0.9, khJoint );
	diffuseColor.rgb = clamp( khColor, 0.0, 0.92 );
`;

export const SURFACE_ROUGHNESS = /* glsl */`float roughnessFactor = khRough;`;

export const SURFACE_NORMAL = /* glsl */`
	vec2 khBump = khDetail.xy * 2.0 - 1.0;
	if ( khFar < 7.0 ) {
		// The same relief again, finer, so a wall a hand's breadth away still has grain.
		vec2 khGrain = texture2D( normalMap, vMapUv * 5.3 + 0.21 ).xy * 2.0 - 1.0;
		khBump += khGrain * 0.45 * smoothstep( 7.0, 1.5, khFar );
	}
	khBump *= KH_BUMP;
	normal = normalize( tbn * vec3( khBump, sqrt( max( 0.05, 1.0 - dot( khBump, khBump ) ) ) ) );
`;
