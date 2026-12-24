// Glow around very bright things (flames, sun on brass, the sky behind an arch): the picture is halved a few times
// and added back up, so the glow is wide and soft without a hard threshold.
import { HalfFloatType, LinearFilter, Vector2, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { ScreenPass } from '../fullscreen';

const LEVELS = 5;

const DOWN = /* glsl */`
uniform sampler2D source;
uniform vec2 texel;
uniform float first;
vec3 tap( float x, float y ) {
	vec3 c = min( texture( source, vUv + vec2( x, y ) * texel ).rgb, vec3( 24.0 ) );
	// Weighing by brightness on the first step stops single hot pixels from flickering.
	return first > 0.5 ? c / ( 1.0 + max( c.r, max( c.g, c.b ) ) * 0.25 ) : c;
}
void main() {
	vec3 c = tap( 0.0, 0.0 ) * 0.25;
	c += ( tap( - 1.0, - 1.0 ) + tap( 1.0, - 1.0 ) + tap( - 1.0, 1.0 ) + tap( 1.0, 1.0 ) ) * 0.125;
	c += ( tap( - 2.0, 0.0 ) + tap( 2.0, 0.0 ) + tap( 0.0, - 2.0 ) + tap( 0.0, 2.0 ) ) * 0.0625;
	if ( first > 0.5 ) c *= smoothstep( 0.9, 3.0, max( c.r, max( c.g, c.b ) ) );
	result = vec4( c, 1.0 );
}`;

const UP = /* glsl */`
uniform sampler2D source;
uniform sampler2D wider;
uniform vec2 texel;
void main() {
	vec3 c = texture( wider, vUv ).rgb * 0.25;
	for ( int i = 0; i < 4; i ++ ) {
		vec2 o = vec2( i & 1, i >> 1 ) * 2.0 - 1.0;
		c += texture( wider, vUv + o * texel ).rgb * 0.1875;
	}
	result = vec4( texture( source, vUv ).rgb + c, 1.0 );
}`;

export class BloomPass {
  private readonly down = Array.from({ length: LEVELS }, target);
  private readonly up = Array.from({ length: LEVELS - 1 }, target);
  private readonly shrink = new ScreenPass({
    source: { value: null as Texture | null }, texel: { value: new Vector2() }, first: { value: 1 },
  }, DOWN);
  private readonly grow = new ScreenPass({
    source: { value: null as Texture | null }, wider: { value: null as Texture | null }, texel: { value: new Vector2() },
  }, UP);

  get texture(): Texture { return this.up[0].texture; }

  resize(w: number, h: number): void {
    const size = (level: number): [number, number] => [Math.max(1, w >> (level + 1)), Math.max(1, h >> (level + 1))];
    this.down.forEach((t, i) => t.setSize(...size(i)));
    this.up.forEach((t, i) => t.setSize(...size(i)));
  }

  compile(renderer: WebGLRenderer): Promise<unknown>[] {
    return [this.shrink.compile(renderer), this.grow.compile(renderer)];
  }

  render(renderer: WebGLRenderer, scene: WebGLRenderTarget): void {
    let from = scene;
    for (const [i, to] of this.down.entries()) {
      this.shrink.uniforms.source.value = from.texture;
      this.shrink.uniforms.texel.value.set(1 / from.width, 1 / from.height);
      this.shrink.uniforms.first.value = i === 0 ? 1 : 0;
      this.shrink.render(renderer, to);
      from = to;
    }
    for (let i = LEVELS - 2; i >= 0; i--) {
      this.grow.uniforms.source.value = this.down[i].texture;
      this.grow.uniforms.wider.value = from.texture;
      this.grow.uniforms.texel.value.set(1 / from.width, 1 / from.height);
      this.grow.render(renderer, this.up[i]);
      from = this.up[i];
    }
  }

  dispose(): void {
    for (const t of [...this.down, ...this.up]) t.dispose();
    this.shrink.material.dispose();
    this.grow.material.dispose();
  }
}

function target(): WebGLRenderTarget {
  return new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
}
