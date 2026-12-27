// Zorawar on his way to a door: where he stands, and when he says his piece.
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Guard } from '../ai/guards';
import type { Player } from '../core/types';
import { Captain } from './captain';
import { DOORS } from './captainRules';

const DOOR = DOORS.gate!.at;

function met() {
  const guard = {
    alive: true, engaged: false, position: new Vector3(-90, 0, 0), held: null as object | null,
    canSee: () => true, hold(post: object | null) { guard.held = post; },
  };
  const player = { position: new Vector3(-86, 0, 6) };
  const captain = new Captain({
    player: player as unknown as Player, guard: guard as unknown as Guard, open: () => ['gate', 'drain'], pass: () => false,
  });
  return { guard, player, captain };
}

describe('Zorawar', () => {
  it('stays on his round until the fort knows', () => {
    const { guard, captain } = met();
    captain.update(0.1, false);
    expect(guard.held).toBeNull();
    expect(captain.making).toBeNull();
  });

  it('says nothing to a man he is only running past, and his line once he stands in the door', () => {
    const { guard, captain } = met();
    captain.update(0.1, true);
    expect(captain.making).toBe('gate');
    expect(captain.saying).toBeNull();
    guard.position.set(DOOR.x, 0, DOOR.z);
    captain.update(0.1, true);
    expect(captain.saying?.text).toMatch(/Nobody came in by my gate/);
    captain.update(10, true);
    captain.update(0.1, true);
    expect(captain.saying).toBeNull();
  });

  it('says it over his blade to a man who comes at him on the way', () => {
    const { guard, captain } = met();
    guard.engaged = true;
    captain.update(0.1, true);
    expect(captain.saying).not.toBeNull();
  });

  it('is let loose once Arman is outside the walls', () => {
    const { guard, player, captain } = met();
    captain.update(0.1, true);
    player.position.set(-40, 0, 0);
    captain.update(0.1, true);
    expect(guard.held).toBeNull();
    expect(captain.making).toBeNull();
  });
});
