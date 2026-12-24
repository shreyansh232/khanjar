// Combat and crowd sounds. Each listener is a one-liner over the shared bank names; positional
// sounds pass `at` so the engine pans and attenuates them relative to the camera.
import type { Archetype, Point } from '../core/events';
import { swingFor, drawFor } from './banks';
import type { AudioEngine } from './engine';
import { HEAVY_BLOW, impactLayers } from './impacts';
import { onGameEvent } from './listen';

const BODY_FALL_DELAY = 0.45;
/** His blade and gear reach the ground just after him, s. */
const GEAR_FALL_DELAY = 0.6;
/** The last breath leaves after the body is down, s. */
const RATTLE_DELAY = 0.8;
/** The third blow of the player's chain is the big one. */
const FINISHING_STEP = 3;

/** Which kind of guard stands at a point (the blow and the swing depend on it), or null when nobody does. */
export type WhoIsAt = (at: Point) => Archetype | null;

export function listenCombat(engine: AudioEngine, whoIsAt: WhoIsAt): void {
  onGameEvent('swing', ({ at, weapon = 'fists', combo = 0 }) => {
    const heavy = combo >= FINISHING_STEP || (combo === 0 && !!at && whoIsAt(at) === 'brute');
    const { bank, rate, gain } = swingFor(weapon, heavy);
    engine.play(bank, { at, rate, gain });
  });
  onGameEvent('hit', ({ at, weapon = 'fists', victim, lethal = false, damage = 0 }) => {
    const onPlayer = victim === 'player';
    const archetype = !onPlayer && at ? whoIsAt(at) : null;
    for (const { bank, ...opts } of impactLayers({ weapon, damage, lethal, onPlayer, archetype })) engine.play(bank, { at, ...opts });
    // The man who is struck is the one who cries out.
    if (!onPlayer && !lethal) engine.play(damage >= HEAVY_BLOW ? 'guard_pain' : 'guard_hurt', { at });
  });
  onGameEvent('kill', ({ at, stealth }) => {
    engine.play('body_fall', { at, delay: BODY_FALL_DELAY });
    engine.play('gear_fall', { at, delay: GEAR_FALL_DELAY, gain: stealth ? 0.5 : 1 });
    // A man killed unseen has no breath to cry with: only the last of it leaves him.
    if (!stealth) engine.play('guard_die', { at });
    engine.play('rattle', { at, delay: stealth ? 0.1 : RATTLE_DELAY });
  });
  onGameEvent('block', ({ at }) => engine.play('clash', { at }));
  // A brute smashes through a raised blade: the clash is dead and his weight arrives with it.
  // A perfect parry rings higher and louder, with the scrape of his blade sliding off.
  onGameEvent('parry', ({ at, broken, perfect }) => {
    engine.play(broken ? 'clash' : 'parry', { at, rate: broken ? 0.8 : perfect ? 1.25 : 1, gain: perfect ? 1.4 : 1 });
    if (perfect) engine.play('sword_draw', { at, rate: 1.6, gain: 0.7 });
    if (broken) engine.play('hit_body', { at, rate: 0.85 });
  });
  onGameEvent('counter', ({ at }) => engine.play('parry', { at }));
  onGameEvent('guardBreak', ({ at }) => {
    engine.play('hit_body', { at });
    engine.play('hit_mail', { at, gain: 0.6 });
  });
  // A roll or sidestep: a low rush of air and a rustle of cloth. A guard's wind-up is a rising blade scrape, the tell.
  onGameEvent('dodge', ({ at }) => {
    engine.play('swing_heavy', { at, gain: 0.5 });
    engine.play('cloth', { at, gain: 1.4 });
  });
  onGameEvent('windup', ({ at }) => engine.play('sword_draw', { at, rate: 1.25, gain: 0.8 }));
  onGameEvent('playerHurt', () => engine.play('hurt', { gain: 0.8 }));
  onGameEvent('weaponSwitch', ({ weapon = 'fists' }) => engine.play(drawFor(weapon), { gain: 0.6 }));
  onGameEvent('shout', ({ at }) => engine.play('shout', { at }));
  // A guard who spots the player also shouts (played above); one who finds a body shouts for the others.
  onGameEvent('alert', ({ at, cause }) => {
    if (cause === 'body') engine.play('shout', { at });
  });
  listenRanged(engine);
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
