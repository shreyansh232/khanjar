import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { Escape, type EscapeDeps } from './escape';

describe('the way out', () => {
  it('says what helps him when Mukund falls and from the body again, but not once he goes on from outside the walls', () => {
    const said: string[] = [];
    const player = { position: { x: -136, y: 0, z: -17 } };
    const escape = new Escape({
      ctx: { scene: new Scene() }, player, guards: [], performed: () => [], flown: () => false, toast: (text: string) => said.push(text),
    } as unknown as EscapeDeps);
    escape.killed({ at: player.position, unseen: true, indoors: false, done: new Set() });
    expect(said).toEqual(['Nobody saw. They have not found him yet']);
    escape.resume();
    expect(said).toHaveLength(2);
    player.position = { x: -44, y: 0, z: 0 };
    escape.resume();
    expect(said).toHaveLength(2);
  });
});
