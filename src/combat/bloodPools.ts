// Blood under the fallen: it creeps out slowly from the wound, shines while wet, then sinks in and browns.
import {
  DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, type Scene, type Vector3,
} from 'three';
import { useSharedUniforms } from '../render/shaderGlobals';
import { POOL_COLOR, POOL_NORMAL, POOL_ROUGHNESS, POOL_SHINE, POOL_VERTEX } from '../render/shaders/spray';
import { noiseTexture } from '../world/surfaces';

const COUNT = 12;
/** Side of the patch a pool can spread over (m), and how far it reaches from the wound at most. */
const PATCH = 2.2;
const REACH = [0.42, 0.62] as const;
/** Seconds from the fall until blood shows beside the body. */
const DELAY = 0.7;

export class BloodPools {
  private readonly look = new InstancedBufferAttribute(new Float32Array(COUNT * 3), 3).setUsage(DynamicDrawUsage);
  private readonly mesh: InstancedMesh;
  private next = 0;

  constructor(scene: Scene) {
    const patch = new PlaneGeometry(PATCH, PATCH).rotateX(-Math.PI / 2);
    patch.setAttribute('aPool', this.look);
    this.mesh = new InstancedMesh(patch, poolMaterial(), COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.clear();
    scene.add(this.mesh);
  }

  add(at: Vector3): void {
    const i = this.next;
    this.next = (i + 1) % COUNT;
    this.look.setXYZ(i, -DELAY, Math.random(), REACH[0] + Math.random() * (REACH[1] - REACH[0]));
    this.mesh.setMatrixAt(i, new Matrix4().makeTranslation(at.x, at.y + 0.015, at.z));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
  }

  update(dt: number): void {
    if (this.mesh.count === 0) return;
    for (let i = 0; i < this.mesh.count; i++) this.look.setX(i, this.look.getX(i) + dt);
    this.look.needsUpdate = true;
  }

  clear(): void {
    this.mesh.count = 0;
    this.next = 0;
  }
}

function poolMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  material.name = 'blood';
  material.onBeforeCompile = (shader) => {
    useSharedUniforms(shader);
    shader.uniforms.uNoise = { value: noiseTexture() };
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec3 aPool;\nvarying vec3 vPool;\nvarying vec2 vPoolAt;\nvoid main() {')
      .replace('#include <begin_vertex>', `#include <begin_vertex>${POOL_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform sampler2D uNoise;\nvarying vec3 vPool;\nvarying vec2 vPoolAt;\nvoid main() {')
      .replace('#include <color_fragment>', POOL_COLOR)
      .replace('#include <roughnessmap_fragment>', POOL_ROUGHNESS)
      .replace('#include <normal_fragment_maps>', POOL_NORMAL)
      .replace('#include <lights_physical_fragment>', POOL_SHINE);
  };
  material.customProgramCacheKey = () => 'blood';
  return material;
}
