// The runner's figure, before and after his road: he squats on a bale in the clerk's yard while the clerk talks, goes up
// the wall with the letter, and waits at the edge of the roof. chase.ts moves him from there.
import { Body } from '../ai/body';
import { headingTo, p2 } from '../ai/geometry';
import { REACH_UP } from '../characters/motion/climbClips';
import type { GameContext } from '../core/types';
import { riseAt } from '../player/reachUp';
import { COURT } from './clerkRoad';
import { DYE, seedOf } from './cast';

const LOOKS = seedOf({ person: 'man_dhoti', coat: DYE.ROSE, turban: DYE.INDIGO });
/**
 * Marigold on his head, back and waist. Arman goes in indigo and Kesho in red and white, and the man being chased must
 * not be taken for either, nor be lost against a red wall.
 */
const MARIGOLD = 0xeca414;
const DYES = { turban: MARIGOLD, sash: MARIGOLD, second: MARIGOLD };
const RUN = 3;
/** The wall is this many holds, each taken with one captured reach of this long, s. */
const HOLDS = 6;
const REACH_SECONDS = 0.8;
/** His root this far out from the wall's face as he climbs it, m. */
const OFF_THE_WALL = 0.1;
const FACING_WALL = Math.PI;
/** Off his bale and on the ground: a fall may end a hair over it, m. */
const DOWN = 0.01;

type Stage = 'sitting' | 'crossing' | 'climbing' | 'up' | 'gone';

export class CourtRunner {
  readonly body: Body;
  private stage: Stage = 'sitting';
  /** Holds taken, and the share of the next. */
  private climbed = 0;

  constructor(ctx: GameContext) {
    this.body = new Body(ctx, 'civilian', LOOKS, DYES);
    this.reset(false);
  }

  get seated(): boolean { return this.stage === 'sitting'; }
  get gone(): boolean { return this.stage === 'gone'; }
  /** On the roof over the yard. */
  get up(): boolean { return this.stage === 'up'; }

  /** Back on his bale, or `gone` already. */
  reset(gone: boolean): void {
    const [x, z] = COURT.runner;
    this.body.place(x, z, headingTo(p2(COURT.runner), p2(COURT.clerk)), COURT.seat);
    this.body.animate('kneel');
    this.stage = 'sitting';
    this.climbed = 0;
    this.body.character.root.visible = true;
    if (gone) this.vanish();
  }

  leave(): void {
    if (this.stage === 'sitting') this.stage = 'crossing';
  }

  /** At the edge of the roof, looking into the yard: from here on he is carried along his road. */
  takeUp(): void {
    const [x] = COURT.wallFoot;
    this.body.place(x, COURT.roof.z, 0, COURT.roof.y);
    this.body.carried = true;
    this.stage = 'up';
    this.body.character.root.visible = true;
  }

  vanish(): void {
    this.stage = 'gone';
    this.body.character.root.visible = false;
  }

  /** Lying where he was cut down. */
  lay([x, y, z]: readonly [number, number, number]): void {
    this.body.place(x, z, this.body.facing, y);
    this.body.kill();
    this.stage = 'gone';
    this.body.character.root.visible = true;
  }

  update(dt: number): void {
    const { body } = this;
    switch (this.stage) {
      case 'crossing':
        body.animate('run');
        if (body.stepAlongRoute(p2(COURT.wallFoot), RUN, dt) && body.position.y < DOWN) this.mount();
        break;
      case 'climbing':
        this.climb(dt);
        break;
      case 'up':
        body.animate('kneel');
        break;
      case 'gone':
        return;
    }
    body.update(dt);
  }

  private mount(): void {
    this.body.carried = true;
    this.body.position.z -= OFF_THE_WALL;
    this.stage = 'climbing';
  }

  /** One captured reach up after another, a hand leading each in turn. */
  private climb(dt: number): void {
    this.climbed += dt / REACH_SECONDS;
    const hold = Math.floor(this.climbed);
    if (hold >= HOLDS) return this.takeUp();
    const share = this.climbed - hold;
    const lead = hold % 2 ? 'L' : 'R';
    this.body.facing = FACING_WALL;
    this.body.position.y = ((hold + riseAt(REACH_UP[lead].rise, share)) / HOLDS) * COURT.roof.y;
    this.body.character.play(`reachUp${lead}`, { at: share * REACH_UP[lead].duration });
  }
}
