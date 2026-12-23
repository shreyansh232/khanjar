// GLSL for the sun's shadow: a sharp map that follows the camera, a second one that covers the whole world and is
// drawn once, and a penumbra that widens with the distance to whatever blocks the light (hard at a man's feet,
// soft under a high parapet).
export const SUN_SHADOW_PARS = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2

	/** Depth range (m) and width (m) of each shadow camera: x, y near map; z, w far map. */
	uniform vec4 uSunRange;

	float khIgn( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }

	vec2 khVogel( int i, int count, float spin ) {
		float r = sqrt( ( float( i ) + 0.5 ) / float( count ) );
		float a = float( i ) * 2.39996323 + spin;
		return r * vec2( cos( a ), sin( a ) );
	}

	/** Share of the sun reaching a point in one map. Penumbra: ~1.4 degrees of haze-softened sun. */
	float khSunMap( sampler2D map, vec3 c, float depthRange, float width, float bias, float minTexels, float mapSize ) {
		float spin = khIgn( gl_FragCoord.xy ) * 6.2831853;
		float z = c.z + bias;
		float search = 0.45 / width;
		float blockers = 0.0;
		float depthSum = 0.0;
		for ( int i = 0; i < 6; i ++ ) {
			float d = unpackRGBAToDepth( texture2D( map, c.xy + khVogel( i, 6, spin ) * search ) );
			if ( d < z ) { blockers += 1.0; depthSum += d; }
		}
		if ( blockers < 0.5 ) return 1.0;
		// Every probe blocked: deep shade, with no edge near enough to matter.
		if ( blockers > 5.5 && ( z - depthSum / blockers ) * depthRange * 0.024 < 0.3 ) return 0.0;
		float gap = ( z - depthSum / blockers ) * depthRange;
		float radius = clamp( gap * 0.024, minTexels * width / mapSize, 0.36 ) / width;
		float lit = 0.0;
		for ( int i = 0; i < 16; i ++ ) {
			lit += step( z, unpackRGBAToDepth( texture2D( map, c.xy + khVogel( i, 16, spin ) * radius ) ) );
		}
		return lit / 16.0;
	}

	float khSunVisibility() {
		vec3 near = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
		vec2 edge = abs( near.xy * 2.0 - 1.0 );
		float outside = smoothstep( 0.86, 0.98, max( edge.x, edge.y ) );
		if ( near.z > 1.0 ) outside = 1.0;
		float lit = 0.0;
		if ( outside < 1.0 ) lit += ( 1.0 - outside ) * khSunMap( directionalShadowMap[ 0 ], near, uSunRange.x, uSunRange.y,
			directionalLightShadows[ 0 ].shadowBias, 1.2, directionalLightShadows[ 0 ].shadowMapSize.x );
		if ( outside > 0.0 ) {
			vec3 far = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w;
			bool inside = all( lessThan( abs( far * 2.0 - 1.0 ), vec3( 1.0 ) ) );
			lit += outside * ( inside ? khSunMap( directionalShadowMap[ 1 ], far, uSunRange.z, uSunRange.w,
				directionalLightShadows[ 1 ].shadowBias, 1.2, directionalLightShadows[ 1 ].shadowMapSize.x ) : 1.0 );
		}
		return lit;
	}

#endif
`;

/** Stands in for three's directional-light loop: the two "suns" are one light with two shadow maps. */
export const SUN_LIGHT_LOOP = /* glsl */`
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2

		getDirectionalLightInfo( directionalLights[ 0 ], directLight );
		float khSun = receiveShadow ? khSunVisibility() : 1.0;
		directLight.color *= khSun;
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );

	#else
`;
