// How a crowd voices fear: one startled outcry when trouble starts, then silence from this module for as long as the
// same trouble goes on (a fight asks the crowd to clear every second or so; it must not scream every time).

import { distanceXZ, type P2 } from './geometry';

/** A scare this close to one still fresh is the same commotion, m. */
const AREA = 30;
/** Seconds of peace before a new scare in the same area startles people again. */
const QUIET_SECONDS = 20;

export class ScareLog {
  private scares: { at: P2; age: number }[] = [];

  tick(dt: number): void {
    for (const scare of this.scares) scare.age += dt;
    this.scares = this.scares.filter((s) => s.age < QUIET_SECONDS);
  }

  /** Notes trouble at `at`; true when it is new trouble, worth an outcry. Ongoing trouble only stays fresh (and moves). */
  startles(at: P2): boolean {
    const same = this.scares.find((s) => distanceXZ(s.at, at) < AREA);
    if (!same) {
      this.scares.push({ at: { x: at.x, z: at.z }, age: 0 });
      return true;
    }
    same.age = 0;
    same.at = { x: at.x, z: at.z };
    return false;
  }

  clear(): void {
    this.scares = [];
  }
}
