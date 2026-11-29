// The V1 contract: stalk Rai Mukund through the bazaar, strike, escape to the safehouse.
// Wires the crowd, target and guards to the mission rules and the overlay.
import { Vector3 } from 'three';
import { Crowd } from '../ai/crowd';
import { countWithin, DETECTION, isBlended } from '../ai/detection';
import { Guard, type GuardView } from '../ai/guards';
import { Target, type TargetView } from '../ai/target';
import type { GameContext, Mission, MissionState, Player } from '../core/types';
import { GUARD_ROUTES, PLAYER_SPAWN, SAFEHOUSE } from '../world/layout';
import { Hud } from '../ui/hud';
import { Markers } from '../ui/markers';
import { EndScreen, TitleScreen } from '../ui/screens';
import {
  canStrike, isLive, KILL_WITNESS_RANGE, nearestWithin, onSafehouseRoof, STRIKE_RANGE, transition, type MissionEvent,
} from './rules';

/** Mission plus read-only handles for the HUD and e2e tests. */
export interface KhanjarMission extends Mission {
  readonly target: TargetView;
  readonly guards: readonly GuardView[];
}

/** Half-angle of the arc in front of Arman that a strike prefers, radians. */
const STRIKE_ARC = Math.PI / 3;

/** Anyone the khanjar can reach. */
interface Victim {
  readonly position: Vector3;
  readonly alive: boolean;
  kill(): void;
}

const SAFEHOUSE_MARKER = new Vector3(SAFEHOUSE.x, SAFEHOUSE.y + 0.5, SAFEHOUSE.z);
/** Height on the body a witness must see to notice the killing. */
const BODY_HEIGHT = 0.5;

export function createMission(ctx: GameContext, player: Player): KhanjarMission {
  const crowd = new Crowd(ctx);
  const target = new Target(ctx);
  const guards = GUARD_ROUTES.map((route, i) => new Guard(ctx, route, 20 + i));
  const hud = new Hud();
  const markers = new Markers();
  const endScreen = new EndScreen(restart);
  let state: MissionState = 'title';
  let blended = false;
  let striking = false;

  const titleScreen = new TitleScreen(() => {
    ctx.input.lockPointer();
    dispatch('begin');
  });

  /** Enter, or A / Menu on a controller, confirms the title and end pages. */
  function confirmPressed(): boolean {
    return ctx.input.wasPressed('Enter') || ctx.input.wasPressed('Space');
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
    if (state === 'complete' || state === 'failed') {
      document.exitPointerLock();
      endScreen.show(state);
    } else {
      endScreen.hide();
    }
  }

  function restart(): void {
    player.teleport(PLAYER_SPAWN[0], 0, PLAYER_SPAWN[1]);
    target.reset();
    for (const guard of guards) guard.reset();
    crowd.reset();
    striking = false;
    ctx.input.lockPointer();
    dispatch('restart');
  }

  function playerBlended(): boolean {
    const neighbours = countWithin(player.position, crowd.positions, DETECTION.blendRadius);
    return isBlended({ mode: player.mode, gait: player.gait, onRoof: player.onRoof, neighbours });
  }

  /** The closest living person within reach, preferring whoever Arman is facing. */
  function victimInReach(): Victim | null {
    const living: Victim[] = [target, ...guards, ...crowd.living].filter((v) => v.alive);
    const ahead = living.filter((v) => inFront(player, v.position));
    for (const group of [ahead, living]) {
      const i = nearestWithin(player.position, group.map((v) => v.position), STRIKE_RANGE);
      if (i >= 0) return group[i];
    }
    return null;
  }

  function strikeReady(): boolean {
    const victim = victimInReach();
    return !striking && victim !== null && canStrike(state, player.position.distanceTo(victim.position));
  }

  /** E always swings the khanjar; it kills whoever stands closest within reach. */
  function tryStrike(): void {
    if (striking || !isLive(state) || player.mode !== 'ground' || !ctx.input.wasPressed('KeyE')) return;
    const victim = victimInReach();
    striking = true;
    if (victim) player.yaw = Math.atan2(victim.position.x - player.position.x, victim.position.z - player.position.z);
    player.performStab(() => {
      striking = false;
      if (!victim?.alive || !isLive(state)) return;
      victim.kill();
      if (victim === target) dispatch('targetKilled');
      raiseAlarmOver(victim.position);
    });
  }

  /** Living guards close enough to see a body hunt the killer. */
  function raiseAlarmOver(body: Vector3): void {
    for (const guard of guards) {
      if (!guard.alive || guard.position.distanceTo(body) > KILL_WITNESS_RANGE) continue;
      if (guard.canSee(body, BODY_HEIGHT)) guard.alert({ x: player.position.x, z: player.position.z });
    }
  }

  function updateActors(dt: number): boolean {
    const obstacles = [player.position, target.position, ...guards.map((g) => g.position)];
    crowd.update(dt, obstacles);
    const watching = isLive(state);
    let caught = false;
    for (const guard of guards) caught = guard.update(dt, { player, blended, watching }) || caught;
    target.update(dt, guards, player);
    return caught;
  }

  function updateOverlay(): void {
    hud.update({
      state,
      detection: mostAlert(guards),
      hunted: guards.some((g) => g.state === 'alert'),
      blended,
      strikeReady: strikeReady(),
    });
    markers.update({
      camera: ctx.camera,
      target: state === 'stalk' ? target.position : null,
      safehouse: state === 'escape' ? SAFEHOUSE_MARKER : null,
      guards: isLive(state) ? guards.filter((g) => g.alive) : [],
    });
  }

  return {
    get state() { return state; },
    get detection() { return mostAlert(guards); },
    get blended() { return blended; },
    target,
    guards,
    update(dt: number) {
      handleScreens();
      blended = isLive(state) && playerBlended();
      if (updateActors(dt) && isLive(state)) {
        player.kill();
        dispatch('caught');
      }
      tryStrike();
      if (state === 'escape' && onSafehouseRoof(player.position)) dispatch('reachedSafehouse');
      updateOverlay();
    },
  };
}

function mostAlert(guards: readonly GuardView[]): number {
  return guards.reduce((max, g) => Math.max(max, g.detection), 0);
}

/** Within the strike arc ahead of the player's facing. */
function inFront(player: Player, point: Vector3): boolean {
  const heading = Math.atan2(point.x - player.position.x, point.z - player.position.z);
  const diff = Math.atan2(Math.sin(heading - player.yaw), Math.cos(heading - player.yaw));
  return Math.abs(diff) <= STRIKE_ARC;
}
