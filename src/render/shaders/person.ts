// GLSL for people. Garments carry no pictures: each vertex says how sheltered, how rough and how woven or metallic
// it is, and the weave itself is laid on by position in the tailor's (rest) pose, so it moves with the cloth.
import { SLOTS } from '../../characters/dye';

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

/**
 * Trousers count as a little further away than they are, down to the knee, and the hanging ends of a sash as a little
 * nearer: cloth swings from its own few joints and would otherwise let what is under it through where it lies only a
 * finger's width above. A knee that has sunk (he kneels, he lies) pushes hardest and counts as farthest; a standing
 * leg keeps its place below the hem, where contact shading would take the step in depth for a hollow.
 */
export const PERSON_VERTEX_DEPTH = /* glsl */`
	float khSlot = _look.r * 255.0;
	float khUnder = abs( khSlot - ${SLOTS.indexOf('legs')}.0 ) < 0.5
		? max( 0.08 * smoothstep( 0.44, 0.56, position.y ), 0.16 * smoothstep( 0.3, 0.45, position.y ) * smoothstep( 0.02, 0.07, position.y - transformed.y ) )
		: abs( khSlot - ${SLOTS.indexOf('sash')}.0 ) < 0.5 ? -0.06 * ( 1.0 - smoothstep( 0.85, 1.0, position.y ) ) : 0.0;
	if ( khUnder != 0.0 ) {
		vec4 khMoved = projectionMatrix * ( mvPosition - vec4( 0.0, 0.0, khUnder, 0.0 ) );
		gl_Position.z = khMoved.z / khMoved.w * gl_Position.w;
	}
`;

export const PERSON_FRAGMENT_PARS = /* glsl */`
#define KH_MAIL ${SLOTS.indexOf('mail')}.0
uniform sampler2D uNoise;
uniform sampler2D uWeave;
varying vec4 vLook;
varying vec3 vRest;
varying vec3 vRestNormal;
`;

/** Colour, before lighting. \`vLook\`: slot, shelter, roughness, then weave (0..0.5) or metal (0.5..1). */
export const GARMENT_COLOR = /* glsl */`
	// Mail: rows of rings, each half hidden by the next; the holes between show the dark coat beneath.
	bool khMail = abs( vLook.r * 255.0 - KH_MAIL ) < 0.5;
	vec3 khRing = vec3( 0.0, 0.0, 1.0 );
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
	if ( khMail ) {
		float khSharp = smoothstep( 7.0, 2.5, length( vViewPosition ) );
		vec2 khAt = khThread * vec2( 105.0, 125.0 );
		khAt.x += 0.5 * mod( floor( khAt.y ), 2.0 );
		vec2 khCell = fract( khAt ) - 0.5;
		float khR = length( khCell );
		float khBand = 1.0 - smoothstep( 0.08, 0.17, abs( khR - 0.34 ) );
		khRing = vec3( khCell / max( khR, 1e-3 ) * ( khR - 0.34 ) * 6.0 * khBand * khSharp, 1.0 );
		khDye *= mix( 0.62, mix( 0.16, 1.15, khBand ), khSharp );
	}
	diffuseColor.rgb = khDye;
`;

export const GARMENT_ROUGHNESS = /* glsl */`float roughnessFactor = clamp( vLook.b + ( khSpot - 0.5 ) * 0.25 * ( 1.0 - khWeave ), 0.08, 1.0 );`;
export const GARMENT_METALNESS = /* glsl */`float metalnessFactor = khMetal;`;

/** Relief of the threads and of the small creases every worn cloth has, tilted into view space along the surface's slopes. */
export const GARMENT_NORMAL = /* glsl */`
	{
		float khNear = length( vViewPosition );
		vec2 khPick = ( khCloth.rg * 2.0 - 1.0 ) * khWeave * smoothstep( 5.0, 1.0, khNear ) * 0.9;
		// Creases run across the thread at two sizes; leather and plate have only the faintest unevenness.
		vec2 khCrease = vec2( 0.0 );
		const float KH_E = 0.006;
		vec2 khC = khThread * vec2( 1.0, 0.55 ) * 0.42; vec2 khF = khThread.yx * vec2( 0.7, 1.0 ) * 1.1;
		float khHere = texture2D( uNoise, khC ).b + 0.4 * texture2D( uNoise, khF ).a;
		khCrease.x = texture2D( uNoise, khC + vec2( KH_E, 0.0 ) ).b + 0.4 * texture2D( uNoise, khF + vec2( 0.0, KH_E ) ).a - khHere;
		khCrease.y = texture2D( uNoise, khC + vec2( 0.0, KH_E ) ).b + 0.4 * texture2D( uNoise, khF + vec2( KH_E, 0.0 ) ).a - khHere;
		khPick -= khCrease * mix( 1.2, 7.0, khWeave );
		khPick += khRing.xy;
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
	// The picture of the sky has no city in it; a blade here would mirror as much warm stone and dust as blue.
	float khMirror = dot( reflectedLight.indirectSpecular, vec3( 1.0 ) ) / max( dot( khDye, vec3( 1.0 ) ), 0.01 );
	reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, khDye * khMirror * vec3( 1.10, 1.0, 0.86 ), 0.65 * khMetal );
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
	reflectedLight.indirectDiffuse *= vLook.g * vec3( 1.04, 0.99, 0.96 );
	// Lids and brows hide most of the sky from an eye; without this it mirrors nothing but white.
	bool khEye = vLook.b < 0.2;
	reflectedLight.indirectSpecular *= vLook.g * ( khEye ? 0.22 : 0.6 );
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3
		float khRound = dot( normal, directLight.direction );
		float khThrough = smoothstep( - 0.35, 0.1, khRound ) * smoothstep( 0.45, 0.05, khRound ) * ( khEye ? 0.0 : 1.0 );
		reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3( 0.13, 0.03, 0.014 ) * khThrough * RECIPROCAL_PI;
	#endif
`;

/**
 * Strands: the picture's alpha ranks them, and each vertex says how many are left at that length. What is left becomes
 * the share of the pixel covered (alpha to coverage), so a beard ends in hairs, and from further off in a soft edge.
 */
export const HAIR_COLOR = /* glsl */`
	vec4 khStrand = texture2D( map, vMapUv );
	float khCover = clamp( ( khStrand.a - vLook.b ) / max( fwidth( khStrand.a ), 0.05 ) + 0.5, 0.0, 1.0 );
	if ( vMapUv.y > 0.26 ) {
		// Below the brows and lashes in the picture lies loose hair. Where its strands are too fine to see one by one,
		// only their number counts.
		vec2 khTexels = fwidth( vMapUv ) * vec2( textureSize( map, 0 ) );
		khCover = mix( khCover, 1.0 - vLook.b, clamp( log2( max( khTexels.x, khTexels.y ) ) * 0.6, 0.0, 1.0 ) );
	}
	if ( khCover < 0.12 ) discard;
	diffuseColor = vec4( vColor.rgb * khStrand.rgb * ( 0.5 + 0.5 * vLook.g ), khCover );
`;
/** Hair shines along its strands, not as a sheet: as one, black hair would mirror the blue of the sky. */
export const HAIR_LIGHT = /* glsl */`
	reflectedLight.indirectSpecular *= 0.2 * vLook.g;
	reflectedLight.directSpecular *= 0.5;
`;
