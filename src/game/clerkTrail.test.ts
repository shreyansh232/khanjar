import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext, Player } from '../core/types';
import { events } from '../core/events';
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
  const made = new ClerkTrail({ ctx, player, around: [], streetGuards: [], armed: [], toast: () => undefined });
  const run = (seconds: number, dt = DT) => {
    for (let t = 0; t < seconds; t += dt) made.update(dt, 'follow', true, false);
  };
  return { made, run, player };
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

  it('gets over it at any frame rate', () => {
    const { made, run } = trail();
    const stuck: number[] = [];
    for (let fps = 20; fps <= 240; fps += 0.5) {
      made.runner.reset(false);
      made.runner.leave();
      run(10, 1 / fps);
      if (!made.runner.gone) stuck.push(fps);
    }
    expect(stuck).toEqual([]);
  });

  it('is not back on his bale beside a dead man after a fall', () => {
    const { made, run } = trail();
    made.kesho.body.kill();
    run(DT);
    made.restore(made.snapshot());
    expect(made.runner.gone).toBe(true);
  });
});

describe('just after the lift', () => {
  /** Beside him, the pass just taken; `press` is a tap of E, and says whether it got through to the fight. */
  function lifted() {
    const { made, player } = trail();
    player.position.copy(made.kesho.position).x += 1;
    made.interaction.perform();
    const play = (seconds: number) => { for (let t = 0; t < seconds; t += DT) made.holdBlade(DT, { consume: () => undefined, wasPressed: () => false }); };
    const press = () => {
      let through = true;
      made.holdBlade(DT, { consume: (code) => { through &&= code !== 'KeyE'; }, wasPressed: () => true });
      return through;
    };
    return { made, player, play, press };
  }

  it('takes a second press of E, and lets a strike meant later through', () => {
    const { made, play, press } = lifted();
    expect([press(), made.sparing]).toEqual([false, true]);
    play(1.6);
    expect([press(), made.sparing]).toEqual([true, false]);
  });

  it('spares him afresh as the scene of the seal hands back, so no press that ended it is a strike', () => {
    const { made, play, press } = lifted();
    play(1.6);
    events.emit('cutsceneEnd', { scene: 'seal', skipped: true });
    expect([press(), made.sparing]).toEqual([false, true]);
  });

  it('leaves a press away from him alone', () => {
    const { player, press } = lifted();
    player.position.x += 5;
    expect(press()).toBe(true);
  });
});

describe('his marker', () => {
  const step = { id: 'courtyard', title: '', text: '', goal: null } as const;

  it('points him out from across the yard and leaves off within reach', () => {
    const { made, player } = trail();
    const goal = () => made.goal(step, player.position, false)?.label ?? null;
    player.position.copy(made.kesho.position).x += 8;
    expect(goal()).toBe('Kesho');
    player.position.x -= 6;
    expect(goal()).toBeNull();
  });
});
