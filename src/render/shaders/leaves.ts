// GLSL for foliage: cards of leaves that sway, let the low sun through, and are shaded as one soft crown.

/** Whole plants lean with the wind, each in its own time; every card flutters a little on its own. Plants are one unit tall. */
export const LEAF_SWAY = /* glsl */`
	{
		#ifdef USE_INSTANCING
			vec2 khRoot = instanceMatrix[ 3 ].xz + modelMatrix[ 3 ].xz;
		#elif defined( USE_BATCHING )
			vec2 khRoot = batchingMatrix[ 3 ].xz + modelMatrix[ 3 ].xz;
		#else
			vec2 khRoot = modelMatrix[ 3 ].xz;
		#endif
		float khGust = 0.6 + 0.4 * sin( uTime * 0.31 + dot( khRoot, vec2( 0.031, 0.017 ) ) );
		vec2 khLean = vec2( sin( uTime * 1.1 + khRoot.x * 0.4 ), sin( uTime * 0.83 + khRoot.y * 0.4 + 1.3 ) );
		transformed.xz += khLean * khGust * KH_SWAY * position.y * position.y;
		transformed += normal * sin( uTime * 4.3 + dot( position, vec3( 61.0, 37.0, 53.0 ) ) + khRoot.x ) * khGust * KH_SWAY * 0.35 * position.y;
	}
`;

/** Cards are seen from both sides, but their normals describe the crown, so they never flip. */
export const LEAF_NORMAL = /* glsl */`
	float faceDirection = 1.0;
	#ifdef KH_BLADES
		// Grass is lit as the lawn it stands in, or each tuft would be a dark mark on it.
		vec3 normal = normalize( mix( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz, vNormal, 0.25 ) );
	#else
		vec3 normal = normalize( vNormal );
	#endif
	vec3 nonPerturbedNormal = normal;
`;

/** Goes before `main` of the fragment shader. */
export const LEAF_PARS = /* glsl */`
	#ifdef KH_CROWN
		uniform vec3 uHim;
	#endif
	#ifdef KH_BOUGHS
		varying float vBough;
	#endif
`;

/** The wood of a tree goes with its crown, but for the trunk and the main boughs (`bough` = 1, world/boughs.ts): those stay whole. */
export const WOOD_PARS = /* glsl */`
	attribute float bough;
	varying float vBough;
`;
export const WOOD_VERTEX = /* glsl */`
	vBough = bough;
`;

/**
 * Smaller pictures of leaves average towards nothing; keep as much of them as there is close up. A crown takes its sprig
 * (one square of the picture) four times over a card, mirrored so that the edges meet: leaves of the size of a hand
 * instead of a forearm, for no more cards. Midsummer dust takes some of the green out of them.
 */
export const LEAF_ALPHA = /* glsl */`
	vec2 khLeafUv = vMapUv;
	#ifdef KH_CROWN
	{
		vec2 khAside = vec2( vMapUv.y > 2.0 / 3.0 ? 0.5 : 0.0, 0.0 );
		vec2 khSquare = vMapUv * vec2( 2.0, 3.0 ) + khAside;
		vec2 khCell = floor( khSquare );
		// The palm's frond and the cypress stand in the left half below the first row, and stay whole.
		if ( khCell.y == 0.0 || khCell.x == 1.0 ) khLeafUv = ( khCell + 1.0 - abs( 1.0 - 2.0 * ( khSquare - khCell ) ) - khAside ) / vec2( 2.0, 3.0 );
	}
	#endif
	diffuseColor *= texture2D( map, khLeafUv );
	#ifdef KH_CROWN
		diffuseColor.rgb = mix( vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) ) * vec3( 1.04, 1.0, 0.82 ), diffuseColor.rgb, 0.76 );
	#endif
	{
		vec2 khTexels = khLeafUv * vec2( textureSize( map, 0 ) );
		float khLevel = max( 0.0, 0.5 * log2( max( dot( dFdx( khTexels ), dFdx( khTexels ) ), dot( dFdy( khTexels ), dFdy( khTexels ) ) ) ) );
		diffuseColor.a *= 1.0 + khLevel * 0.28;
	}
`;

/** Goes first in the fragment shader of all that grows in a tree crown, wood and leaves. */
export const CROWN_GAP = /* glsl */`
	#ifdef KH_CROWN
	{
		// Tree crowns thin out around the line from the lens to the player; hedges and grass keep hiding him.
		vec3 khAt = - vViewPosition;
		float khAlong = dot( khAt, uHim ) / max( dot( uHim, uHim ), 0.01 );
		float khOff = distance( khAt, uHim * clamp( khAlong, 0.0, 1.0 ) );
		float khGrain = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
		float khKept = smoothstep( 0.8, 1.5, khOff );
		#ifdef KH_BOUGHS
			khKept = max( khKept, vBough );
		#endif
		if ( khAlong < 1.0 && khGrain > khKept ) discard;
	}
	#endif
`;

/** Sun behind a leaf comes through it yellow-green; leaves deep in the crown see less of the sky, but light goes from leaf to leaf. */
export const LEAF_LIGHT = /* glsl */`
	reflectedLight.indirectDiffuse *= 0.8 + 0.9 * vColor.g;
	reflectedLight.indirectSpecular *= 0.4 * vColor.g;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3
		float khBehind = 0.5 - 0.5 * dot( normal, directLight.direction );
		float khToward = pow( clamp( dot( - normalize( vViewPosition ), directLight.direction ), 0.0, 1.0 ), 3.0 );
		reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3( 1.15, 1.25, 0.35 ) * RECIPROCAL_PI * ( 0.35 + 0.65 * khToward ) * khBehind;
	#endif
`;
