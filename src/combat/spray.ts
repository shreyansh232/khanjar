// Blood, sparks and dust: one pooled set of small quads flying under gravity. Sparks skip off the ground; blood stops.
import {
  DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, type Scene, type Vector3,
} from 'three';
import { SPRAY_FRAGMENT, SPRAY_VERTEX } from '../render/shaders/spray';
import { noiseTexture } from '../world/surfaces';

export type SprayKind = 'blood' | 'sparks' | 'dust';

interface Habit {
  readonly code: number;
  /** Fastest and slowest launch (m/s), and how much of it goes up. */
  readonly speed: readonly [number, number];
  readonly rise: number;
  readonly size: readonly [number, number];
  readonly life: readonly [number, number];
  readonly gravity: number;
  /** Share of speed lost to the air each second. */
  readonly drag: number;
  /** Share of fall kept as bounce. */
  readonly bounce: number;
}

const HABITS: Record<SprayKind, Habit> = {
  blood: { code: 0, speed: [0.6, 3.4], rise: 0.45, size: [0.006, 0.022], life: [0.45, 0.8], gravity: 9.8, drag: 0.6, bounce: 0 },
  sparks: { code: 1, speed: [2, 8], rise: 0.4, size: [0.004, 0.009], life: [0.18, 0.55], gravity: 9.8, drag: 1.6, bounce: 0.45 },
  dust: { code: 2, speed: [0.2, 1.1], rise: 0.25, size: [0.10, 0.22], life: [0.7, 1.5], gravity: -0.12, drag: 2.6, bounce: 0 },
};
const COUNT = 320;

export class Spray {
  private readonly centre = new Float32Array(COUNT * 3);
  private readonly velocity = new Float32Array(COUNT * 3);
  private readonly look = new Float32Array(COUNT * 4);
  private readonly life = new Float32Array(COUNT);
  private readonly floor = new Float32Array(COUNT);
  private readonly habit: Habit[] = Array.from({ length: COUNT }, () => HABITS.blood);
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private next = 0;
  private flying = 0;

  constructor(scene: Scene) {
    const quad = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    for (const [name, array, size] of [['aCentre', this.centre, 3], ['aVelocity', this.velocity, 3], ['aLook', this.look, 4]] as const) {
      geometry.setAttribute(name, new InstancedBufferAttribute(array, size).setUsage(DynamicDrawUsage));
    }
    this.mesh = new Mesh(geometry, new ShaderMaterial({
      uniforms: { uNoise: { value: noiseTexture() } }, vertexShader: SPRAY_VERTEX, fragmentShader: SPRAY_FRAGMENT, transparent: true, depthWrite: false,
    }));
    this.mesh.frustumCulled = false;
    this.clear();
    scene.add(this.mesh);
  }

  /** Throws `count` specks from `at`, mostly along `along` when given; `ground` is where they land. */
  burst(kind: SprayKind, at: Vector3, count: number, ground: number, along?: Vector3): void {
    const habit = HABITS[kind];
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (i + 1) % COUNT;
      const yaw = Math.random() * Math.PI * 2;
      const speed = between(habit.speed) * (kind === 'blood' ? Math.random() ** 0.7 : 1);
      const lead = along ? speed * 0.9 : 0;
      this.centre.set([at.x, at.y, at.z], i * 3);
      this.velocity.set([
        Math.sin(yaw) * speed * 0.6 + (along?.x ?? 0) * lead, (Math.random() * 1.3 - 0.2) * habit.rise * speed + (along?.y ?? 0) * lead,
        Math.cos(yaw) * speed * 0.6 + (along?.z ?? 0) * lead,
      ], i * 3);
      this.look.set([habit.code, 0, between(habit.size), Math.random()], i * 4);
      this.life[i] = between(habit.life);
      this.floor[i] = ground;
      this.habit[i] = habit;
    }
    this.flying = Math.max(this.flying, habit.life[1]);
  }

  update(dt: number): void {
    this.mesh.visible = this.flying > 0;
    if (!this.mesh.visible) return;
    this.flying -= dt;
    for (let i = 0; i < COUNT; i++) if (this.look[i * 4 + 1] < 1) this.step(i, dt);
    for (const name of ['aCentre', 'aVelocity', 'aLook']) this.mesh.geometry.getAttribute(name).needsUpdate = true;
  }

  clear(): void {
    for (let i = 0; i < COUNT; i++) this.look[i * 4 + 1] = 1;
    this.flying = 0;
  }

  private step(i: number, dt: number): void {
    const { gravity, drag, bounce } = this.habit[i];
    const [x, y, z] = [i * 3, i * 3 + 1, i * 3 + 2];
    const kept = Math.exp(-drag * dt);
    this.velocity[y] -= gravity * dt;
    for (const k of [x, y, z]) {
      this.velocity[k] *= kept;
      this.centre[k] += this.velocity[k] * dt;
    }
    this.look[i * 4 + 1] = Math.min(1, this.look[i * 4 + 1] + dt / this.life[i]);
    if (this.centre[y] > this.floor[i] || gravity < 0) return;
    this.centre[y] = this.floor[i] + 0.005;
    if (bounce) this.velocity[y] = Math.abs(this.velocity[y]) * bounce;
    else this.look[i * 4 + 1] = 1;
  }
}

function between([low, high]: readonly [number, number]): number {
  return low + Math.random() * (high - low);
}
