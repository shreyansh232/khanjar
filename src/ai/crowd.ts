// Everyone in the streets: the bazaar's strollers and the rings by its stalls, always there, and the people of the other
// quarters, who come and go with the camera (districtFolk.ts). Fights and bodies send them all running.
import { Vector3 } from 'three';
import { events } from '../core/events';
import type { GameContext } from '../core/types';
import { CROWD_PATHS } from '../world/layout';
import { Body } from './body';
import { Ring, Strollers, type CrowdGroup, type Flights } from './crowdGroups';
import { CROWD_TUNING, planChatters, planClusters, separate } from './crowdPlan';
import { DistrictFolk } from './districtFolk';
import { distanceXZ, type P2 } from './geometry';
import { ScareLog } from './scares';

const CROWD_SEED = 1656;
/** Panic: how long civilians run from a scare, how fast, and how far they look ahead to steer. */
const FLEE_SECONDS = 5;
const FLEE_SPEED = 3.6;
const FLEE_LOOKAHEAD = 4;
/** A runner covering less than this share of his stride is up against something, and turns this much, rad. */
const HELD = 0.3;
const SWERVE = Math.PI / 2;

export class Crowd {
  /** The bazaar's own groups. */
  private readonly groups: readonly CrowdGroup[];
  private readonly bodies: readonly Body[];
  private readonly folk: DistrictFolk;
  private readonly flights: Flights = new Map();
  private readonly scares = new ScareLog();

  constructor(private readonly ctx: GameContext) {
    const stroll = planClusters(CROWD_SEED).map((plan) => {
      const group = new Strollers(ctx, CROWD_PATHS[plan.path], plan, this.flights);
      group.fill(plan.members.map((m) => new Body(ctx, 'civilian', m.seed)));
      return group;
    });
    const chat = planChatters(CROWD_SEED).map((place) => {
      const group = new Ring(ctx, [place], this.flights);
      group.fill([new Body(ctx, 'civilian', place.seed)]);
      return group;
    });
    this.groups = [...stroll, ...chat];
    this.bodies = this.groups.flatMap((g) => g.bodies);
    this.folk = new DistrictFolk(ctx, this.flights);
  }

  /** Set while the machine cannot keep up: fewer people go out into the quarters. */
  set strained(strained: boolean) {
    this.folk.strained = strained;
  }

  /** Feet positions of every living civilian (live references). */
  get positions(): readonly Vector3[] {
    return this.living.map((b) => b.position);
  }

  /** Civilians still standing — the ones the player can strike. */
  get living(): readonly Body[] {
    return [...this.bodies, ...this.folk.present].filter((b) => b.alive);
  }

  /** Civilians within `radius` of `at` run from it. Only the start of a commotion draws an outcry, from the nearest of them. */
  panic(at: P2, radius: number): void {
    let nearest: Body | null = null;
    for (const body of this.living) {
      const distance = distanceXZ(body.position, at);
      if (distance > radius) continue;
      if (!nearest || distance < distanceXZ(nearest.position, at)) nearest = body;
      this.flights.set(body, { from: { x: at.x, z: at.z }, left: FLEE_SECONDS, swerve: this.flights.get(body)?.swerve ?? 0 });
    }
    if (!nearest || !this.scares.startles(at)) return;
    const p = nearest.position;
    events.emit('civilianScream', { at: { x: p.x, y: p.y + 1.6, z: p.z } });
  }

  /** How many civilians are running from a scare (for tests and the HUD). */
  get fleeing(): number {
    return this.flights.size;
  }

  /** `obstacles` (player, guards, target) push civilians aside without being pushed. */
  update(dt: number, obstacles: readonly P2[]): void {
    this.scares.tick(dt);
    this.flee(dt);
    for (const group of this.groups) group.update(dt);
    this.folk.update(dt);
    separate(this.positions, obstacles, CROWD_TUNING.personalSpace);
    for (const body of this.bodies) body.update(dt);
    for (const body of this.folk.present) body.update(dt);
  }

  reset(): void {
    this.flights.clear();
    this.scares.clear();
    for (const group of this.groups) group.reset();
    this.folk.reset();
  }

  private flee(dt: number): void {
    for (const [body, flight] of this.flights) {
      flight.left -= dt;
      if (flight.left <= 0 || !body.alive) {
        this.flights.delete(body);
        continue;
      }
      const { x, z } = body.position;
      const heading = Math.atan2(x - flight.from.x, z - flight.from.z) + flight.swerve;
      body.dash(this.ctx.collision, { x: x + Math.sin(heading) * FLEE_LOOKAHEAD, z: z + Math.cos(heading) * FLEE_LOOKAHEAD }, FLEE_SPEED, dt);
      // Up against something: try one side, then the other, then farther round, rather than run on the spot.
      if (distanceXZ(body.position, { x, z }) < FLEE_SPEED * dt * HELD) flight.swerve = flight.swerve > 0 ? -flight.swerve : SWERVE - flight.swerve;
      body.animate('run');
    }
  }
}
