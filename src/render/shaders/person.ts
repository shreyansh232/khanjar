// GLSL for people. Garments carry no pictures: each vertex says how sheltered, how rough and how woven or metallic
// it is, and the weave itself is laid on by position in the tailor's (rest) pose, so it moves with the cloth.
export const PERSON_VERTEX_PARS = /* glsl */`
attribute vec4 _look;
varying vec4 vLook;
varying vec3 vRest;
varying vec3 vRestNormal;
`;

export const PERSON_VERTEX = /* glsl */`
	vLook = _look;
	vRest = position;
	vRestNormal = normal;
`;

export const PERSON_FRAGMENT_PARS = /* glsl */`
uniform sampler2D uNoise;
uniform sampler2D uWeave;
varying vec4 vLook;
varying vec3 vRest;
varying vec3 vRestNormal;
`;

/** Colour, before lighting. \`vLook\`: slot, shelter, roughness, then weave (0..0.5) or metal (0.5..1). */
export const GARMENT_COLOR = /* glsl */`
	float khMetal = clamp( vLook.a * 2.0 - 1.0, 0.0, 1.0 );
	float khWeave = khMetal > 0.0 ? 0.0 : clamp( vLook.a * 2.0, 0.0, 1.0 );
	vec3 khFacing = abs( vRestNormal );
	vec2 khThread = khFacing.x > max( khFacing.y, khFacing.z ) ? vRest.zy : khFacing.y > khFacing.z ? vRest.xz : vRest.xy;
	vec4 khCloth = texture2D( uWeave, khThread * 9.0 );
	float khFade = texture2D( uNoise, khThread * 0.55 ).r;
	float khSpot = texture2D( uNoise, khThread * 2.3 + 0.4 ).g;
	vec3 khDye = vColor.rgb;
	// Sun and washing take dye out in clouds; thread by thread it was never even.
	khDye *= mix( 1.0, 0.80 + 0.40 * khFade, 0.4 + 0.6 * khWeave ) * mix( 1.0, 0.72 + 0.56 * khCloth.b, khWeave );
	khDye = mix( khDye, vec3( dot( khDye, vec3( 0.333 ) ) ) * 1.25, 0.16 * khSpot * khWeave );
	// Road dust on hems and shoes.
	float khDusty = smoothstep( 0.42, 0.0, vRest.y - 0.16 * khFade ) * ( 0.25 + 0.55 * khSpot );
	khDye = mix( khDye, vec3( 0.30, 0.215, 0.135 ), khDusty * 0.6 * ( 1.0 - khMetal ) );
	khDye *= 0.62 + 0.38 * vLook.g;
	diffuseColor.rgb = khDye;
`;

export const GARMENT_ROUGHNESS = /* glsl */`float roughnessFactor = clamp( vLook.b + ( khSpot - 0.5 ) * 0.25 * ( 1.0 - khWeave ), 0.08, 1.0 );`;
export const GARMENT_METALNESS = /* glsl */`float metalnessFactor = khMetal;`;

/** Relief of the threads, tilted into view space along the surface's own screen-space slopes. */
export const GARMENT_NORMAL = /* glsl */`
	if ( khWeave > 0.0 ) {
		vec2 khPick = ( khCloth.rg * 2.0 - 1.0 ) * khWeave * smoothstep( 6.0, 1.0, length( vViewPosition ) ) * 0.9;
		vec3 khQ0 = dFdx( - vViewPosition ); vec3 khQ1 = dFdy( - vViewPosition );
		vec2 khS0 = dFdx( khThread ); vec2 khS1 = dFdy( khThread );
		vec3 khT = cross( khQ1, normal ) * khS0.x + cross( normal, khQ0 ) * khS1.x;
		vec3 khB = cross( khQ1, normal ) * khS0.y + cross( normal, khQ0 ) * khS1.y;
		float khSize = max( dot( khT, khT ), dot( khB, khB ) );
		if ( khSize > 0.0 ) normal = normalize( normal + ( khT * khPick.x + khB * khPick.y ) / sqrt( khSize ) );
	}
`;

/** After lighting: shelter dims ambient light, and the nap of cloth catches it edge-on. */
export const GARMENT_LIGHT = /* glsl */`
	float khEdgeOn = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
	reflectedLight.indirectDiffuse *= vLook.g * ( 1.0 + khWeave * 1.1 * khEdgeOn * khEdgeOn * khEdgeOn );
	reflectedLight.indirectSpecular *= vLook.g;
	reflectedLight.directSpecular *= mix( 1.0, 0.35, khWeave );
`;

export const SKIN_COLOR = /* glsl */`
	#include <map_fragment>
	#include <color_fragment>
	diffuseColor.rgb *= 0.55 + 0.45 * vLook.g;
`;
export const SKIN_ROUGHNESS = /* glsl */`float roughnessFactor = vLook.b;`;
/** Light that enters skin comes back out redder and a little further round. */
export const SKIN_LIGHT = /* glsl */`
	reflectedLight.indirectDiffuse *= vLook.g * vec3( 1.10, 0.98, 0.93 );
	reflectedLight.indirectSpecular *= vLook.g;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
		float khRound = dot( normal, directLight.direction );
		float khThrough = smoothstep( - 0.35, 0.1, khRound ) * smoothstep( 0.45, 0.05, khRound );
		reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3( 0.30, 0.075, 0.035 ) * khThrough * RECIPROCAL_PI;
	#endif
`;

/** Strands: the picture's alpha ranks them, and each vertex says how many are left at that length. */
export const HAIR_COLOR = /* glsl */`
	vec4 khStrand = texture2D( map, vMapUv );
	if ( khStrand.a < vLook.b ) discard;
	diffuseColor.rgb = vColor.rgb * khStrand.rgb * ( 0.5 + 0.5 * vLook.g );
`;
