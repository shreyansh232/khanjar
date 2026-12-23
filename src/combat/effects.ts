// Cheap melee feedback: blood and spark bursts (one pooled point cloud), blood pools under the fallen,
// the lock ring under the current target, a glint on a winding-up blade, and the camera's jolt with a blow.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, DoubleSide, Mesh,
  MeshBasicMaterial, type PerspectiveCamera, Points, PointsMaterial, RingGeometry, type Scene, Sprite, SpriteMaterial,
  Vector3,
} from 'three';

const PARTICLES = 160;
const GRAVITY = 9;
const POOLS = 12;
const BLOOD = new Color(0x6e0b0b);
const SPARK = new Color(0xffd27a);
const LOCK_GOLD = new Color(0xecc970);
const LOCK_DANGER = new Color(0xd2402a);
const GLINT_TIME = 0.22;
/** Glints alive at once (melee wind-ups and archers' drawn arrows). */
const GLINTS = 4;
/** The camera's spring after a jolt: how quickly it returns, 1/s, and how much it swings past. */
const JOLT = { rate: 24, damping: 0.55 } as const;

export type Burst = 'blood' | 'sparks';

export class Effects {
  private readonly positions = new Float32Array(PARTICLES * 3);
  private readonly colors = new Float32Array(PARTICLES * 3);
  private readonly velocity = new Float32Array(PARTICLES * 3);
  private readonly life = new Float32Array(PARTICLES);
  private readonly points: Points;
  private next = 0;
  private readonly pools: Mesh[] = [];
  private poolNext = 0;
  private readonly ring: Mesh;
  private readonly glints: Sprite[] = [];
  private readonly glintLeft = new Float32Array(GLINTS);
  private glintNext = 0;
  /** Where a blow has knocked the camera to, and how fast it moves, m and m/s. */
  private readonly jolt = new Vector3();
  private readonly joltRate = new Vector3();

  constructor(scene: Scene) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new BufferAttribute(this.colors, 3));
    this.points = new Points(geometry, new PointsMaterial({
      size: 0.07, vertexColors: true, transparent: true, map: dotTexture(), alphaTest: 0.2, depthWrite: false,
    }));
    this.points.frustumCulled = false;
    this.positions.fill(-1000);
    const poolMaterial = new MeshBasicMaterial({
      color: 0x4a0606, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    });
    for (let i = 0; i < POOLS; i++) {
      const pool = new Mesh(new CircleGeometry(1, 18).rotateX(-Math.PI / 2), poolMaterial);
      pool.visible = false;
      this.pools.push(pool);
    }
    this.ring = new Mesh(new RingGeometry(0.5, 0.58, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({
      color: LOCK_GOLD, transparent: true, opacity: 0.75, depthWrite: false, side: DoubleSide,
    }));
    this.ring.visible = false;
    const glintMaterial = new SpriteMaterial({
      map: glintTexture(), blending: AdditiveBlending, transparent: true, depthWrite: false, depthTest: false,
    });
    for (let i = 0; i < GLINTS; i++) {
      const glint = new Sprite(glintMaterial);
      glint.visible = false;
      this.glints.push(glint);
    }
    scene.add(this.points, this.ring, ...this.glints, ...this.pools);
  }

  burst(kind: Burst, at: Vector3, count = kind === 'blood' ? 18 : 14): void {
    const colour = kind === 'blood' ? BLOOD : SPARK;
    const speed = kind === 'blood' ? 2.2 : 3.5;
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % PARTICLES;
      this.positions.set([at.x, at.y, at.z], i * 3);
      this.colors.set([colour.r, colour.g, colour.b], i * 3);
      const yaw = Math.random() * Math.PI * 2;
      const up = 0.5 + Math.random();
      const s = speed * (0.4 + Math.random() * 0.6);
      this.velocity.set([Math.sin(yaw) * s, up * s * 0.8, Math.cos(yaw) * s], i * 3);
      this.life[i] = 0.35 + Math.random() * 0.3;
    }
  }

  /** A dark pool spreading under a body. */
  pool(at: Vector3): void {
    const pool = this.pools[this.poolNext];
    this.poolNext = (this.poolNext + 1) % POOLS;
    pool.position.set(at.x, at.y + 0.02, at.z);
    pool.scale.setScalar(0.05);
    pool.visible = true;
  }

  /** The lock ring under `feet` (null hides it); `danger` while that enemy winds up. */
  lock(feet: Vector3 | null, danger: boolean): void {
    this.ring.visible = feet !== null;
    if (!feet) return;
    this.ring.position.set(feet.x, feet.y + 0.03, feet.z);
    (this.ring.material as MeshBasicMaterial).color.copy(danger ? LOCK_DANGER : LOCK_GOLD);
  }

  /** A flash of light on a blade about to swing. */
  flash(at: Vector3, size = 1): void {
    const slot = this.glintNext;
    this.glintNext = (slot + 1) % GLINTS;
    this.glints[slot].position.copy(at);
    this.glints[slot].userData.size = size;
    this.glintLeft[slot] = GLINT_TIME;
  }

  /** Jolts the camera about `amount` m along `way` (ground plane): it goes with the blow and springs back. */
  kick(way: { x: number; z: number }, amount: number): void {
    const speed = (amount * JOLT.rate * 2) / (Math.hypot(way.x, way.z) || 1);
    this.joltRate.set(way.x * speed, -amount * JOLT.rate * 0.5, way.z * speed);
  }

  clear(): void {
    for (const pool of this.pools) pool.visible = false;
    this.life.fill(0);
    this.positions.fill(-1000);
    this.jolt.set(0, 0, 0);
    this.joltRate.set(0, 0, 0);
    this.glintLeft.fill(0);
  }

  /** Advances particles and pools; jolts `camera` (call after the camera has been placed this frame). */
  update(dt: number, camera: PerspectiveCamera): void {
    this.stepParticles(dt);
    for (const pool of this.pools) if (pool.visible && pool.scale.x < 0.7) pool.scale.setScalar(pool.scale.x + dt * 0.35);
    this.glints.forEach((glint, i) => {
      this.glintLeft[i] = Math.max(0, this.glintLeft[i] - dt);
      glint.visible = this.glintLeft[i] > 0;
      glint.scale.setScalar(0.5 * (glint.userData.size ?? 1) * Math.sin((this.glintLeft[i] / GLINT_TIME) * Math.PI));
    });
    this.springBack(dt);
    camera.position.add(this.jolt);
  }

  private springBack(dt: number): void {
    const { rate, damping } = JOLT;
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120);
      this.joltRate.addScaledVector(this.jolt, -rate * rate * step).multiplyScalar(1 - 2 * damping * rate * step);
      this.jolt.addScaledVector(this.joltRate, step);
    }
  }

  private stepParticles(dt: number): void {
    for (let i = 0; i < PARTICLES; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.positions[i * 3 + 1] = -1000;
        continue;
      }
      this.velocity[i * 3 + 1] -= GRAVITY * dt;
      for (let k = 0; k < 3; k++) this.positions[i * 3 + k] += this.velocity[i * 3 + k] * dt;
    }
    (this.points.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (this.points.geometry.getAttribute('color') as BufferAttribute).needsUpdate = true;
  }
}

/** A soft round dot, so particles read as droplets and embers rather than squares. */
function dotTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const g = canvas.getContext('2d');
  if (g) {
    const dot = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    dot.addColorStop(0, 'rgba(255,255,255,1)');
    dot.addColorStop(0.6, 'rgba(255,255,255,0.9)');
    dot.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = dot;
    g.fillRect(0, 0, 32, 32);
  }
  return new CanvasTexture(canvas);
}

/** A four-pointed star of light, drawn once. */
function glintTexture(): CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) {
    const glow = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'rgba(255,250,230,1)');
    glow.addColorStop(0.25, 'rgba(255,220,150,0.6)');
    glow.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, size, size);
    g.fillStyle = 'rgba(255,255,240,0.95)';
    g.beginPath();
    g.moveTo(32, 0); g.lineTo(35, 29); g.lineTo(64, 32); g.lineTo(35, 35);
    g.lineTo(32, 64); g.lineTo(29, 35); g.lineTo(0, 32); g.lineTo(29, 29);
    g.closePath();
    g.fill();
  }
  return new CanvasTexture(canvas);
}
