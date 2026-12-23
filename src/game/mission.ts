// The contract: Rai Mukund is inside the qila. Find a way in (gate among the porters, climb, postern with the
// havildar's key, culvert), strike him unseen, escape the roused fort to the safehouse roof. Wires the crowd,
// porters, garrison, target, opportunities and the melee system to the mission rules and the overlay.
import { Vector3 } from 'three';
import { Body } from '../ai/body';
import { Bystander } from '../ai/bystander';
import { Crowd } from '../ai/crowd';
import { BODY_SPACE, keepApart, PLAYER_SPACE } from '../ai/separation';
import { countWithin, DETECTION, isBlended } from '../ai/detection';
import type { Guard, GuardView } from '../ai/guards';
import { Porters } from '../ai/porters';
import { huntTrail } from '../ai/trail';
import { Target, type TargetView } from '../ai/target';
import type { Victim } from '../combat/arena';
import { Combat, type CombatView } from '../combat/director';
import { timeWarp } from '../combat/timeWarp';
import { events } from '../core/events';
import type { GameContext, Mission, MissionState, Player } from '../core/types';
import { FORT_PLAN } from '../world/fortPlan';
import { PLAYER_SPAWN, SAFEHOUSE, type Vec2 } from '../world/layout';
import { Hud } from '../ui/hud';
import { HoldToRestart } from '../ui/restartHold';
import { Markers } from '../ui/markers';
import { type MapFrame, type MapMarker, Minimap } from '../ui/minimap';
import { footprintsOf } from '../ui/minimapMath';
import { EndScreen, TitleScreen } from '../ui/screens';
import { Alarms } from './alarms';
import { Doors } from './doors';
import { buildGarrison } from './garrison';
import { blendCrowd, inRestricted, optionalLines, type Optional, suspicionScale } from './fortRules';
import { Interactions } from './interactions';
import { KNIFE_CACHES } from './outposts';
import { buildOpportunities } from './opportunities';
import { Prisoners } from './prisoners';
import { isLive, onSafehouseRoof, transition, type MissionEvent } from './rules';

/** Mission plus read-only handles for the HUD and e2e tests. */
export interface KhanjarMission extends Mission {
  readonly target: TargetView;
  /** The bazaar's street guards and the fort's garrison. */
  readonly guards: readonly GuardView[];
  /** Guards of the other quarters. */
  readonly watch: readonly GuardView[];
  readonly combat: CombatView;
  /** The mini-map, so the mission (and tests) can set objective markers and read redraws. */
  readonly minimap: Minimap;
  /** Civilians currently running from a scare. */
  readonly fleeing: number;
  /** Standing in the fort's restricted ground. */
  readonly restricted: boolean;
  /** Mukund's ledger has been taken. */
  readonly ledger: boolean;
  /** Optional objectives finished so far, as sentences. */
  readonly done: readonly string[];
  /** Live positions of the gate porters. */
  readonly porters: readonly Vector3[];
  /** The cell prisoners (breakout state, for tests). */
  readonly prisoners: Prisoners;
  /**
   * Cutscene time: the crowd, patrols and the mark keep moving at `dt`, but nobody watches the player and no
   * rule fires; guards stay blind for a moment after the scene too. `markHeld`: the scene has borrowed the mark.
   */
  ambient(dt: number, markHeld?: boolean): void;
  /** Starts the contract over. */
  restart(): void;
}

/** Seconds an end screen shows before Space / Enter / A can restart. */
const SCREEN_CONFIRM_DELAY = 1;
/** Seconds guards stay blind after a cutscene, so play never resumes into a sighting. */
const WATCH_GRACE = 1.5;
/** Rings show for guards this near the camera and in view; they refresh this often (s). */
const RING_RANGE = 40;
const RING_REFRESH = 0.1;
/** A guard whose suspicion is above this gets an edge pointer when off-screen. */
const WATCHER_MIN = 0.05;
/** What the player is told when an opportunity is used. */
const FEEDBACK: Record<string, string> = {
  key: 'Key lifted — the postern can be opened',
  postern: 'Postern unlocked',
  cells: 'Cells unlocked — the guards rush the gate',
  backDoor: 'Back door unbarred — a quiet way out',
  ledger: 'Ledger taken',
};
const SAFEHOUSE_MARKER = new Vector3(SAFEHOUSE.x, SAFEHOUSE.y + 0.5, SAFEHOUSE.z);
/** Where Mukund runs when he sees a fight: the inner gate's passage. */
const REFUGE: readonly Vec2[] = [[-127, 0], [-127, 7]];
/** The desk waypoint and the fountain waypoint of his loop, where he stops. */
const PAUSE_AT: ReadonlySet<number> = new Set([0, 5]);
/** The munshi stands at his desk, this far to the side, m. */
const MUNSHI_OFFSET = 1.1;
/** The prisoners' run: out through the gate and down the road. */
const BREAKOUT_ROUTE = [
  { x: FORT_PLAN.gate.x - 2, z: FORT_PLAN.gate.z + 1 },
  { x: FORT_PLAN.gate.x + 12, z: FORT_PLAN.gate.z + 4 },
  { x: FORT_PLAN.gate.x + 28, z: FORT_PLAN.gate.z + 8 },
];

export function createMission(ctx: GameContext, player: Player): KhanjarMission {
  const crowd = new Crowd(ctx);
  const porters = new Porters(ctx, FORT_PLAN.porterRoute);
  const target = new Target(ctx, FORT_PLAN.targetRoute, REFUGE, PAUSE_AT);
  const munshi = new Body(ctx, 'civilian', 500);
  const { guards: garrison, watch, havildar } = buildGarrison(ctx, ctx.collision);
  const guards = [...garrison, ...watch];
  const doors = new Doors(ctx.scene);
  const prisoners = new Prisoners(ctx, FORT_PLAN.cells.inside, BREAKOUT_ROUTE);
  const done = new Set<Optional>();
  const opportunities = buildOpportunities({ collision: ctx.collision, doors, prisoners, guards: garrison, havildar, done });
  const interactions = new Interactions(opportunities.interactions);
  const clerk = new Bystander(ctx, munshi, 'talk');
  const alarms = new Alarms(guards, crowd, player, [porters, prisoners, clerk]);
  const combat = new Combat(ctx, player, {
    combatants: guards,
    victims: () => [target, ...guards, ...crowd.living, ...porters.living, ...(munshi.alive ? [munshi] : [])].filter((v) => v.alive),
    kindOf: (v: Victim) => (v === target ? 'target' : guards.includes(v as never) ? 'guard' : 'civilian'),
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
  let mapKey = '';
  let ringClock = 0;
  let ringGuards: Guard[] = [];
  const headPoint = new Vector3();
  const endScreen = new EndScreen(restart);
  let state: MissionState = 'title';
  let blended = false;
  let restricted = false;
  /** End screens ignore input briefly, so a mashed jump doesn't skip them. */
  let screenTime = 0;
  const restartHold = new HoldToRestart();
  /** Seconds left before guards may notice the player again (after a cutscene). */
  let blindTime = 0;
  placeMunshi();

  const titleScreen = new TitleScreen(() => {
    ctx.input.lockPointer();
    dispatch('begin');
  });

  function placeMunshi(): void {
    const [dx, dz] = FORT_PLAN.daftar.desk;
    clerk.settle(dx + MUNSHI_OFFSET, dz, Math.PI / 2);
  }

  /** Enter or Space (A / Menu on a controller) confirms the title and end pages. */
  function confirmPressed(): boolean {
    const ready = state === 'title' || screenTime > SCREEN_CONFIRM_DELAY;
    return ready && (ctx.input.wasPressed('Enter') || ctx.input.wasPressed('Space'));
  }

  /** End pages restart on one press; in play R has to be held. */
  function handleScreens(dt: number): void {
    const over = state === 'complete' || state === 'failed';
    const held = restartHold.update(dt, ctx.input.isDown('KeyR'), isLive(state));
    if (state === 'title' && confirmPressed()) titleScreen.begin();
    else if (held || (over && (confirmPressed() || ctx.input.wasPressed('KeyR')))) restart();
  }

  function dispatch(event: MissionEvent): void {
    const previous = state;
    state = transition(state, event);
    if (state === previous) return;
    events.emit('missionState', { state });
    if (state === 'escape') rouseFort();
    if (state === 'complete' || state === 'failed') {
      document.exitPointerLock();
      endScreen.show(state, optionalLines(done));
    } else {
      endScreen.hide();
    }
  }

  /** The mark is dead: everyone alive in the fort hunts the killer, and archers will shoot. */
  function rouseFort(): void {
    const at = { x: player.position.x, y: player.position.y, z: player.position.z };
    for (const guard of garrison) {
      if (!guard.alive || guard.aware) continue;
      guard.alert(at);
      events.emit('alert', { at: { x: guard.position.x, y: guard.position.y + 1.6, z: guard.position.z }, cause: 'shout' });
    }
    events.emit('shout', { at: { x: player.position.x, y: player.position.y + 1.6, z: player.position.z } });
  }

  function restart(): void {
    player.teleport(PLAYER_SPAWN[0], 0, PLAYER_SPAWN[1], 0);
    target.reset();
    for (const guard of guards) guard.reset();
    crowd.reset();
    porters.reset();
    prisoners.reset();
    doors.reset();
    opportunities.reset();
    interactions.reset();
    done.clear();
    placeMunshi();
    combat.reset();
    alarms.reset();
    ctx.input.lockPointer();
    dispatch('restart');
  }

  function playerBlended(): boolean {
    const hidingIn = blendCrowd(restricted, porters.positions, crowd.positions);
    const neighbours = countWithin(player.position, hidingIn, DETECTION.blendRadius);
    return isBlended({ mode: player.mode, gait: player.gait, onRoof: player.onRoof, neighbours });
  }

  function updateActors(dt: number, watching: boolean, markHeld = false): void {
    const obstacles = [player.position, target.position, ...guards.map((g) => g.position)];
    crowd.update(dt, obstacles);
    porters.update(dt, [
      { position: player.position, space: PLAYER_SPACE },
      ...guards.filter((g) => g.alive).map((g) => ({ position: g.position, space: BODY_SPACE })),
    ]);
    prisoners.update(dt);
    doors.update(dt);
    const rateScale = suspicionScale(restricted);
    for (const guard of guards) guard.update(dt, { player, blended, watching, rateScale });
    keepApart(guards.filter((g) => g.alive), [{ position: player.position, space: PLAYER_SPACE }], dt);
    alarms.afterGuards(dt, restricted);
    if (!markHeld) target.update(dt, guards, player);
    clerk.update(dt);
    munshi.update(dt);
  }

  /** The nearest interaction in reach is offered; E performs it (instead of a strike) outside a fight. */
  function updateInteractions(): void {
    const active = isLive(state) && player.mode === 'ground' && !combat.inFight;
    const did = interactions.update(player.position, ctx.input, active);
    if (did && FEEDBACK[did.id]) hud.toast(FEEDBACK[did.id]);
  }

  function updateOverlay(realDt: number): void {
    const found = isLive(state) ? interactions.discovered(player.position) : [];
    hud.update({
      state,
      detection: mostAlert(guards),
      hunted: guards.some((g) => g.state === 'alert'),
      blended,
      strikeReady: isLive(state) && combat.strikeReady(),
      combat,
      restricted: isLive(state) && restricted,
      action: interactions.prompt?.label ?? null,
      notes: optionalLines(done),
      pad: ctx.input.usingPad,
    });
    markers.update({
      camera: ctx.camera,
      viewer: player.position,
      target: state === 'stalk' && target.alive ? target.position : null,
      safehouse: state === 'escape' ? SAFEHOUSE_MARKER : null,
      guards: isLive(state) ? visibleGuards(realDt) : [],
      watcher: isLive(state) ? watcher() : null,
      shooters: isLive(state) ? guards.filter((g) => g.alive && g.drawing).map((g) => g.position) : [],
      lastSeen: isLive(state) ? huntTrail(guards.map((g) => g.trail)) : null,
      points: found.map((i) => ({ position: new Vector3(i.at().x, i.at().y, i.at().z), label: i.label })),
    });
    updateMinimap(realDt, found.map((i) => ({ x: i.at().x, z: i.at().z, kind: 'objective' as const, id: i.id })));
  }

  /** Guards worth a ring: near the camera and in plain view (checked ten times a second, not every frame). */
  function visibleGuards(realDt: number): readonly Guard[] {
    ringClock -= realDt;
    if (ringClock > 0) return ringGuards;
    ringClock = RING_REFRESH;
    const cam = ctx.camera.position;
    ringGuards = guards.filter((g) => {
      if (!g.alive || g.engaged || cam.distanceTo(g.position) > RING_RANGE) return false;
      return ctx.collision.lineOfSight(cam, headPoint.copy(g.position).setY(g.position.y + 1.7));
    });
    return ringGuards;
  }

  /** Whoever is building suspicion hardest, so the HUD can point at the source. */
  function watcher(): { position: Vector3; detection: number } | null {
    let best: Guard | null = null;
    for (const g of guards) if (g.alive && g.detection > WATCHER_MIN && (!best || g.detection > best.detection)) best = g;
    return best ? { position: best.position, detection: best.detection } : null;
  }

  /** The dial shows while the contract is live; it follows the camera, the mark and the objectives. */
  function updateMinimap(realDt: number, found: readonly (MapMarker & { id: string })[]): void {
    const live = isLive(state);
    minimap.setVisible(live);
    if (!live) return;
    const key = `${state}|${found.map((f) => f.id).join(',')}`;
    if (mapKey !== key) {
      mapKey = key;
      minimap.setMarkers([state === 'stalk' ? mapTarget : mapSafehouse, ...found, ...caches]);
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
    get restricted() { return restricted; },
    get fleeing() { return crowd.fleeing; },
    get ledger() { return done.has('ledger'); },
    get done() { return optionalLines(done); },
    target,
    guards: garrison,
    watch,
    combat,
    minimap,
    get porters() { return porters.positions; },
    prisoners,
    update(realDt: number) {
      const dt = realDt * timeWarp.factor;
      screenTime = state === 'complete' || state === 'failed' ? screenTime + realDt : 0;
      handleScreens(realDt);
      restricted = inRestricted(player.position, FORT_PLAN.restricted);
      blended = isLive(state) && playerBlended();
      blindTime = Math.max(0, blindTime - realDt);
      updateActors(dt, isLive(state) && blindTime === 0);
      updateInteractions();
      combat.update(dt, isLive(state));
      alarms.duringFight(dt, combat.inFight);
      if (player.mode === 'dead' && isLive(state)) dispatch('died');
      if (state === 'escape' && onSafehouseRoof(player.position)) dispatch('reachedSafehouse');
      updateOverlay(realDt);
      timeWarp.tick(realDt);
    },
    ambient(dt: number, markHeld = false) {
      blindTime = WATCH_GRACE;
      updateActors(dt, false, markHeld);
    },
    restart,
  };
}

function mostAlert(guards: readonly GuardView[]): number {
  return guards.reduce((max, g) => Math.max(max, g.detection), 0);
}
