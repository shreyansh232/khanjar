// How far a noise went: a faint ring that runs out along the ground to the edge of its reach, and is gone.
import { Mesh, MeshBasicMaterial, RingGeometry, type Scene } from 'three';

const SECONDS = 0.7;
const OPACITY = 0.3;
/** Off the ground by this, so that it lies on a paving stone and not in it, m. */
const LIFT = 0.07;

export class NoiseRing {
  private readonly mesh = new Mesh(
    new RingGeometry(0.975, 1, 64).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: '#f1e3c2', transparent: true, depthWrite: false }),
  );
  private age = SECONDS;
  private reach = 0;

  constructor(scene: Scene) {
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  show(at: { x: number; y: number; z: number }, reach: number): void {
    // Running feet would start it over at every step: one ring of a size is let run first.
    if (reach === this.reach && this.age < SECONDS * 0.8) return;
    this.mesh.position.set(at.x, at.y + LIFT, at.z);
    this.reach = reach;
    this.age = 0;
    this.update(0);
  }

  update(dt: number): void {
    this.age = Math.min(SECONDS, this.age + dt);
    const share = this.age / SECONDS;
    this.mesh.visible = share < 1;
    this.mesh.scale.setScalar(this.reach * (1 - (1 - share) ** 3));
    this.mesh.material.opacity = OPACITY * (1 - share * share);
  }
}
