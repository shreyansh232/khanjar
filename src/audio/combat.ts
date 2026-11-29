// Combat and crowd sounds. Each listener is a one-liner over the shared bank names; positional
// sounds pass `at` so the engine pans and attenuates them relative to the camera.
import { swingFor, drawFor } from './banks';
import type { AudioEngine } from './engine';
import { onGameEvent } from './listen';

const BODY_FALL_DELAY = 0.45;

export function listenCombat(engine: AudioEngine): void {
  onGameEvent('swing', ({ at, weapon = 'fists' }) => engine.play(swingFor(weapon), { at }));
  onGameEvent('hit', ({ at, weapon, victim }) => {
    if (victim === 'player' || weapon === 'fists') engine.play('hurt_thud', { at });
    else engine.play('stab', { at });
  });
  onGameEvent('kill', ({ at, victim }) => {
    engine.play('stab', { at });
    engine.play('body_fall', { at, delay: BODY_FALL_DELAY });
    if (victim === 'civilian') engine.play('scream', { at });
  });
  onGameEvent('block', ({ at }) => { engine.play('block', { at }); engine.play('clang', { at }); });
  for (const name of ['counter', 'parry']) onGameEvent(name, ({ at }) => engine.play('parry', { at }));
  onGameEvent('playerHurt', () => engine.play('hurt', { gain: 0.8 }));
  onGameEvent('weaponSwitch', ({ weapon = 'fists' }) => engine.play(drawFor(weapon), { gain: 0.6 }));
  onGameEvent('shout', ({ at }) => engine.play('shout', { at }));
  // A guard who spots the player also shouts (played above); finding a body is a sharp gasp instead.
  onGameEvent('alert', ({ at, cause }) => {
    if (cause === 'body') engine.play('gasp', { at });
  });
  onGameEvent('civilianScream', ({ at }) => engine.play('scream', { at }));
}
