// The runner who waits in the clerk's yard. He squats on a bale while the clerk talks, then goes up the wall with the
// letter and over the roofs. The chase is not built yet: once over, he is gone.
import { Body } from '../ai/body';
import { headingTo, p2 } from '../ai/geometry';
import type { GameContext } from '../core/types';
import { COURT } from './clerkRoad';
import { DYE, seedOf } from './cast';

const LOOKS = seedOf({ person: 'man_dhoti', coat: DYE.ROSE, turban: DYE.INDIGO });
const RUN = 3;
const CLIMB = 2.6;
const WALK = 1.6;
const FACING_WALL = Math.PI;
/** Off his bale and on the ground: a fall may end a hair over it, m. */
const DOWN = 0.01;

type Stage = 'sitting' | 'crossing' | 'climbing' | 'leaving' | 'gone';

export class CourtRunner {
  private readonly body: Body;
  private stage: Stage = 'sitting';

  constructor(ctx: GameContext) {
    this.body = new Body(ctx, 'civilian', LOOKS);
    this.reset(false);
  }

  get seated(): boolean { return this.stage === 'sitting'; }
  get gone(): boolean { return this.stage === 'gone'; }

  /** Back on his bale, or `gone` already. */
  reset(gone: boolean): void {
    const [x, z] = COURT.runner;
    this.body.place(x, z, headingTo(p2(COURT.runner), p2(COURT.clerk)), COURT.seat);
    this.body.animate('kneel');
    this.stage = gone ? 'gone' : 'sitting';
    this.body.character.root.visible = !gone;
  }

  leave(): void {
    if (this.stage === 'sitting') this.stage = 'crossing';
  }

  update(dt: number): void {
    const { body } = this;
    const { position } = body;
    switch (this.stage) {
      case 'sitting':
        body.update(dt);
        return;
      case 'crossing':
        body.animate('run');
        if (body.stepAlongRoute(p2(COURT.wallFoot), RUN, dt) && position.y < DOWN) this.stage = 'climbing';
        body.update(dt);
        return;
      case 'climbing':
        body.animate('climb');
        position.y = Math.min(COURT.roof.y, position.y + CLIMB * dt);
        if (position.y === COURT.roof.y) this.stage = 'leaving';
        break;
      case 'leaving':
        body.animate('walk');
        position.z -= WALK * dt;
        if (position.z <= COURT.roof.z) this.reset(true);
        break;
      case 'gone':
        return;
    }
    // Up the wall nothing is under his feet, so he is drawn without being let fall.
    body.character.root.rotation.y = FACING_WALL;
    body.character.update(dt);
  }
}
