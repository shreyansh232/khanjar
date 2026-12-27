// The hunt in the city: when the bar shows, when the men are sent, and where they are sent.
import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Guard } from '../ai/guards';
import type { Player } from '../core/types';
import { Hunt } from './hunt';
import { GATE_FRONT } from './places';

const INSIDE = new Vector3(-100, 0, 0);
const OUTSIDE = new Vector3(-40, 0, 0);

function man(id: number, x: number) {
  const made = {
    id, alive: true, archetype: 'regular', position: new Vector3(x, 0, 0), seesHim: false, engaged: false, state: 'patrol' as string, aware: false,
    alert: vi.fn(() => { made.state = 'alert'; made.aware = true; }),
    searchAround: vi.fn(() => { made.state = 'search'; }),
  };
  return made;
}

function city() {
  const player = { position: INSIDE.clone(), onRoof: false };
  const captain = man(0, -70);
  const other = man(1, -72);
  const hunt = new Hunt({ player: player as unknown as Player, guards: [captain, other] as unknown as Guard[], captain: captain as unknown as Guard });
  const run = (seconds: number, raised = false): void => {
    for (let t = 0; t < seconds - 1e-9; t += 0.1) hunt.update(0.1, { raised, inFight: false });
  };
  return { player, captain, other, hunt, run };
}

describe('the hunt', () => {
  it('counts from when he is first out of the walls, with a bar that is not shown inside them', () => {
    const { player, hunt, run } = city();
    run(30);
    expect(hunt.bar).toBeNull();
    player.position.copy(OUTSIDE);
    run(10);
    expect(hunt.lost).toBe(false);
    expect(hunt.bar!.share).toBeCloseTo(0.5, 1);
    run(10.2);
    expect(hunt.lost).toBe(true);
    player.position.copy(INSIDE);
    expect(hunt.bar).toBeNull();
  });

  it('empties the bar while anyone has him in sight', () => {
    const { player, other, hunt, run } = city();
    player.position.copy(OUTSIDE);
    run(15);
    other.seesHim = true;
    run(0.1);
    expect(hunt.bar).toEqual({ share: 0, seen: true });
  });

  it('sends nobody until the fort knows, then to the road before the gate if nobody has seen him', () => {
    const { player, captain, other, run } = city();
    player.position.copy(OUTSIDE);
    run(5);
    expect(captain.alert).not.toHaveBeenCalled();
    run(0.1, true);
    for (const hunter of [captain, other]) expect(hunter.alert).toHaveBeenCalledWith(expect.objectContaining({ x: GATE_FRONT.x, z: GATE_FRONT.z }));
  });

  it('has a man whose search has run out look round where Arman was last seen', () => {
    const { player, other, run } = city();
    player.position.copy(OUTSIDE);
    other.seesHim = true;
    run(1);
    other.seesHim = false;
    run(6, true);
    other.state = 'patrol';
    other.aware = false;
    run(1, true);
    expect(other.searchAround).toHaveBeenCalled();
  });
});
