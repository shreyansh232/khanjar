// The porters' sacks by the carts on the maidan: Arman takes one up, and one let go lies where it fell until it is taken
// again. portering.ts says what makes him let go.
import { type Group, type Scene, Vector3 } from 'three';
import { SACK_REST, sackProp } from '../characters/shouldered';
import type { CollisionWorld } from '../core/collision';
import { events } from '../core/events';
import type { Player, PlayerAction } from '../core/types';
import type { Interaction } from './interactions';

/** Where they lie at the start, by the cart and clear of the porters' way: x, z, and which way round. */
const HEAP: readonly (readonly [x: number, z: number, yaw: number])[] = [[-61.3, 3.9, 0.3], [-62.1, 3.5, -0.9], [-60.9, 3.2, 1.5]];
const REACH = 1.6;
/** His hand is on it this long after E, and he has it up this long after, s. */
const GRIP_AT = 0.45;
const UP_AT = 0.9;
/** It leaves his shoulder this high and lands this far to his right, m; it falls this fast, m/s². */
const SHOULDER = 1.55;
const ASIDE = 0.55;
const GRAVITY = 9.8;

export type SackPlaces = readonly (readonly [x: number, y: number, z: number, yaw: number])[];
export interface LoadState {
  readonly sacks: SackPlaces;
  /** The sack on his shoulder. */
  readonly held: number | null;
}

export class Load {
  /** E over any sack that lies on the ground. */
  readonly interactions: readonly Interaction[];
  private readonly sacks: Group[];
  private held: number | null = null;
  private lifting = 0;
  private falling: { sack: Group; floor: number; speed: number } | null = null;

  constructor(scene: Scene, private readonly collision: CollisionWorld, private readonly player: Player) {
    this.sacks = HEAP.map(() => sackProp());
    scene.add(...this.sacks);
    this.interactions = this.sacks.map((sack, i): Interaction => ({
      id: `sack${i}`, at: () => sack.position, label: 'Take up a load', reach: REACH, discoverAt: -1,
      available: () => !this.carried && !this.busy && this.falling?.sack !== sack, perform: () => this.take(i),
    }));
    this.reset();
  }

  get carried(): boolean { return this.held !== null; }
  /** Bent over one, getting it up. */
  get busy(): boolean { return this.lifting > 0; }

  /** The sack lying nearest `from`. */
  nearest(from: Vector3): Vector3 {
    const lying = this.sacks.filter((s) => s.visible);
    return lying.reduce((best, s) => (s.position.distanceTo(from) < best.distanceTo(from) ? s.position : best), lying[0].position);
  }

  update(dt: number): void {
    this.lifting = Math.max(0, this.lifting - dt);
    const fall = this.falling;
    if (!fall) return;
    fall.speed += GRAVITY * dt;
    fall.sack.position.y = Math.max(fall.floor, fall.sack.position.y - fall.speed * dt);
    if (fall.sack.position.y > fall.floor) return;
    this.falling = null;
    events.emit('sceneCue', { sound: 'cloth', at: fall.sack.position });
  }

  /** Off his shoulder, to lie at his right side. */
  drop(): void {
    if (this.held === null) return;
    const sack = this.sacks[this.held];
    this.held = null;
    this.player.character.shoulder(false);
    const { x, y, z } = this.player.position;
    const yaw = this.player.yaw;
    let [toX, toZ] = [x - Math.cos(yaw) * ASIDE, z + Math.sin(yaw) * ASIDE];
    // With a wall at his side it comes down at his feet instead.
    if (!this.collision.lineOfSight(new Vector3(x, y + 0.5, z), new Vector3(toX, y + 0.5, toZ))) [toX, toZ] = [x, z];
    sack.position.set(toX, y + SHOULDER, toZ);
    sack.rotation.set(0, yaw + 0.5, 0);
    sack.visible = true;
    this.falling = { sack, floor: this.collision.groundAt(toX, toZ, y + 0.4, 0.2) + SACK_REST, speed: 0 };
  }

  reset(): void {
    this.restore({ sacks: HEAP.map(([x, z, yaw]) => [x, SACK_REST, z, yaw] as const), held: null });
  }

  snapshot(): LoadState {
    return { sacks: this.sacks.map((s) => [s.position.x, s.position.y, s.position.z, s.rotation.y] as const), held: this.held };
  }

  restore({ sacks, held }: LoadState): void {
    sacks.forEach(([x, y, z, yaw], i) => {
      this.sacks[i].position.set(x, y, z);
      this.sacks[i].rotation.set(0, yaw, 0);
      this.sacks[i].visible = i !== held;
    });
    this.held = held;
    this.lifting = 0;
    this.falling = null;
    this.player.character.shoulder(false);
    if (held !== null) this.player.character.shoulder(true);
  }

  private take(i: number): void {
    const sack = this.sacks[i];
    const { x, z } = this.player.position;
    const face = Math.atan2(sack.position.x - x, sack.position.z - z);
    const lift = liftIt(face, () => {
      this.held = i;
      sack.visible = false;
      this.player.character.shoulder(true, sack.position);
      events.emit('sceneCue', { sound: 'cloth', at: sack.position });
    });
    if (this.player.perform(lift)) this.lifting = UP_AT + 0.1;
  }
}

/** Down to it, hands on it, and up. */
function liftIt(face: number, grip: () => void): PlayerAction {
  let time = 0;
  let gripped = false;
  return {
    update: (dt) => {
      time += dt;
      if (!gripped && time >= GRIP_AT) {
        gripped = true;
        grip();
      }
      return { position: null, face, anim: gripped ? 'idle' : 'kneel', done: time >= UP_AT };
    },
  };
}
