// Rai Mukund sees a fight in his courtyard: he must get somewhere on his own feet, and come back to his round after.
import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext, Player } from '../core/types';
import { addLayoutColliders } from '../world/colliders';
import { FORT_PLAN } from '../world/fortPlan';
import type { Vec2 } from '../world/layout';
import { distanceXZ, p2 } from './geometry';
import type { Guard } from './guards';
import { pathfinderFor } from './pathfinder';
import { Target } from './target';

const STEP = 1 / 30;
/** His round, begun by the fountain so that he has the fight in plain view. */
const ROUND: readonly Vec2[] = [[-143.5, 4], [-150, 8]];
/** A fight south of the fountain: of his two places to run, the daftar is the farther. */
const FIGHT = new Vector3(-150, 0, -5);

const character = () => ({ root: new Object3D(), play: () => undefined, matchSpeed: () => undefined, standOn: () => undefined, onFootfall: () => undefined, update: () => undefined });

/**
 * A quarter of a minute of fighting, then quiet. `waiting` puts the man who started it on the spot Mukund runs
 * for, once the fight is over.
 */
function flee(waiting: boolean) {
  const collision = new CollisionWorld();
  addLayoutColliders(collision);
  const ctx = { collision, camera: new PerspectiveCamera(), scene: { add: () => undefined }, characters: { create: character } } as unknown as GameContext;
  const mark = new Target(ctx, ROUND, FORT_PLAN.targetRefuge, new Set());
  const player = { position: FIGHT.clone() } as unknown as Player;
  const guard = { alive: true, state: 'alert', position: new Vector3(-148, 0, -3) };
  const nearest = () => FORT_PLAN.targetRefuge.map(p2).reduce((a, b) => (distanceXZ(mark.position, a) < distanceXZ(mark.position, b) ? a : b));
  let reached = false;
  let highest = 0;
  let calmed = Infinity;
  for (let t = 0; t < 90 && calmed === Infinity; t += STEP) {
    if (t > 2 && waiting) {
      // The farther from the fight, so this is where he went.
      const goal = FORT_PLAN.targetRefuge.map(p2).reduce((a, b) => (distanceXZ(FIGHT, a) > distanceXZ(FIGHT, b) ? a : b));
      player.position.set(goal.x, 0, goal.z);
    }
    if (t > 2) guard.state = 'patrol';
    pathfinderFor(collision).tick();
    mark.update(STEP, [guard as unknown as Guard], player);
    reached ||= distanceXZ(mark.position, nearest()) < 1.2;
    highest = Math.max(highest, mark.position.y);
    if (t > 2 && !mark.fleeing) calmed = t;
  }
  for (let t = 0; t < 60; t += STEP) {
    pathfinderFor(collision).tick();
    mark.update(STEP, [], { position: new Vector3(0, 0, 0) } as unknown as Player);
  }
  const fromRound = Math.min(...ROUND.map((point) => distanceXZ(mark.position, p2(point))));
  return { reached, calmed, highest, fromRound };
}

describe('Mukund running from a fight', () => {
  it('gets to his refuge, calms down there and walks back to his round', () => {
    const { reached, calmed, highest, fromRound } = flee(false);
    expect(reached).toBe(true);
    // A marble contractor does not take to the ramparts.
    expect(highest).toBeLessThan(1.5);
    expect(calmed).toBeLessThan(60);
    // Somewhere on the round again, between its two points.
    expect(fromRound).toBeLessThan(5);
  });

  it('stops there and comes back even with a man waiting on the very spot', () => {
    const { calmed } = flee(true);
    expect(calmed).toBeLessThan(60);
  });
});
