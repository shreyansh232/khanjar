// Knives lying in the world: ones Arman threw (picked up by walking over them or with E) and caches
// that refill his kit and restock after a while.
import { type Object3D, type Scene, Vector3 } from 'three';
import { knifeCacheProp } from '../characters/rangedProps';
import type { KnifeKit } from './throwing';
import { RANGED } from './tuning';

/** Lying knives kept in the world at most; the oldest is picked up by the dust. */
const MAX_LYING = 14;

interface Pickup {
  readonly mesh: Object3D;
  readonly position: Vector3;
  readonly cache: boolean;
  /** Seconds until an emptied cache restocks; 0 when it holds knives. */
  restock: number;
}

export class Pickups {
  private readonly list: Pickup[] = [];
  private readonly cacheProp = knifeCacheProp();

  constructor(private readonly scene: Scene) {}

  get lying(): number { return this.list.filter((p) => !p.cache).length; }
  get caches(): number { return this.list.filter((p) => p.cache && p.restock <= 0).length; }

  /** A knife that stopped moving: it stays where its mesh lies. */
  addKnife(mesh: Object3D): void {
    this.list.push({ mesh, position: mesh.position.clone(), cache: false, restock: 0 });
    const old = this.list.filter((p) => !p.cache);
    if (old.length > MAX_LYING) this.remove(old[0]);
  }

  /** A knife cache at `at` (feet position). */
  addCache(at: Vector3): void {
    const mesh = this.cacheProp.clone();
    mesh.position.copy(at);
    this.scene.add(mesh);
    this.list.push({ mesh, position: at.clone(), cache: true, restock: 0 });
  }

  /**
   * Picks up whatever lies within `reach` of `at` (same level) into `kit`; returns the knives taken. A full
   * kit leaves everything where it is.
   */
  collect(at: Vector3, reach: number, kit: KnifeKit): number {
    let taken = 0;
    for (const p of [...this.list]) {
      if (kit.full) break;
      if (p.cache && p.restock > 0) continue;
      if (Math.abs(p.position.y - at.y) > 1.5 || Math.hypot(p.position.x - at.x, p.position.z - at.z) > reach) continue;
      if (p.cache) {
        taken += kit.add(RANGED.knife.max);
        p.restock = RANGED.knife.cacheRespawn;
        p.mesh.visible = false;
      } else {
        taken += kit.add(1);
        this.remove(p);
      }
    }
    return taken;
  }

  update(dt: number): void {
    for (const p of this.list) {
      if (!p.cache || p.restock <= 0) continue;
      p.restock = Math.max(0, p.restock - dt);
      if (p.restock === 0) p.mesh.visible = true;
    }
  }

  clear(): void {
    for (const p of this.list) if (!p.cache) p.mesh.removeFromParent();
    for (let i = this.list.length - 1; i >= 0; i--) if (!this.list[i].cache) this.list.splice(i, 1);
    for (const p of this.list) {
      p.restock = 0;
      p.mesh.visible = true;
    }
  }

  private remove(p: Pickup): void {
    p.mesh.removeFromParent();
    this.list.splice(this.list.indexOf(p), 1);
  }
}
