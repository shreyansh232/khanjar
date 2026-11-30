// The V1 contract: stalk Rai Mukund through the bazaar, strike, escape to the safehouse.
// Wires the crowd, target, guards and the melee system to the mission rules and the overlay.
import { Vector3 } from 'three';
import { Crowd } from '../ai/crowd';
import { countWithin, DETECTION, isBlended } from '../ai/detection';
import { Volley } from '../ai/bowman';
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
import { type MapFrame, type MapMarker, Minimap } from '../ui/minimap';
import { footprintsOf } from '../ui/minimapMath';
import { EndScreen, TitleScreen } from '../ui/screens';
import { Alarms } from './alarms';
import { ARCHER_POSTS, KNIFE_CACHES } from './outposts';
import { isLive, onSafehouseRoof, transition, type MissionEvent } from './rules';

/** Mission plus read-only handles for the HUD and e2e tests. */
export interface KhanjarMission extends Mission {
  readonly target: TargetView;
  readonly guards: readonly GuardView[];
  readonly combat: CombatView;
  /** The mini-map, so the mission (and tests) can set objective markers and read redraws. */
  readonly minimap: Minimap;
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

/** The fort garrison, one per patrol in FORT_PATROLS: the gate pair, the two rampart walks (archers), the courtyard. */
const FORT_ROSTER: readonly Archetype[] = ['regular', 'regular', 'archer', 'archer', 'brute'];

/** Seconds an end screen shows before Space / Enter / A can restart. */
const SCREEN_CONFIRM_DELAY = 1;
/** Seconds guards stay blind after a cutscene, so play never resumes into a sighting. */
const WATCH_GRACE = 1.5;
/** How far above a post's nominal level its floor may be (a pavilion deck), and the footprint probed, m. */
const POST_REACH = 0.6;
const ARCHER_RADIUS = 0.3;
const SAFEHOUSE_MARKER = new Vector3(SAFEHOUSE.x, SAFEHOUSE.y + 0.5, SAFEHOUSE.z);

export function createMission(ctx: GameContext, player: Player): KhanjarMission {
  const crowd = new Crowd(ctx);
  const target = new Target(ctx);
  const volley = new Volley();
  const guards = [
    ...ROSTER.map(({ route, archetype, reversed }, i) => {
      const points: readonly Vec2[] = reversed ? [...GUARD_ROUTES[route]].reverse() : GUARD_ROUTES[route];
      return new Guard(ctx, points, i, archetype);
    }),
    ...FORT_PATROLS.map(({ points, level }, i) => new Guard(ctx, points, ROSTER.length + i, FORT_ROSTER[i], level, { volley })),
  ];
  const posted = ARCHER_POSTS.map(({ x, z, level, facing }, i) => {
    const spot: Vec2 = [x, z];
    // Stand on whatever the post really is (a pavilion deck sits a step above the wall walk).
    const standing = ctx.collision.groundAt(x, z, level + POST_REACH, ARCHER_RADIUS);
    return new Guard(ctx, [spot, spot], guards.length + i, 'archer', Math.max(level, standing), { facing, volley });
  });
  guards.push(...posted);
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
  for (const [x, y, z] of KNIFE_CACHES) combat.addKnifeCache(new Vector3(x, y, z));
  const hud = new Hud();
  const markers = new Markers();
  const minimap = new Minimap(footprintsOf(ctx.collision.colliders));
  const caches: MapMarker[] = KNIFE_CACHES.map(([x, , z]) => ({ x, z, kind: 'cache' }));
  const mapTarget: MapMarker = { x: 0, z: 0, kind: 'target' };
  const mapSafehouse: MapMarker = { x: SAFEHOUSE.x, z: SAFEHOUSE.z, kind: 'safehouse' };
  const look = new Vector3();
  let mapState: MissionState | null = null;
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

  function updateOverlay(realDt: number): void {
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
    updateMinimap(realDt);
  }

  /** The dial shows while the contract is live; it follows the camera, the mark and the objectives. */
  function updateMinimap(realDt: number): void {
    const live = isLive(state);
    minimap.setVisible(live);
    if (!live) return;
    if (mapState !== state) {
      mapState = state;
      minimap.setMarkers(state === 'stalk' ? [mapTarget, ...caches] : [mapSafehouse, ...caches]);
    }
    mapTarget.x = target.position.x;
    mapTarget.z = target.position.z;
    minimap.update(realDt, mapFrame);
  }

  function mapFrame(): MapFrame {
    ctx.camera.getWorldDirection(look);
    return {
      cameraYaw: Math.atan2(look.x, look.z),
      player: { x: player.position.x, z: player.position.z, yaw: player.yaw },
      guards: guards.filter((g) => g.alive).map((g) => ({
        x: g.position.x, z: g.position.z, facing: g.facing, state: g.state, archer: g.archetype === 'archer',
      })),
    };
  }

  return {
    get state() { return state; },
    get detection() { return mostAlert(guards); },
    get blended() { return blended; },
    get fleeing() { return crowd.fleeing; },
    target,
    guards,
    combat,
    minimap,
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
      updateOverlay(realDt);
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
