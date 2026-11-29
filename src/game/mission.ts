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
import { canStrike, isLive, KILL_WITNESS_RANGE, onSafehouseRoof, transition, type MissionEvent } from './rules';

/** Mission plus read-only handles for the HUD and e2e tests. */
export interface KhanjarMission extends Mission {
  readonly target: TargetView;
  readonly guards: readonly GuardView[];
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

  new TitleScreen(() => {
    ctx.input.lockPointer();
    dispatch('begin');
  });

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

  function strikeInRange(): boolean {
    return canStrike(state, target.alive, player.position.distanceTo(target.position));
  }

  function tryStrike(): void {
    if (striking || !strikeInRange() || !ctx.input.wasPressed('KeyE')) return;
    striking = true;
    player.yaw = Math.atan2(target.position.x - player.position.x, target.position.z - player.position.z);
    player.performStab(() => {
      striking = false;
      if (state !== 'stalk' || !target.alive) return;
      target.kill();
      dispatch('targetKilled');
      raiseAlarmOverBody();
    });
  }

  /** Guards close enough to see the body hunt the killer. */
  function raiseAlarmOverBody(): void {
    for (const guard of guards) {
      const near = guard.position.distanceTo(target.position) <= KILL_WITNESS_RANGE;
      if (near && guard.canSee(target.position, BODY_HEIGHT)) guard.alert({ x: player.position.x, z: player.position.z });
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
      strikeReady: strikeInRange() && !striking,
    });
    markers.update({
      camera: ctx.camera,
      target: state === 'stalk' ? target.position : null,
      safehouse: state === 'escape' ? SAFEHOUSE_MARKER : null,
      guards: isLive(state) ? guards : [],
    });
  }

  return {
    get state() { return state; },
    get detection() { return mostAlert(guards); },
    get blended() { return blended; },
    target,
    guards,
    update(dt: number) {
      if (state !== 'title' && ctx.input.wasPressed('KeyR')) restart();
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
