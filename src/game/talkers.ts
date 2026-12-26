// The people whose talk is worth overhearing, standing about in pairs. They face each other, take turns with their
// hands, and leave when blades come out.
import type { Vector3 } from 'three';
import { Body } from '../ai/body';
import type { GameContext } from '../core/types';
import type { Overheard } from './eavesdrop';
import type { Lead } from './leads';

/** First seed for their looks, clear of the crowd's and the porters'. */
const SEED = 620;
/** They break off when anyone is this close with a blade out, m. */
const SKITTISH = 14;

interface Pair { readonly lead: Lead; readonly bodies: readonly Body[]; gone: boolean }

export class Talkers {
  /** Where those who are still there stand: company to hide in, and to be walked round. */
  readonly standing: Vector3[] = [];
  private readonly pairs: Pair[];

  constructor(ctx: GameContext, leads: readonly Lead[]) {
    this.pairs = leads.filter((l) => !l.present).map((lead, i) => ({
      lead, gone: false, bodies: lead.speakers.map((speaker, s) => new Body(ctx, 'civilian', speaker.seed ?? SEED + i * 2 + s)),
    }));
    this.reset();
  }

  /** Whether the people of a lead are still there to be overheard. */
  readonly present = (lead: Lead): boolean => !this.pairs.some((p) => p.lead === lead && p.gone);

  reset(): void {
    this.standing.length = 0;
    this.standing.push(...this.pairs.flatMap((p) => p.bodies.map((b) => b.position)));
    for (const pair of this.pairs) {
      pair.gone = false;
      pair.bodies.forEach((body, i) => {
        const [x, z] = pair.lead.speakers[i].at;
        const [ox, oz] = pair.lead.speakers[1 - i].at;
        body.place(x, z, Math.atan2(ox - x, oz - z));
        body.character.root.visible = true;
        body.animate('idle');
      });
    }
  }

  update(dt: number, hearing: Overheard | null, fight: { readonly x: number; readonly z: number } | null): void {
    for (const pair of this.pairs) {
      const [first] = pair.bodies;
      if (fight && Math.hypot(first.position.x - fight.x, first.position.z - fight.z) < SKITTISH) this.leave(pair);
      if (pair.gone) continue;
      pair.bodies.forEach((body, i) => {
        // Whoever has the line talks; when nobody is near enough to hear, the first of them does.
        const speaking = hearing?.lead === pair.lead ? hearing.line.who === i : i === 0;
        body.animate(speaking ? 'talk' : 'idle');
        body.update(dt);
      });
    }
  }

  private leave(pair: Pair): void {
    pair.gone = true;
    for (const { position } of pair.bodies) {
      const at = this.standing.indexOf(position);
      if (at >= 0) this.standing.splice(at, 1);
    }
    for (const body of pair.bodies) body.character.root.visible = false;
  }
}
