// What a warned qila changes: two more men stand in the audience hall, and its sentries read a stranger sooner.
import type { Guard } from '../ai/guards';

const SHARPER = 4 / 3;

export class WarnedFort {
  private warned = false;
  private readonly sentries: ReadonlySet<Guard>;

  constructor(sentries: readonly Guard[], private readonly hall: readonly Guard[]) {
    this.sentries = new Set(sentries);
    this.man(false);
  }

  update(warned: boolean): void {
    if (warned !== this.warned) this.man(warned);
  }

  /** How much faster than usual `guard` becomes sure of a stranger. */
  sharpness(guard: Guard): number {
    return this.warned && this.sentries.has(guard) ? SHARPER : 1;
  }

  private man(warned: boolean): void {
    this.warned = warned;
    for (const guard of this.hall) guard.station(warned);
  }
}
