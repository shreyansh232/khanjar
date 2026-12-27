// The find: he goes down on his heels by the sacks at the north wall, opens one, puts what is in it to his mouth,
// and knows. The pause while he tastes it is the scene.
import { Vector3 } from 'three';
import type { ActionStep, LimbTargets, Player, PlayerAction } from '../core/types';
import { SACKS } from './places';
import { Speech, type Spoken } from './speech';

const LINES: readonly Spoken[] = [
  { who: 'Arman', text: 'Salt …', after: 0.9 },
  // His hand is at his mouth, and for a second there is nothing.
  { who: 'Arman', text: 'No. Saltpetre. This is gunpowder.', after: 1.7 },
  { who: 'Arman', text: 'Forty carts of marble. And one cart of war.', after: 0.4 },
];
/** He is on his feet again, and free to go, as the last line begins, s. */
const UP = 7.2;
/** Where he gets down, this far south of the sacks' middle, and as far along them as he came. */
const BACK = 1.05;
const ALONG = 0.8;
/** When the right hand is in the sack, leaves it for his mouth, and goes back, s. */
const HAND = { reach: [0.4, 1.3], raise: [2.1, 2.8], lower: [4.2, 4.8], away: [6.1, 6.7] } as const;
/** The view comes round to his side this long, s, looking across him. */
const GLANCE = 6.4;

const HEAD = new Vector3();
const between = (t: number, [from, to]: readonly [number, number]): number => Math.min(1, Math.max(0, (t - from) / (to - from)));

export class SacksFind {
  private readonly speech = new Speech();
  private cancelled = false;

  constructor(private readonly player: Player) {}

  get saying(): Spoken | null { return this.speech.saying; }

  begin(): void {
    this.cancelled = false;
    const from = this.player.position.clone();
    const spot = { x: SACKS.x + Math.max(-ALONG, Math.min(ALONG, from.x - SACKS.x)), y: from.y, z: SACKS.z - BACK };
    this.player.perform(this.kneeling(from, spot));
    this.player.glance(GLANCE, new Vector3(spot.x + 3, from.y - 0.6, spot.z));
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

  private kneeling(from: Vector3, spot: { x: number; y: number; z: number }): PlayerAction {
    let t = 0;
    const sack = new Vector3(spot.x - 0.17, 0.9, spot.z + 0.62);
    const limbs: LimbTargets = { handL: new Vector3(spot.x + 0.22, 0.93, spot.z + 0.56), handR: new Vector3(), share: {}, firm: true };
    const step: ActionStep = { position: { ...from }, face: 0, anim: 'kneel', limbs, done: false };
    return {
      update: (dt) => {
        t += dt;
        const near = Math.min(1, t / 0.4);
        step.position!.x = from.x + (spot.x - from.x) * near;
        step.position!.z = from.z + (spot.z - from.z) * near;
        const on = between(t, HAND.reach) * (1 - between(t, HAND.away));
        limbs.share!.handL = limbs.share!.handR = on;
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
