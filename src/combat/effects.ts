// What a fight leaves in the air and on the ground: blood, sparks and dust (spray.ts), pools under the fallen
// (bloodPools.ts), the lock ring under the current target, a glint on a winding-up blade, and the camera's jolt with a blow.
import {
  AdditiveBlending, CanvasTexture, Color, DoubleSide, Mesh, MeshBasicMaterial, type PerspectiveCamera, RingGeometry, type Scene, Sprite,
  SpriteMaterial, Vector3,
} from 'three';
import { BloodPools } from './bloodPools';
import { Spray, type SprayKind } from './spray';

const LOCK_GOLD = new Color(0xecc970);
const LOCK_DANGER = new Color(0xd2402a);
const GLINT_TIME = 0.22;
/** Glints alive at once (melee wind-ups and archers' drawn arrows). */
const GLINTS = 4;
/** The camera's spring after a jolt: how quickly it returns, 1/s, and how much it swings past. */
const JOLT = { rate: 24, damping: 0.55 } as const;
/** Specks thrown by a burst when the caller does not say. */
const SPECKS: Record<Burst, number> = { blood: 34, sparks: 22, dust: 7 };
/** Bursts happen at chest height; this far below is where the specks land (m). */
const CHEST = 1.25;

export type Burst = SprayKind;

export class Effects {
  private readonly spray: Spray;
  private readonly pools: BloodPools;
  private readonly ring: Mesh;
  private readonly glints: Sprite[] = [];
  private readonly glintLeft = new Float32Array(GLINTS);
  private glintNext = 0;
  /** Where a blow has knocked the camera to, and how fast it moves, m and m/s. */
  private readonly jolt = new Vector3();
  private readonly joltRate = new Vector3();

  constructor(scene: Scene) {
    this.spray = new Spray(scene);
    this.pools = new BloodPools(scene);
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
    scene.add(this.ring, ...this.glints);
  }

  /** Throws specks from a point at chest height, or from `drop` metres above where they land. */
  burst(kind: Burst, at: Vector3, count = SPECKS[kind], drop = CHEST): void {
    this.spray.burst(kind, at, count, at.y - drop);
  }

  /** Blood spreading under a body. */
  pool(at: Vector3): void {
    this.pools.add(at);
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
    this.pools.clear();
    this.spray.clear();
    this.jolt.set(0, 0, 0);
    this.joltRate.set(0, 0, 0);
    this.glintLeft.fill(0);
  }

  /** Advances specks and pools; jolts `camera` (call after the camera has been placed this frame). */
  update(dt: number, camera: PerspectiveCamera): void {
    this.spray.update(dt);
    this.pools.update(dt);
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
