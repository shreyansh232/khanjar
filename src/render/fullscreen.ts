// One triangle that covers the screen, for passes that only run a fragment shader.
import {
  BufferGeometry, Float32BufferAttribute, GLSL3, Mesh, NoBlending, OrthographicCamera, ShaderMaterial,
  WebGLRenderTarget, type IUniform, type WebGLRenderer,
} from 'three';

const TRIANGLE = new BufferGeometry();
TRIANGLE.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const CAMERA = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
const A_PICTURE = new WebGLRenderTarget(1, 1);

const VERTEX = /* glsl */`
out vec2 vUv;
void main() {
	vUv = position.xy * 0.5 + 0.5;
	gl_Position = vec4( position.xy, 0.0, 1.0 );
}`;

export class ScreenPass<U extends Record<string, IUniform>> {
  readonly material: ShaderMaterial;
  private readonly mesh: Mesh;

  /** `fragment` writes to `result`; `vUv` runs 0..1 across the target. */
  constructor(readonly uniforms: U, fragment: string, defines: Record<string, string | number> = {}) {
    this.material = new ShaderMaterial({
      uniforms,
      defines,
      vertexShader: VERTEX,
      fragmentShader: `in vec2 vUv;\nout vec4 result;\n${fragment}`,
      glslVersion: GLSL3,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      toneMapped: false,
    });
    this.mesh = new Mesh(TRIANGLE, this.material);
    this.mesh.frustumCulled = false;
  }

  /** Has the shader compiled ahead of its first use. One that draws `toScreen` is another than one that draws into a picture. */
  compile(renderer: WebGLRenderer, toScreen = false): Promise<unknown> {
    renderer.setRenderTarget(toScreen ? null : A_PICTURE);
    const compiled = renderer.compileAsync(this.mesh, CAMERA);
    renderer.setRenderTarget(null);
    return compiled;
  }

  render(renderer: WebGLRenderer, target: WebGLRenderTarget | null, layer = 0): void {
    renderer.setRenderTarget(target, layer);
    renderer.render(this.mesh, CAMERA);
  }
}
