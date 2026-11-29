// Clears the set for close shots: passers-by (crowd, patrols) who come within a radius of the action are
// hidden while a scene plays, so nobody walks through a face-to-face moment. Everyone is put back after.
import type { Object3D, Scene as ThreeScene } from 'three';
import type { Vec3 } from './keyframes';

/** Characters are recognised by their rig (every one has a pelvis bone). */
const RIG_BONE = 'pelvis';

export class ClearSet {
  private people: Object3D[] = [];
  /** Hidden people and whether each was visible before. */
  private readonly hidden = new Map<Object3D, boolean>();

  /** Takes note of everyone in the world except `keep` (the actors the scene is about). */
  open(scene: ThreeScene, keep: readonly Object3D[]): void {
    this.close();
    this.people = scene.children.filter((child) => !keep.includes(child) && child.getObjectByName(RIG_BONE));
  }

  /** Hides whoever is within `radius` of `center` now; shows again anyone who has walked away. */
  update(center: Vec3, radius: number): void {
    for (const person of this.people) {
      const near = Math.hypot(person.position.x - center[0], person.position.z - center[2]) < radius;
      if (near && !this.hidden.has(person)) {
        this.hidden.set(person, person.visible);
        person.visible = false;
      } else if (!near && this.hidden.has(person)) {
        person.visible = this.hidden.get(person)!;
        this.hidden.delete(person);
      }
    }
  }

  close(): void {
    for (const [person, visible] of this.hidden) person.visible = visible;
    this.hidden.clear();
    this.people = [];
  }
}
