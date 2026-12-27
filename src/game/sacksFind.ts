// The find: he goes down on his heels by the open sack under the marble, takes up what is in it, puts it to his mouth,
// and knows. The silence while he tastes it is the scene.
import { Vector3 } from 'three';
import type { ActionStep, LimbTargets, Player, PlayerAction } from '../core/types';
import { OPEN_SACK, SLAB_EDGE } from '../world/fortCartLoad';
import { SACKS } from './places';
import { Speech, type Spoken } from './speech';

const LINES: readonly Spoken[] = [
  // Nothing is said until what is on his fingers has been at his mouth.
  { who: 'Arman', text: 'Salt …', after: 2.8 },
  { who: 'Arman', text: 'No. Saltpetre. This is gunpowder.', after: 1.2 },
  { who: 'Arman', text: 'Forty carts of marble. And one cart of war.', after: 0.4 },
];
/** He is on his feet again, and free to go, as the last line begins, s. */
const UP = 8.6;
/** When the right hand is in the sack, leaves it for his mouth, and goes back, s. */
const HAND = { reach: [0.5, 1.2], raise: [1.8, 2.5], lower: [5.4, 6.2], away: [7.6, 8.3] } as const;
/** His hips as he kneels, above and behind where he stands, m (he faces north throughout). */
const SEAT = { y: 0.49, z: -0.3 } as const;
/** Which way his back goes from his hips, up and forward: as he kneels, and bent over the sack to reach into it. */
const BACK = { kneeling: [0.42, 0.26], bent: [0.26, 0.44] } as const;
/** To his place before the open sack, s. */
const DOWN = 0.5;
/** The lens stands at his right side, so that the mouth of the sack and his own are both in sight, s and m. */
const GLANCE = 9;
const LENS = { x: -1.6, y: 1.6, z: -0.35 } as const;

const HEAD = new Vector3();
const between = (t: number, [from, to]: readonly [number, number]): number => Math.min(1, Math.max(0, (t - from) / (to - from)));
const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

export class SacksFind {
  private readonly speech = new Speech();
  private cancelled = false;

  constructor(private readonly player: Player) {}

  get saying(): Spoken | null { return this.speech.saying; }
  /** Not yet heard out. */
  get busy(): boolean { return this.speech.busy; }

  begin(): void {
    this.cancelled = false;
    const from = this.player.position.clone();
    const spot = new Vector3(SACKS.x - 0.5, from.y, SACKS.z - 0.78);
    this.player.perform(this.kneeling(from, spot));
    this.player.glance(GLANCE, undefined, {
      eye: new Vector3(spot.x + LENS.x, from.y + LENS.y, spot.z + LENS.z),
      at: new Vector3(spot.x - 0.05, from.y + 0.75, spot.z + 0.35),
    });
    this.speech.say(LINES);
  }

  /** Cut short: a blade is out, or the world has been put back. */
  stop(): void {
    this.cancelled = true;
    this.speech.hush();
  }

  update(dt: number): void {
    this.speech.update(dt);
  }

  private kneeling(from: Vector3, spot: Vector3): PlayerAction {
    let t = 0;
    // The wrist stops just above the powder, so that the fingers are in it.
    const sack = new Vector3(SACKS.x + OPEN_SACK.x + 0.02, from.y + OPEN_SACK.y + 0.04, SACKS.z + OPEN_SACK.z - 0.05);
    const edge = new Vector3(SACKS.x + SLAB_EDGE.x, from.y + SLAB_EDGE.y + 0.03, SACKS.z + SLAB_EDGE.z);
    const limbs: LimbTargets = { handL: edge, handR: new Vector3(), share: {}, firm: true };
    const pelvis = new Vector3();
    const chest = new Vector3();
    const step: ActionStep = { position: from.clone(), face: 0, anim: 'kneel', limbs, done: false };
    return {
      update: (dt) => {
        t += dt;
        (step.position as Vector3).lerpVectors(from, spot, Math.min(1, t / DOWN));
        limbs.share!.handL = limbs.share!.handR = between(t, HAND.reach) * (1 - between(t, HAND.away));
        // Over the sack to reach in, upright again to taste, and over once more to put the rest back.
        const bend = between(t, HAND.reach) * (1 - between(t, HAND.raise) + between(t, HAND.lower));
        const down = t < HAND.away[0];
        pelvis.copy(step.position as Vector3);
        pelvis.y += SEAT.y;
        pelvis.z += SEAT.z;
        chest.set(pelvis.x, pelvis.y + mix(BACK.kneeling[0], BACK.bent[0], bend), pelvis.z + mix(BACK.kneeling[1], BACK.bent[1], bend));
        limbs.pelvis = down ? pelvis : undefined;
        limbs.chest = down ? chest : undefined;
        const head = this.player.character.root.getObjectByName('Head');
        if (head) head.getWorldPosition(HEAD);
        // The wrist a little under and before his mouth, so that the fingers reach it.
        HEAD.set(HEAD.x - 0.06, HEAD.y - 0.1, HEAD.z + 0.14);
        limbs.handR!.copy(sack).lerp(HEAD, between(t, HAND.raise) * (1 - between(t, HAND.lower)));
        step.anim = t < HAND.away[0] ? 'kneel' : 'idle';
        step.done = this.cancelled || t >= UP;
        return step;
      },
    };
  }
}
