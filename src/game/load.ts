// The porters' sacks by the carts on the maidan: Arman takes one up, and one let go lies where it fell until it is taken
// again. portering.ts says what makes him let go.
import { type Mesh, type Scene, Vector3 } from 'three';
import { SACK_REST, sackProp } from '../characters/sack';
import { LOAD } from '../characters/shouldered';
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
/** It lands this far to his right, m, having turned this far round, rad; it falls this fast, m/s². */
const ASIDE = 0.55;
const TURNED = 0.5;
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
  private readonly sacks: Mesh[];
  private held: number | null = null;
  private lifting = 0;
  private lowering = 0;
  private falling: { sack: Mesh; floor: number; speed: number; over: Vector3 } | null = null;

  constructor(scene: Scene, private readonly collision: CollisionWorld, private readonly player: Player) {
    this.sacks = HEAP.map(() => sackProp());
    scene.add(...this.sacks);
    this.interactions = this.sacks.map((sack, i): Interaction => ({
      id: `sack${i}`, at: () => sack.position, label: 'Take up a load', reach: REACH, discoverAt: -1, last: true,
      available: () => !this.carried && !this.busy && this.falling?.sack !== sack, perform: () => this.take(i),
    }));
    this.reset();
  }

  get carried(): boolean { return this.held !== null; }
  /** Bent over one, getting it up or setting it down. */
  get busy(): boolean { return this.lifting > 0 || this.lowering > 0; }

  /** The sack lying nearest `from`. */
  nearest(from: Vector3): Vector3 {
    const lying = this.sacks.filter((s) => s.visible);
    return lying.reduce((best, s) => (s.position.distanceTo(from) < best.distanceTo(from) ? s.position : best), lying[0].position);
  }

  update(dt: number): void {
    this.lifting = Math.max(0, this.lifting - dt);
    if (this.lowering > 0) {
      this.lowering = Math.max(0, this.lowering - dt);
      if (this.lowering === 0) this.drop();
    }
    const fall = this.falling;
    if (!fall) return;
    fall.speed += GRAVITY * dt;
    fall.sack.position.addScaledVector(fall.over, dt);
    fall.sack.position.y = Math.max(fall.floor, fall.sack.position.y - fall.speed * dt);
    if (fall.sack.position.y > fall.floor) return;
    this.falling = null;
    events.emit('sceneCue', { sound: 'cloth', at: fall.sack.position });
  }

  /** A dip of the knees and the shoulder, both hands to it, and it is off. */
  putDown(): void {
    if (this.held === null || this.busy) return;
    this.lowering = LOAD.lower;
    this.player.character.lowerLoad();
  }

  /** Off his shoulder from where it is, to fall at his right side. */
  drop(): void {
    this.lowering = 0;
    if (this.held === null) return;
    const sack = this.sacks[this.held];
    this.held = null;
    const { x, y, z } = this.player.position;
    if (!this.player.character.loadAt(sack.position)) sack.position.set(x, y + 1.5, z);
    this.player.character.shoulder(false);
    let [toX, toZ] = [x - Math.cos(this.player.yaw) * ASIDE, z + Math.sin(this.player.yaw) * ASIDE];
    // With a wall at his side it comes down at his feet instead.
    if (!this.collision.lineOfSight(new Vector3(x, y + 0.5, z), new Vector3(toX, y + 0.5, toZ))) [toX, toZ] = [x, z];
    sack.rotation.set(0, this.player.yaw + TURNED, 0);
    sack.visible = true;
    const floor = this.collision.groundAt(toX, toZ, y + 0.4, 0.2) + SACK_REST;
    const lasts = Math.sqrt((2 * Math.max(0.1, sack.position.y - floor)) / GRAVITY);
    this.falling = { sack, floor, speed: 0, over: new Vector3((toX - sack.position.x) / lasts, 0, (toZ - sack.position.z) / lasts) };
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
    this.lifting = this.lowering = 0;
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
