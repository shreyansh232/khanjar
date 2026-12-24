// Clears the set for close shots: passers-by (crowd, patrols) who come within a radius of the action are
// hidden while a scene plays, so nobody walks through a face-to-face moment. Everyone is put back after.
import type { Object3D } from 'three';
import type { Vec3 } from './keyframes';

/** Characters are recognised by their rig (every one has a pelvis bone). */
const RIG_BONE = 'pelvis';

export class ClearSet {
  private scene: Object3D | null = null;
  private keep: readonly Object3D[] = [];
  private people: Object3D[] = [];
  private counted = 0;
  /** Whoever is held back now, and how to let him go. */
  private readonly heldBack = new Map<Object3D, () => void>();

  /** Takes note of everyone in the world except `keep` (the actors the scene is about). */
  open(scene: Object3D, keep: readonly Object3D[]): void {
    this.close();
    this.scene = scene;
    this.keep = keep;
    this.look();
  }

  /** Hides whoever is within `radius` of `center` now; shows again anyone who has walked away. */
  update(center: Vec3, radius: number): void {
    if (this.scene && this.scene.children.length !== this.counted) this.look();
    for (const person of this.people) {
      const near = Math.hypot(person.position.x - center[0], person.position.z - center[2]) < radius;
      if (near && !this.heldBack.has(person)) this.heldBack.set(person, holdBack(person));
      else if (!near) this.letGo(person);
    }
  }

  close(): void {
    for (const person of [...this.heldBack.keys()]) this.letGo(person);
    this.scene = null;
    this.people = [];
  }

  /** The city goes on filling while a scene plays: whoever joins it is noted too. */
  private look(): void {
    const { children } = this.scene!;
    this.counted = children.length;
    this.people = children.filter((child) => !this.keep.includes(child) && child.getObjectByName(RIG_BONE));
  }

  private letGo(person: Object3D): void {
    this.heldBack.get(person)?.();
    this.heldBack.delete(person);
  }
}

/**
 * Keeps `person` out of the picture. The crowd goes on calling people in and sending them home meanwhile: that is only
 * noted, and holds once he is let go, so nobody appears in the scene and nobody is left standing after it.
 */
function holdBack(person: Object3D): () => void {
  let wanted = person.visible;
  Object.defineProperty(person, 'visible', { configurable: true, enumerable: true, get: () => false, set: (shown: boolean) => { wanted = shown; } });
  return () => { Object.defineProperty(person, 'visible', { configurable: true, enumerable: true, writable: true, value: wanted }); };
}
