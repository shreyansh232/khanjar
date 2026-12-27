// The way out. Once Rai Mukund is dead the qila wakes from the body outward (rouse.ts) and the net draws in on Arman
// until he is home: the drum, men told where to look, and for whoever sent her up, a pigeon over the quietest door.
import type { Guard } from '../ai/guards';
import { events } from '../core/events';
import type { GameContext, Player } from '../core/types';
import { GATE_FRONT, insideWalls, WAYS_IN, type Place, type WayIn } from './places';
import { helped, Rouse, searchesAt, type Death } from './rouse';
import { Wheeling, type WayOut } from './wheeling';

/**
 * Every third call of the drum someone near him is told where he was seen: one man first, then more each time. As long
 * as nobody has seen him since the death, they are only told which part of the fort to turn over.
 */
const DRUMS_PER_HINT = 3;
const MOST_HINTED = 3;
const HINT_RANGE = 45;
const VAGUE = 15;
/** A man who cries out over a body this near to where Mukund fell has found Mukund, m. */
const FOUND_WITHIN = 14;

export interface EscapeDeps {
  readonly ctx: GameContext;
  readonly player: Player;
  readonly guards: readonly Guard[];
  /** The opportunities taken so far, in order. */
  readonly performed: () => readonly string[];
  /** The pigeon was sent up on this attempt. */
  readonly flown: () => boolean;
  readonly toast: (text: string) => void;
}

export class Escape {
  private readonly rouse = new Rouse<Guard>();
  private readonly wheel: Wheeling;
  private death: Death | null = null;
  private drums = 0;
  /** Someone has been sure of him since the death. */
  private sighted = false;

  constructor(private readonly deps: EscapeDeps) {
    this.wheel = new Wheeling(deps.ctx.scene);
    events.on('alert', ({ cause, at }) => {
      if (!this.death) return;
      if (cause === 'sight') this.sighted = true;
      else if (cause === 'body' && Math.hypot(at.x - this.death.at.x, at.z - this.death.at.z) < FOUND_WITHIN) this.rouse.found();
    });
  }

  /** The alarm drum has sounded. */
  get drumming(): boolean { return this.drums > 0; }

  /** The way out she says is quietest, or null. */
  get quiet(): WayIn | null { return this.wheel.over; }

  /** The doors he can leave by: the wall is there for whoever wants it. */
  waysOut(): WayOut[] {
    const open: readonly WayIn[] = this.deps.performed().includes('postern') ? ['gate', 'drain', 'postern'] : ['gate', 'drain'];
    return open.map((id) => ({ id, at: WAYS_IN[id].at }));
  }

  killed(death: Death): void {
    this.death = death;
    this.wake(death);
  }

  /** Again from the body: the same death, told afresh. */
  resume(): void {
    if (this.death) this.wake(this.death);
  }

  /** He is alive again. */
  reset(): void {
    this.stop();
    this.death = null;
    this.drums = 0;
  }

  stop(): void {
    this.rouse.stop();
    this.wheel.stop();
  }

  /** `outside`: he is past the walls, and she has no more to tell him. */
  update(dt: number, outside: boolean): void {
    const { hearers, drum } = this.rouse.update(dt);
    const { death } = this;
    if (!death) return;
    for (const guard of hearers) {
      if (guard.alive && !guard.aware) tell(guard, () => guard.searchAround(searchesAt(death, guard.position)));
    }
    if (drum) this.drum(outside);
    if (outside) this.wheel.stop();
    else this.wheel.update(dt, this.waysOut(), this.deps.guards);
  }

  private wake(death: Death): void {
    this.drums = 0;
    this.sighted = !death.unseen;
    const garrison = this.deps.guards.filter((g) => g.alive);
    this.rouse.start(death, garrison, (g) => g.position.x > GATE_FRONT.x - 30 && g.position.x < GATE_FRONT.x + 12);
    // Going on from outside, the hunt is up already.
    const help = insideWalls(this.deps.player.position) ? helped(death) : null;
    if (help) this.deps.toast(help);
  }

  /** `outside`: the hunt in the city finds its own way (hunt.ts), with no word of where he is. */
  private drum(outside: boolean): void {
    events.emit('sceneCue', { sound: 'drum', at: { x: GATE_FRONT.x, y: 14, z: 0 } });
    this.drums++;
    if (this.drums === 1 && this.deps.flown()) {
      this.wheel.start(GATE_FRONT);
      this.deps.toast('The pigeon is up over the walls. She keeps to where it is quiet');
    }
    if (!outside && this.drums % DRUMS_PER_HINT === 0) this.drawIn(Math.min(MOST_HINTED, this.drums / DRUMS_PER_HINT));
  }

  /** Sends the nearest `men` who have lost him the right way. */
  private drawIn(men: number): void {
    const { position } = this.deps.player;
    const distance = (g: Guard): number => Math.hypot(g.position.x - position.x, g.position.z - position.z);
    const lost = this.deps.guards.filter((g) => g.alive && !g.aware && distance(g) < HINT_RANGE).sort((a, b) => distance(a) - distance(b));
    for (const guard of lost.slice(0, men)) {
      tell(guard, () => (this.sighted ? guard.alert({ ...position }) : guard.searchAround(somewhereNear(position))));
    }
  }
}

/** Someone calls it across to him. */
function tell({ position: { x, y, z } }: Guard, act: () => void): void {
  act();
  events.emit('alert', { at: { x, y: y + 1.6, z }, cause: 'shout' });
}

/** A place `VAGUE` metres off, in any direction. */
function somewhereNear({ x, y, z }: Place): Place {
  const angle = Math.random() * Math.PI * 2;
  return { x: x + Math.sin(angle) * VAGUE, y, z: z + Math.cos(angle) * VAGUE };
}
