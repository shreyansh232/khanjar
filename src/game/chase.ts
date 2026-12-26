// Step five of the contract: the runner has seen it and runs for the qila with Ghazanfar's letter. This starts the
// chase, moves his figure along the road ai/runner.ts runs, catches him or lets him through the gate, and remembers
// which it was. Nothing here fails the contract.
import { Vector3 } from 'three';
import type { Body } from '../ai/body';
import { distanceXZ, headingTo } from '../ai/geometry';
import { Runner } from '../ai/runner';
import { GROUND_CLIPS } from '../characters/motion/groundClips';
import type { Victim } from '../combat/arena';
import { COMBO } from '../combat/tuning';
import { events } from '../core/events';
import type { GameContext, Player, PlayerAction } from '../core/types';
import { LEAP } from '../player/actions';
import { momentAt } from '../player/groundMoves';
import type { CourtRunner } from './courtRunner';
import type { Interaction } from './interactions';
import { RUNNER_FROM, RUNNER_ROAD } from './runnerRoad';

const CRY = { who: 'Runner', text: 'Kesho-ji! Your bag!' };
/** He stands and cries out this long before he turns and runs, s. */
const CRY_SECONDS = 1.4;
/** At the cry the view goes up to him this long, so that it is plain where he is, s. */
const GLANCE_SECONDS = 1.2;
const LETTER = 'The son has been seen on the roofs. Do not sit where you are looked for. G.';
const LETTER_SECONDS = 10;
/** Near enough to lay hold of him, and near enough to reach out for him with E, m; on the same floor, m. */
const CAUGHT = 1.4;
const GRAB = 2.6;
const SAME_FLOOR = 1.2;
const CHEST = 1.2;
/** Both are down this long; he gives up the letter and is let go, s. */
const DOWN_SECONDS = 2.6;
/** Arman is beside him in this long, s, and kneels this far from him, m: side by side, so that the catch can be seen. */
const DIVE_SECONDS = 0.35;
const BESIDE = 0.8;
/** He lies this long before he is up on a knee, s. */
const LIES_SECONDS = 1.2;
/** He sits where he was let go until Arman is this far off, m. */
const LEFT_BEHIND = 25;
const BODY_REACH = 1.7;

/** 'waiting': not begun. */
type Phase = 'waiting' | 'crying' | 'running' | 'caught' | 'over';

export interface ChaseState {
  readonly phase: 'waiting' | 'running' | 'over';
  readonly letter: boolean;
  /** He reached the gate. */
  readonly warned: boolean;
  /** Where he lies, if he was killed. */
  readonly body: readonly [x: number, y: number, z: number] | null;
}

export class Chase {
  /** Ghazanfar's letter is in Arman's sash. */
  letter = false;
  warned = false;
  /** E at arm's length of him as he runs, or from a roof over him. */
  readonly grab: Interaction;
  /** E over his body. */
  readonly search: Interaction;
  private phase: Phase = 'waiting';
  private time = 0;
  private noteLeft = 0;
  /** Above 0 while Arman is off the ground, and after for as long as a press made up there is remembered, s. */
  private aloft = 0;
  private cried = false;
  private readonly road = new Runner(RUNNER_ROAD, RUNNER_FROM);
  private readonly look = new Vector3();
  private readonly eye = new Vector3();
  private readonly chest = new Vector3();

  constructor(
    private readonly ctx: GameContext, private readonly player: Player, private readonly figure: CourtRunner,
    private readonly toast: (text: string) => void,
  ) {
    const chase = this;
    this.grab = {
      id: 'catch', at: () => this.body.position, discoverAt: 0, label: 'Catch him', height: LEAP.maxDrop,
      get reach() { return chase.above() ? LEAP.reach : GRAB; },
      available: () => chase.phase === 'running' && !chase.road.airborne && (chase.level() || chase.above()),
      perform: () => this.seize(),
    };
    this.search = {
      id: 'letter', at: () => this.body.position, reach: BODY_REACH, discoverAt: 0, label: 'Take the letter',
      available: () => !chase.body.alive && !chase.letter,
      perform: () => {
        this.takeLetter();
        events.emit('sceneCue', { sound: 'cloth', at: this.body.position });
      },
    };
  }

  private get body(): Body { return this.figure.body; }

  /** The chase is on: from his cry until he is caught, through the gate or down. */
  get on(): boolean { return this.phase !== 'waiting' && this.phase !== 'over'; }
  get begun(): boolean { return this.phase !== 'waiting'; }
  /** Arman has him down: no time to be offering anyone a blade. */
  get holding(): boolean { return this.phase === 'caught'; }
  /** A blade or a knife can reach him. */
  get victim(): Body | null { return this.phase === 'crying' || this.phase === 'running' ? this.body : null; }
  get saying(): { who: string; text: string } | null { return this.phase === 'crying' && this.cried ? CRY : null; }
  /** The letter, to be read for a while once it is in his hand and the catch is over. */
  get note(): string | null { return this.noteLeft > 0 && this.phase !== 'crying' && this.phase !== 'caught' ? LETTER : null; }
  get position(): Vector3 { return this.body.position; }

  /** No blade for a passer-by: E hammered on the way over the roofs must not drop Arman on a stranger. */
  spares(who: Victim): boolean {
    return this.on && this.aloft > 0 && !!who.bystander && who !== this.body;
  }

  /** He has seen it from his roof. `cry`: there is a Kesho to cry it to. */
  begin(cry: boolean): void {
    this.phase = 'crying';
    this.time = 0;
    this.cried = cry;
    this.road.reset();
    this.figure.takeUp();
    if (cry) this.player.glance(GLANCE_SECONDS, this.body.position);
  }

  update(dt: number, watching: boolean): void {
    const { onRoof, mode } = this.player;
    this.aloft = onRoof || mode === 'air' || mode === 'climb' ? COMBO.remembers : this.aloft - dt;
    if (watching && this.note !== null) this.noteLeft -= dt;
    if (this.phase === 'waiting' || this.phase === 'over') return this.rest(dt);
    if (watching) {
      if (!this.body.alive) this.fallen();
      else if (this.phase === 'crying') this.cry(dt);
      else if (this.phase === 'running') this.run(dt);
      else this.letGo(dt);
    }
    this.body.update(dt);
  }

  reset(): void {
    this.phase = 'waiting';
    this.letter = this.warned = false;
    this.noteLeft = this.aloft = 0;
    this.road.reset();
  }

  snapshot(): ChaseState {
    const { letter, warned } = this;
    const { x, y, z } = this.body.position;
    const phase = this.phase === 'waiting' || this.phase === 'over' ? this.phase : this.phase === 'caught' ? 'over' : 'running';
    return { phase, letter, warned, body: this.body.alive ? null : [x, y, z] };
  }

  /** A chase kept while he ran begins again from the yard's roof: `begin` is told as it was the first time. */
  restore({ phase, letter, warned, body }: ChaseState): void {
    this.reset();
    this.letter = letter;
    this.warned = warned;
    if (phase !== 'over') return;
    this.phase = 'over';
    if (body) this.figure.lay(body);
    else this.figure.vanish();
  }

  /** Before it begins and after it ends he is only drawn: in the yard, sitting where he was let go, or lying. */
  private rest(dt: number): void {
    if (this.phase === 'waiting') return this.figure.update(dt);
    if (this.body.alive && distanceXZ(this.body.position, this.player.position) > LEFT_BEHIND) this.figure.vanish();
    if (!this.figure.gone) this.body.update(dt);
  }

  private cry(dt: number): void {
    const { body } = this;
    this.time += dt;
    body.animate('idle');
    body.turnTo(headingTo(body.position, this.player.position), dt);
    if (this.time >= CRY_SECONDS) this.phase = 'running';
  }

  private run(dt: number): void {
    const { road, body } = this;
    const event = road.step(dt, body.position.distanceTo(this.player.position));
    body.position.set(road.position.x, road.position.y, road.position.z);
    body.turnTo(road.heading, dt);
    this.pose();
    if (event === 'landed') body.character.absorb(road.impact);
    if (event === 'arrived') this.through();
    else if (!road.airborne && this.player.mode === 'ground' && this.level() && this.away() <= CAUGHT) this.catch();
  }

  /** The captured clip that goes with what he is doing. */
  private pose(): void {
    const { road, body } = this;
    const { travel, phase, duration } = GROUND_CLIPS.Start_Run;
    if (road.move === 'leap') body.animate('jump', true);
    else if (road.move === 'vault') body.character.play(road.vaultAnim, { at: road.moment });
    else if (road.move === 'roll') body.animate('roll', true);
    else if (road.move === 'stumble') this.glanceBack();
    else if (road.covered < travel[travel.length - 1]) {
      body.character.play('startRun', { at: Math.min(duration, momentAt(GROUND_CLIPS.Start_Run, road.covered)) });
      body.character.stepFrom(phase);
    } else {
      body.animate('run');
      body.character.lookAt(null);
    }
  }

  /** Far ahead, he catches his foot at an edge and looks back for his man: this way, it says. */
  private glanceBack(): void {
    this.body.animate('idle');
    this.look.copy(this.player.position).y += 1.5;
    this.body.character.lookAt(this.look);
  }

  private away(): number {
    return distanceXZ(this.body.position, this.player.position);
  }

  private level(): boolean {
    return Math.abs(this.body.position.y - this.player.position.y) < SAME_FLOOR;
  }

  /** On a roof over him with nothing between: from here he is dropped on. */
  private above(): boolean {
    const drop = this.player.position.y - this.body.position.y;
    if (drop < SAME_FLOOR || drop > LEAP.maxDrop) return false;
    this.eye.copy(this.player.position).y += CHEST;
    this.chest.copy(this.body.position).y += CHEST;
    return this.ctx.collision.lineOfSight(this.eye, this.chest);
  }

  /** E was for catching him, never for a blade: from above Arman comes down on him. */
  private seize(): void {
    if (this.above()) this.player.performLeapStrike(this.body.position, () => this.catch());
    else this.catch();
  }

  private catch(): void {
    this.phase = 'caught';
    this.time = 0;
    this.body.animate('die', true);
    this.player.perform(this.bearDown(), true);
    this.player.glance(DOWN_SECONDS);
    this.takeLetter();
    events.emit('sceneCue', { sound: 'cloth', at: this.body.position });
  }

  /** Arman goes down with him, and kneels at his side while he gives it up. */
  private bearDown(): PlayerAction {
    const from = this.player.position.clone();
    const to = this.atHisSide();
    const face = headingTo(to, this.body.position);
    const position = new Vector3();
    let time = 0;
    return {
      update: (dt) => {
        time += dt;
        position.lerpVectors(from, to, Math.min(1, time / DIVE_SECONDS));
        return { position, face, anim: time < 0.6 ? 'land' : 'kneel', done: time >= DOWN_SECONDS };
      },
    };
  }

  /** Where Arman comes to rest: at whichever side of him has floor, or behind him where the way is narrow. */
  private atHisSide(): Vector3 {
    const { x, y, z } = this.body.position;
    const { heading } = this.road;
    const side = [1, -1]
      .map((sign) => new Vector3(x + Math.cos(heading) * BESIDE * sign, y, z - Math.sin(heading) * BESIDE * sign))
      .find((at) => Math.abs(this.ctx.collision.groundAt(at.x, at.z, y + 0.5, 0.2) - y) < 0.15);
    return side ?? new Vector3(x - Math.sin(heading) * BESIDE, y, z - Math.cos(heading) * BESIDE);
  }

  private letGo(dt: number): void {
    this.time += dt;
    if (this.time > LIES_SECONDS) {
      this.body.animate('kneel');
      this.body.turnTo(headingTo(this.body.position, this.player.position), dt);
    }
    if (this.time >= DOWN_SECONDS) this.phase = 'over';
  }

  private takeLetter(): void {
    this.letter = true;
    this.noteLeft = LETTER_SECONDS;
  }

  private through(): void {
    this.phase = 'over';
    this.warned = true;
    this.figure.vanish();
    this.toast('Mukund has been warned.');
  }

  /** Cut down: he falls to whatever is under him, the letter on him. */
  private fallen(): void {
    this.phase = 'over';
    this.body.carried = false;
  }
}
