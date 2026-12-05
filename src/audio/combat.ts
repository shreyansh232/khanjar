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
  // A roll or sidestep: a low whoosh and a rustle of cloth. A guard's wind-up is a rising blade scrape, the tell.
  onGameEvent('dodge', ({ at }) => {
    engine.play('swing_sword', { at, rate: 0.6, gain: 0.7 });
    engine.play('cloth', { at, gain: 1.4 });
  });
  onGameEvent('windup', ({ at }) => engine.play('sword_draw', { at, rate: 1.25, gain: 0.8 }));
  onGameEvent('playerHurt', () => engine.play('hurt', { gain: 0.8 }));
  onGameEvent('weaponSwitch', ({ weapon = 'fists' }) => engine.play(drawFor(weapon), { gain: 0.6 }));
  onGameEvent('shout', ({ at }) => engine.play('shout', { at }));
  // A guard who spots the player also shouts (played above); finding a body is a sharp gasp instead.
  onGameEvent('alert', ({ at, cause }) => {
    if (cause === 'body') engine.play('gasp', { at });
  });
  listenRanged(engine);
  onGameEvent('civilianScream', ({ at }) => engine.play('scream', { at }));
}

/** Bows, arrows and thrown knives. Body hits and kills already sound through 'hit' and 'kill' above. */
function listenRanged(engine: AudioEngine): void {
  onGameEvent('arrowDraw', ({ at, stage }) => {
    if (stage !== 'start') return;
    engine.play('bow_draw', { at, gain: 1.7 });
    engine.play('archer_warn', { gain: 0.8 });
  });
  onGameEvent('arrowLoose', ({ at }) => engine.play('arrow_loose', { at }));
  onGameEvent('arrowNear', ({ at }) => engine.play('arrow_whiz', { at, gain: 1.4 }));
  onGameEvent('arrowHit', ({ at, target }) => {
    if (target === 'dodged') engine.play('arrow_whiz', { at });
    else if (target !== 'blocked') engine.play('arrow_thud', { at });
  });
  onGameEvent('throw', ({ at }) => engine.play('knife_throw', { at }));
  onGameEvent('knifeHit', ({ at, target }) => {
    if (target === 'wall' || target === 'ground') engine.play('knife_stick', { at });
  });
  onGameEvent('knifePickup', () => engine.play('jingle', { gain: 0.7 }));
}
