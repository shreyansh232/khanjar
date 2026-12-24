import { Group, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import type { Character, GameContext } from '../core/types';
import { Stage } from './stage';
import type { ActorCue } from './types';

/** A body that only counts how long it has been animated since it last took up a pose, s. */
function body(): { character: Character; held: () => number } {
  let held = 0;
  const character = {
    root: new Group(), play: () => { held = 0; }, update: (dt: number) => { held += dt; }, setLimbTargets: () => undefined,
  } as unknown as Character;
  return { character, held: () => held };
}

/** How long Arman has been in his pose when the lens is placed. */
function heldAtTheCut(cue: Omit<ActorCue, 'id'>): number {
  const arman = body();
  const stage = new Stage({ scene: new Scene() } as unknown as GameContext, { arman: arman.character, mark: body().character });
  stage.enter([{ id: 'arman', ...cue }], true);
  return arman.held();
}

describe('taking up a pose at a cut', () => {
  it('has a kneeling man at rest before the lens is placed', () => {
    expect(heldAtTheCut({ at: [0, 0], anims: [{ t: 0, anim: 'kneel' }] })).toBeGreaterThan(1);
  });

  it('does not play a stroke or a walk ahead of the shot', () => {
    expect(heldAtTheCut({ at: [0, 0], anims: [{ t: 0, anim: 'stab', once: true }] })).toBeLessThan(0.05);
    expect(heldAtTheCut({ at: [0, 0], walkTo: [0, 3], anims: [{ t: 0, anim: 'walk' }] })).toBeLessThan(0.05);
  });
});
