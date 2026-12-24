// Doorways, windows and shop fronts with something behind them. Each is a flat panel on the wall (openings.ts); its shader
// follows the line of sight on through the thickness of the wall, past a jamb, sill and arch that take the sun, and into a
// small dim room, or up against a door leaf or a lattice. A whole city of openings gets its depth without one more triangle.
import { MeshStandardMaterial } from 'three';
import { useSharedUniforms } from '../render/shaderGlobals';

const VARYINGS = 'varying vec2 vOpeningAt;\nvarying vec3 vOpening;\n';

const LOOK_IN = /* glsl */`
	vec3 khNormal;
	vec3 khLamp = vec3( 0.0 );
	{
		vec3 N = inverseTransformDirection( normalize( vNormal ), viewMatrix );
		vec3 D = inverseTransformDirection( - normalize( vViewPosition ), viewMatrix );
		vec3 T = normalize( cross( vec3( 0.0, 1.0, 0.0 ), N ) );
		vec3 d = vec3( dot( D, T ), D.y, max( - dot( D, N ), 0.04 ) );
		float halfW = vOpening.x;
		float height = vOpening.y;
		float lot = abs( vOpening.z );
		bool arched = vOpening.z > 0.0;
		float rise = arched ? min( halfW * 1.12, height * 0.6 ) : 0.0;
		const float WALL = 0.34;
		vec2 p = vOpeningAt;
		vec2 q = p + d.xy * ( WALL / d.z );
		float across = clamp( q.x / halfW, -1.0, 1.0 );
		float top = height - rise + rise * sqrt( 1.0 - across * across );
		vec3 stone = vec3( 0.40, 0.30, 0.21 );
		if ( q.y < 0.0 || abs( q.x ) > halfW || q.y > top ) {
			// The thickness of the wall: sill, jamb or the underside of the arch, whichever is met first.
			float tx = abs( d.x ) > 1e-4 ? ( sign( d.x ) * halfW - p.x ) / d.x : 1e3;
			float ty = d.y < - 1e-4 ? - p.y / d.y : 1e3;
			vec3 inward;
			float t;
			if ( ty < tx && q.y < 0.0 ) { t = ty; inward = vec3( 0.0, 1.0, 0.0 ); }
			else if ( abs( q.x ) > halfW && q.y < height - rise ) { t = tx; inward = - sign( d.x ) * T; }
			else { t = WALL / d.z * 0.6; inward = normalize( - T * across * 1.2 - vec3( 0.0, 1.0, 0.0 ) ); }
			float deep = clamp( t * d.z / WALL, 0.0, 1.0 );
			diffuseColor.rgb = stone * ( 1.0 - 0.55 * deep );
			khNormal = inward;
		} else {
			bool door = height > 1.55 && halfW < 1.3;
			float leaf = lot < 0.24 ? 1.0 : lot < 0.42 ? - 1.0 : 0.0;
			vec2 bars = abs( fract( q / 0.13 ) - 0.5 );
			if ( door && ( leaf * q.x > 0.0 || lot > 0.9 ) ) {
				// A leaf shut across half the doorway, or both.
				float board = abs( fract( q.x / 0.17 ) - 0.5 );
				float ledge = step( abs( fract( q.y / 0.72 ) - 0.5 ), 0.09 );
				diffuseColor.rgb = vec3( 0.20, 0.12, 0.07 ) * ( 0.75 + 0.25 * step( 0.05, board ) ) * ( 1.0 + 0.35 * ledge ) * smoothstep( 0.0, 0.07, abs( q.x ) + 0.02 );
				khNormal = N;
			} else if ( ! door && halfW < 0.9 && lot < 0.4 && max( bars.x, bars.y ) > 0.36 ) {
				diffuseColor.rgb = vec3( 0.24, 0.15, 0.09 );
				khNormal = N;
			} else {
				// A room somewhat wider and higher than its opening: light falls off with the way it has come.
				vec2 room = vec2( halfW + 0.5 + lot, max( height + 0.35, 1.2 ) );
				float depth = 1.9 + 1.7 * lot;
				vec3 from = vec3( q, 0.0 );
				float floorAt = height > 1.55 ? 0.0 : - 0.9;
				vec3 far = vec3( sign( d.x ) * room.x, d.y > 0.0 ? room.y : floorAt, depth );
				vec3 way = ( far - from ) / ( abs( d ) < vec3( 1e-4 ) ? vec3( 1e-4 ) : d );
				float t = min( way.x, min( way.y, way.z ) );
				vec3 hit = from + d * t;
				vec3 wall = mix( vec3( 0.34, 0.24, 0.15 ), vec3( 0.30, 0.27, 0.21 ), fract( lot * 7.3 ) );
				if ( t == way.y ) wall *= d.y > 0.0 ? 0.35 : 0.75;
				else if ( t == way.z ) {
					// Shelves of pots on some back walls, a niche with a lamp in a few.
					float shelf = fract( hit.y / 0.55 );
					float pots = step( shelf, 0.42 ) * step( 0.32, abs( fract( hit.x / 0.31 + floor( hit.y / 0.55 ) * 0.37 ) - 0.5 ) + shelf * 0.3 );
					if ( fract( lot * 13.7 ) > 0.45 && hit.y > 0.5 ) wall = mix( wall * ( shelf > 0.93 ? 0.4 : 1.0 ), vec3( 0.30, 0.13, 0.07 ), pots * 0.8 );
					vec2 niche = hit.xy - vec2( ( fract( lot * 5.1 ) - 0.5 ) * room.x, 1.35 );
					if ( fract( lot * 3.7 ) > 0.8 ) khLamp = vec3( 1.0, 0.42, 0.12 ) * exp( - dot( niche, niche ) * 26.0 ) * 1.4;
				}
				float come = length( vec3( hit.xy - vec2( 0.0, height * 0.5 ), hit.z ) );
				float open = min( halfW * height, 3.0 );
				diffuseColor.rgb = wall * 0.75 * open / ( open + 1.1 + come * come * 1.5 );
				khNormal = vec3( 0.0 );
			}
		}
	}
`;

/** In a room no sun arrives: its surface is turned away from it and takes the light of the sky alone. */
const TURN = /* glsl */`
	#include <normal_fragment_maps>
	#if NUM_DIR_LIGHTS > 0
		normal = dot( khNormal, khNormal ) > 0.0 ? normalize( ( viewMatrix * vec4( khNormal, 0.0 ) ).xyz ) : - directionalLights[ 0 ].direction;
	#endif
	totalEmissiveRadiance += khLamp;
`;

export function openingMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1, vertexColors: true });
  material.name = 'opening';
  material.onBeforeCompile = (shader) => {
    useSharedUniforms(shader);
    shader.vertexShader = VARYINGS + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvOpeningAt = uv;\n\tvOpening = color.rgb;');
    shader.fragmentShader = VARYINGS + shader.fragmentShader.replace('#include <color_fragment>', LOOK_IN).replace('#include <normal_fragment_maps>', TURN);
  };
  material.customProgramCacheKey = () => 'opening';
  return material;
}
