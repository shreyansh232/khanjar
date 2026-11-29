// The V1 contract: stalk Rai Mukund through the bazaar, strike, escape to the safehouse.
// Wires the crowd, target, guards and the melee system to the mission rules and the overlay.
import { Vector3 } from 'three';
import { Crowd } from '../ai/crowd';
import { countWithin, DETECTION, isBlended } from '../ai/detection';
import { Guard, type GuardView } from '../ai/guards';
import { Target, type TargetView } from '../ai/target';
import type { Victim } from '../combat/arena';
import { Combat, type CombatView } from '../combat/director';
import { timeWarp } from '../combat/timeWarp';
import type { Archetype } from '../combat/tuning';
import { events } from '../core/events';
import type { GameContext, Mission, MissionState, Player } from '../core/types';
import { FORT_PATROLS } from '../world/fortLayout';
import { GUARD_ROUTES, PLAYER_SPAWN, SAFEHOUSE, type Vec2 } from '../world/layout';
import { Hud } from '../ui/hud';
import { Markers } from '../ui/markers';
import { EndScreen, TitleScreen } from '../ui/screens';
import { Alarms } from './alarms';
import { isLive, onSafehouseRoof, transition, type MissionEvent } from './rules';

/** Mission plus read-only handles for the HUD and e2e tests. */
export interface KhanjarMission extends Mission {
  readonly target: TargetView;
  readonly guards: readonly GuardView[];
  readonly combat: CombatView;
  /** Civilians currently running from a scare. */
  readonly fleeing: number;
  /**
   * Cutscene time: the crowd, patrols and the mark keep moving at `dt`, but nobody watches the player and no
   * rule fires; guards stay blind for a moment after the scene too.
   */
  ambient(dt: number): void;
}

/** Who patrols where: the three routes, plus an agile guard walking the main street the other way. */
const ROSTER: readonly { route: number; archetype: Archetype; reversed?: boolean }[] = [
  { route: 0, archetype: 'regular' },
  { route: 1, archetype: 'brute' },
  { route: 2, archetype: 'regular' },
  { route: 0, archetype: 'agile', reversed: true },
];

/** The fort garrison, one per patrol in FORT_PATROLS: the gate pair, the two rampart walks, the courtyard. */
const FORT_ROSTER: readonly Archetype[] = ['regular', 'regular', 'agile', 'regular', 'brute'];

/** Seconds an end screen shows before Space / Enter / A can restart. */
const SCREEN_CONFIRM_DELAY = 1;
/** Seconds guards stay blind after a cutscene, so play never resumes into a sighting. */
const WATCH_GRACE = 1.5;
const SAFEHOUSE_MARKER = new Vector3(SAFEHOUSE.x, SAFEHOUSE.y + 0.5, SAFEHOUSE.z);

export function createMission(ctx: GameContext, player: Player): KhanjarMission {
  const crowd = new Crowd(ctx);
  const target = new Target(ctx);
  const guards = [
    ...ROSTER.map(({ route, archetype, reversed }, i) => {
      const points: readonly Vec2[] = reversed ? [...GUARD_ROUTES[route]].reverse() : GUARD_ROUTES[route];
      return new Guard(ctx, points, i, archetype);
    }),
    ...FORT_PATROLS.map(({ points, level }, i) => new Guard(ctx, points, ROSTER.length + i, FORT_ROSTER[i], level)),
  ];
  const alarms = new Alarms(guards, crowd, player);
  const combat = new Combat(ctx, player, {
    combatants: guards,
    victims: () => [target, ...guards, ...crowd.living].filter((v) => v.alive),
    kindOf: (v: Victim) => (v === target ? 'target' : guards.includes(v as Guard) ? 'guard' : 'civilian'),
    onKill: (v: Victim) => {
      if (v === target) dispatch('targetKilled');
      alarms.killed(v.position);
    },
  });
  const hud = new Hud();
  const markers = new Markers();
  const endScreen = new EndScreen(restart);
  let state: MissionState = 'title';
  let blended = false;
  /** End screens ignore input briefly, so a mashed jump doesn't skip them. */
  let screenTime = 0;
  /** Seconds left before guards may notice the player again (after a cutscene). */
  let blindTime = 0;

  const titleScreen = new TitleScreen(() => {
    ctx.input.lockPointer();
    dispatch('begin');
  });

  /** Enter or Space (A / Menu on a controller) confirms the title and end pages. */
  function confirmPressed(): boolean {
    const ready = state === 'title' || screenTime > SCREEN_CONFIRM_DELAY;
    return ready && (ctx.input.wasPressed('Enter') || ctx.input.wasPressed('Space'));
  }

  function handleScreens(): void {
    if (state === 'title' && confirmPressed()) titleScreen.begin();
    else if ((state === 'complete' || state === 'failed') && confirmPressed()) restart();
    else if (state !== 'title' && ctx.input.wasPressed('KeyR')) restart();
  }

  function dispatch(event: MissionEvent): void {
    const previous = state;
    state = transition(state, event);
    if (state === previous) return;
    events.emit('missionState', { state });
    if (state === 'complete' || state === 'failed') {
      document.exitPointerLock();
      endScreen.show(state);
    } else {
      endScreen.hide();
    }
  }

  function restart(): void {
    player.teleport(PLAYER_SPAWN[0], 0, PLAYER_SPAWN[1], 0);
    target.reset();
    for (const guard of guards) guard.reset();
    crowd.reset();
    combat.reset();
    ctx.input.lockPointer();
    dispatch('restart');
  }

  function playerBlended(): boolean {
    const neighbours = countWithin(player.position, crowd.positions, DETECTION.blendRadius);
    return isBlended({ mode: player.mode, gait: player.gait, onRoof: player.onRoof, neighbours });
  }

  function updateActors(dt: number, watching: boolean): void {
    const obstacles = [player.position, target.position, ...guards.map((g) => g.position)];
    crowd.update(dt, obstacles);
    for (const guard of guards) guard.update(dt, { player, blended, watching });
    alarms.afterGuards();
    target.update(dt, guards, player);
  }

  function updateOverlay(): void {
    hud.update({
      state,
      detection: mostAlert(guards),
      hunted: guards.some((g) => g.state === 'alert'),
      blended,
      strikeReady: isLive(state) && combat.strikeReady(),
      combat,
    });
    markers.update({
      camera: ctx.camera,
      target: state === 'stalk' ? target.position : null,
      safehouse: state === 'escape' ? SAFEHOUSE_MARKER : null,
      guards: isLive(state) ? guards.filter((g) => g.alive && !g.engaged) : [],
    });
  }

  return {
    get state() { return state; },
    get detection() { return mostAlert(guards); },
    get blended() { return blended; },
    get fleeing() { return crowd.fleeing; },
    target,
    guards,
    combat,
    update(realDt: number) {
      const dt = realDt * timeWarp.factor;
      screenTime = state === 'complete' || state === 'failed' ? screenTime + realDt : 0;
      handleScreens();
      blended = isLive(state) && playerBlended();
      blindTime = Math.max(0, blindTime - realDt);
      updateActors(dt, isLive(state) && blindTime === 0);
      combat.update(dt, isLive(state));
      alarms.duringFight(dt, combat.inFight);
      if (player.mode === 'dead' && isLive(state)) dispatch('died');
      if (state === 'escape' && onSafehouseRoof(player.position)) dispatch('reachedSafehouse');
      updateOverlay();
      timeWarp.tick(realDt);
    },
    ambient(dt: number) {
      blindTime = WATCH_GRACE;
      updateActors(dt, false);
    },
  };
}

function mostAlert(guards: readonly GuardView[]): number {
  return guards.reduce((max, g) => Math.max(max, g.detection), 0);
}
