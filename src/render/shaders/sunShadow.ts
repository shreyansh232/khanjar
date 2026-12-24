// GLSL for the sun's shadow: a sharp map of the still world round the camera, a wide one of the same, a small one of
// everything that moves, and a penumbra that widens with the distance to whatever blocks the light (hard at a man's feet,
// soft under a high parapet).
export const SUN_SHADOW_PARS = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3

	/** The depth seen from the sun: near map, far map, and the map of what moves. */
	uniform sampler2D uSunMaps[ 3 ];
	/** Depth range (m) and width (m) of each shadow camera: x, y near map; z, w far map. */
	uniform vec4 uSunRange;
	/** The same for the map of what moves. */
	uniform vec2 uMovingRange;

	float khIgn( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }

	vec2 khVogel( int i, int count, float spin ) {
		float r = sqrt( ( float( i ) + 0.5 ) / float( count ) );
		float a = float( i ) * 2.39996323 + spin;
		return r * vec2( cos( a ), sin( a ) );
	}

	/** Share of the sun reaching a point in one map. Penumbra: ~1.4 degrees of haze-softened sun. */
	float khSunMap( sampler2D map, vec3 c, float depthRange, float width, float bias, float minTexels, float mapSize, float reach ) {
		float spin = khIgn( gl_FragCoord.xy ) * 6.2831853;
		float z = c.z + bias;
		float search = reach / width;
		float blockers = 0.0;
		float depthSum = 0.0;
		for ( int i = 0; i < 6; i ++ ) {
			// The first looks straight at the sun: whatever is there must not be missed, however thin.
			vec2 off = i == 0 ? vec2( 0.0 ) : khVogel( i, 6, spin ) * search;
			float d = texture2D( map, c.xy + off ).r;
			if ( d < z ) { blockers += 1.0; depthSum += d; }
		}
		if ( blockers < 0.5 ) return 1.0;
		// Every probe blocked: deep shade, with no edge near enough to matter.
		if ( blockers > 5.5 && ( z - depthSum / blockers ) * depthRange * 0.024 < 0.3 ) return 0.0;
		float gap = ( z - depthSum / blockers ) * depthRange;
		float radius = clamp( gap * 0.024, minTexels * width / mapSize, 0.36 ) / width;
		float lit = 0.0;
		for ( int i = 0; i < 12; i ++ ) {
			lit += step( z, texture2D( map, c.xy + khVogel( i, 12, spin ) * radius ).r );
		}
		return lit / 12.0;
	}

	float khSunVisibility() {
		vec3 near = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
		vec2 edge = abs( near.xy * 2.0 - 1.0 );
		float outside = smoothstep( 0.86, 0.98, max( edge.x, edge.y ) );
		if ( near.z > 1.0 ) outside = 1.0;
		float lit = 0.0;
		if ( outside < 1.0 ) lit += ( 1.0 - outside ) * khSunMap( uSunMaps[ 0 ], near, uSunRange.x, uSunRange.y,
			directionalLightShadows[ 0 ].shadowBias, 1.2, directionalLightShadows[ 0 ].shadowMapSize.x, 0.45 );
		if ( outside > 0.0 ) {
			vec3 far = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w;
			bool inside = all( lessThan( abs( far * 2.0 - 1.0 ), vec3( 1.0 ) ) );
			lit += outside * ( inside ? khSunMap( uSunMaps[ 1 ], far, uSunRange.z, uSunRange.w,
				directionalLightShadows[ 1 ].shadowBias, 1.2, directionalLightShadows[ 1 ].shadowMapSize.x, 0.45 ) : 1.0 );
		}
		if ( lit <= 0.0 ) return 0.0;
		vec3 moving = vDirectionalShadowCoord[ 2 ].xyz / vDirectionalShadowCoord[ 2 ].w;
		if ( all( lessThan( abs( moving * 2.0 - 1.0 ), vec3( 0.99 ) ) ) ) lit *= khSunMap( uSunMaps[ 2 ], moving, uMovingRange.x,
			uMovingRange.y, directionalLightShadows[ 2 ].shadowBias, 1.2, directionalLightShadows[ 2 ].shadowMapSize.x, 0.18 );
		return lit;
	}

#endif
`;

/**
 * Stands in for three's directional-light loop: the three "suns" are one light with three shadow maps. A surface turned
 * away from the sun needs none of them, unless light comes through it (KH_THROUGH: skin, leaves).
 */
export const SUN_LIGHT_LOOP = /* glsl */`
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3

		getDirectionalLightInfo( directionalLights[ 0 ], directLight );
		#ifndef KH_THROUGH
			if ( dot( geometryNormal, directLight.direction ) <= 0.0 ) directLight.color = vec3( 0.0 );
			else
		#endif
		{ if ( receiveShadow ) directLight.color *= khSunVisibility(); }
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );

	#else
`;
