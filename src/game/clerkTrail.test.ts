import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext, Player } from '../core/types';
import { addLayoutColliders } from '../world/colliders';
import { ClerkTrail } from './clerkTrail';

const DT = 1 / 30;
const collision = new CollisionWorld();
addLayoutColliders(collision);

function character() {
  const root = new Object3D();
  const pelvis = new Object3D();
  pelvis.name = 'pelvis';
  pelvis.position.y = 1;
  root.add(pelvis);
  const nothing = () => undefined;
  return { root, play: nothing, matchSpeed: nothing, standOn: nothing, onFootfall: nothing, lookAt: nothing, update: nothing };
}

/** The trail with nobody else about, and Arman out on the maidan. */
function trail() {
  const ctx = { collision, camera: new PerspectiveCamera(), scene: { add: () => undefined }, characters: { create: character } } as unknown as GameContext;
  const player = { position: new Vector3(-62, 0, 0), gait: 'idle', mode: 'ground', onRoof: false } as unknown as Player;
  const made = new ClerkTrail({ ctx, player, around: [], streetGuards: [], toast: () => undefined });
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) made.update(DT, 'follow', true, false);
  };
  return { made, run };
}

describe('the runner in the yard', () => {
  it('waits on his bale while nothing has happened', () => {
    const { made, run } = trail();
    run(5);
    expect(made.runner.seated).toBe(true);
  });

  it('is up at once and over the wall when the clerk is struck down', () => {
    const { made, run } = trail();
    made.kesho.body.kill();
    run(DT);
    expect(made.runner.seated).toBe(false);
    run(10);
    expect(made.runner.gone).toBe(true);
  });

  it('is not back on his bale beside a dead man after a fall', () => {
    const { made, run } = trail();
    made.kesho.body.kill();
    run(DT);
    made.restore(made.snapshot());
    expect(made.runner.gone).toBe(true);
  });
});
