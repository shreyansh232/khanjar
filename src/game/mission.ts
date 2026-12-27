// The contract: Rai Mukund is inside the qila. Find a way in (gate among the porters, climb, postern with the
// havildar's key, culvert), strike him unseen, escape the roused fort to the safehouse roof. Runs the crowd, porters,
// garrison, target, opportunities and the melee system by the mission's rules; its course is flow.ts, its looks overlay.ts.
import { Vector3 } from 'three';
import { Body } from '../ai/body';
import { Bystander } from '../ai/bystander';
import { Crowd } from '../ai/crowd';
import { BODY_SPACE, keepApart, PLAYER_SPACE } from '../ai/separation';
import { countWithin, DETECTION, isBlended } from '../ai/detection';
import { p2 } from '../ai/geometry';
import type { GuardView } from '../ai/guards';
import { Porters } from '../ai/porters';
import { Target, type TargetView } from '../ai/target';
import type { Victim } from '../combat/arena';
import { Combat, type CombatView } from '../combat/director';
import { timeWarp } from '../combat/timeWarp';
import { events } from '../core/events';
import type { GameContext, Mission, MissionState, Player } from '../core/types';
import { FORT_PLAN } from '../world/fortPlan';
import { PLAYER_SPAWN } from '../world/layout';
import type { Minimap } from '../ui/minimap';
import { HoldToRestart } from '../ui/restartHold';
import { EndScreen } from '../ui/screens';
import type { TitlePage } from '../ui/titlePage';
import { Alarms } from './alarms';
import { CLERK } from './cast';
import { ClerkTrail } from './clerkTrail';
import { Doors } from './doors';
import { Double, inTheDark } from './double';
import { Flow } from './flow';
import { buildGarrison } from './garrison';
import { blendCrowd, inBox, inRestricted, optionalLines, type Optional, suspicionScale } from './fortRules';
import { Interactions } from './interactions';
import { KNIFE_CACHES } from './outposts';
import type { StepId } from './objectives';
import { buildOpportunities } from './opportunities';
import { Overlay } from './overlay';
import { Portering } from './portering';
import { Prisoners } from './prisoners';
import { closing, rows, type Tally } from './record';
import { isLive, KILL_WITNESS_RANGE, onSafehouseRoof, transition, type MissionEvent } from './rules';
import { WarnedFort } from './warnedFort';

/** Mission plus read-only handles for the HUD and e2e tests. */
export interface KhanjarMission extends Mission {
  readonly target: TargetView;
  /** The bazaar's street guards and the fort's garrison. */
  readonly guards: readonly GuardView[];
  /** The men a warned fort stands in its audience hall; out of the world until then. */
  readonly hall: readonly GuardView[];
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
  /** Live position of the clerk at Mukund's desk. */
  readonly clerk: Vector3;
  /** The business of the clerk of the passes, and whether his pass is in Arman's sash. */
  readonly trail: ClerkTrail;
  /** The porters' load and the gate. */
  readonly portering: Portering;
  readonly hasPass: boolean;
  /** The step of the contract he is at. */
  readonly step: StepId;
  /** The pigeon has been let go on this attempt. */
  readonly overlooked: boolean;
  /** How it is being done, so far. */
  readonly record: Tally;
  /** The opportunities taken, for the story. */
  readonly deeds: ReadonlySet<Optional>;
  readonly nathuDead: boolean;
  readonly double: Double;
  /** Where a fallen man would go on from, or null. */
  readonly checkpoint: string | null;
  /** The cell prisoners (breakout state, for tests). */
  readonly prisoners: Prisoners;
  /**
   * Cutscene time: the crowd, patrols and the mark keep moving at `dt`, but nobody watches the player and no
   * rule fires; guards stay blind for a moment after the scene too. `markHeld`: the scene has borrowed the mark.
   */
  ambient(dt: number, markHeld?: boolean): void;
  /** Fewer people in the streets, for a machine that cannot keep up. */
  thinCrowd(on: boolean): void;
  /** Starts the contract over. */
  restart(): void;
}

/** Seconds an end screen shows before Space / Enter / A can restart. */
const SCREEN_CONFIRM_DELAY = 1;
/** Seconds guards stay blind after a cutscene, so play never resumes into a sighting. */
const WATCH_GRACE = 1.5;
/** What the player is told when an opportunity is used. */
const FEEDBACK: Record<string, string> = {
  pigeon: 'She is up. Four ways in, on your map',
  pass: 'You have the pass',
  key: 'Key lifted — the postern can be opened',
  postern: 'Postern unlocked',
  cells: 'Cells unlocked — the guards rush the gate',
  backDoor: 'Back door unbarred — a quiet way out',
  ledger: 'The book is yours',
  sacks: 'Saltpetre, sack upon sack. Enough for a war',
  page: 'He writes: two men, a hundred rupees. Ghazanfar, for the katar, two hundred',
};
/** How high on a fallen man a witness must see, m. */
const BODY_HEIGHT = 0.5;
/** The munshi stands at his desk, this far to the side, m. */
const MUNSHI_OFFSET = 1.1;

export function createMission(ctx: GameContext, player: Player, titlePage: TitlePage): KhanjarMission {
  const crowd = new Crowd(ctx);
  const porters = new Porters(ctx, FORT_PLAN.porterRoute);
  const target = new Target(ctx, [FORT_PLAN.hall.seat], FORT_PLAN.targetRefuge, new Set(), 0); // by the window of the dark hall
  const munshi = new Body(ctx, 'civilian', CLERK);
  const { guards: garrison, watch, havildar, streetCount, hall, sentry } = buildGarrison(ctx, ctx.collision);
  /** Everyone of the fort's own, the men a warned fort adds among them. */
  const inTheFort = [...garrison, ...hall];
  const fort = new WarnedFort(inTheFort.slice(streetCount), hall);
  const guards = [...inTheFort, ...watch];
  const doors = new Doors(ctx.scene);
  const prisoners = new Prisoners(ctx, FORT_PLAN.cells.inside, FORT_PLAN.breakoutRoute.map(p2));
  const done = new Set<Optional>();
  const trail = new ClerkTrail({
    ctx, player, around: [...guards, ...porters.living, ...crowd.living], streetGuards: garrison.slice(0, streetCount), armed: guards, toast: (text) => overlay.toast(text),
  });
  const opportunities = buildOpportunities({
    collision: ctx.collision, doors, prisoners, guards: garrison, havildar, done, clerk: munshi, markDead: () => !target.alive, markAt: () => target.position,
  });
  const portering = new Portering({ ctx, player, sentry, guards });
  const clerk = new Bystander(ctx, munshi, 'talk');
  const double = new Double({ ctx, player, guards: inTheFort, free: () => bladeFree(), munshi: clerk, slay: (v) => combat.slay(v), toast: (text) => overlay.toast(text), mukund: target, letter: () => trail.chase.letter, done });
  const flow = new Flow({
    ctx, player, guards: inTheFort, watch, havildar, done, performed: () => opportunities.performed, freed: () => prisoners.released, toast: (text) => overlay.toast(text),
    trail, portering, double,
  });
  const { chase } = trail;
  const interactions = new Interactions([flow.interaction, trail.interaction, chase.grab, chase.search, ...double.interactions, ...portering.interactions, ...opportunities.interactions]);
  const doubters = [trail.kesho.ring];
  const alarms = new Alarms(guards, crowd, player, [porters, prisoners, clerk, trail.kesho]);
  const combat = new Combat(ctx, player, {
    combatants: guards,
    victims: () => [...(target.present ? [target] : []), ...guards, ...crowd.living, ...porters.living, munshi, trail.kesho.body, ...(chase.victim ? [chase.victim] : []), ...(double.victim ? [double.victim] : [])]
      .filter((v) => v.alive && !(trail.sparing && v === trail.kesho.body) && !chase.spares(v)),
    kindOf: (v: Victim) => (v === target ? 'target' : guards.includes(v as never) ? 'guard' : 'civilian'),
    onKill: (v: Victim) => {
      if (v === target) targetDown();
      alarms.killed(v.position);
      if (v === double.nathu) double.struck();
    },
  });
  for (const [x, y, z] of KNIFE_CACHES) combat.addKnifeCache(new Vector3(x, y, z));
  const overlay = new Overlay(ctx, player, guards, double.mark, combat);
  const endScreen = new EndScreen({ again: restart, resume: () => (flow.checkpoint ? resume() : restart()) });
  let state: MissionState = 'title';
  let blended = false;
  let restricted = false;
  /** End screens ignore input briefly, so a mashed jump doesn't skip them. */
  let screenTime = 0;
  const restartHold = new HoldToRestart();
  /** Seconds left before guards may notice the player again (after a cutscene). */
  let blindTime = 0;
  placeMunshi();

  titlePage.whenBegun(() => {
    ctx.input.lockPointer();
    flow.begin();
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
    if (state === 'title' && confirmPressed()) titlePage.begin();
    else if (state === 'failed' && flow.checkpoint && confirmPressed()) resume();
    else if (held || (over && (confirmPressed() || ctx.input.wasPressed('KeyR')))) restart();
  }

  function dispatch(event: MissionEvent): void {
    const previous = state;
    state = transition(state, event);
    if (state === previous) return;
    events.emit('missionState', { state });
    if (state === 'complete' || state === 'failed') {
      document.exitPointerLock();
      flow.over();
      if (state === 'failed') flow.book.died();
      const complete = state === 'complete';
      endScreen.show(state, {
        text: closing(complete, flow.book.now, done), done: optionalLines(done), rows: complete ? rows(flow.book.now) : [],
        from: flow.checkpoint?.label ?? null,
      });
    } else {
      endScreen.hide();
    }
  }

  /** The mark is dead: the qila learns of it, from the palace outward. */
  function targetDown(): void {
    const { x, y, z } = target.position;
    flow.killed({ at: { x, y, z }, unseen: !guards.some((g) => g.aware) && !witnessed(), indoors: inBox(target.position, FORT_PLAN.daftar.room) });
    dispatch('targetKilled');
  }

  /** Someone on watch has a clear view of the body. */
  function witnessed(): boolean {
    return guards.some((g) => g.alive && g.position.distanceTo(target.position) < KILL_WITNESS_RANGE && g.canSee(target.position, BODY_HEIGHT));
  }

  function restart(): void {
    player.teleport(PLAYER_SPAWN[0], 0, PLAYER_SPAWN[1], 0);
    target.reset();
    resetWorld();
    flow.begin();
    dispatch('restart');
  }

  /** From the last checkpoint: the garrison is back at its posts, and what had been done stays done. */
  function resume(): void {
    const from = flow.checkpoint!;
    player.teleport(from.at.x, from.at.y, from.at.z, from.yaw);
    if (from.state === 'stalk') target.reset();
    resetWorld();
    opportunities.replay(from.performed);
    double.restore(from);
    blindTime = WATCH_GRACE;
    flow.resume(from);
    dispatch(from.state === 'escape' ? 'resumeEscape' : 'resume');
  }

  function resetWorld(): void {
    for (const guard of guards) guard.reset();
    crowd.reset();
    porters.reset();
    prisoners.reset();
    doors.reset();
    portering.reset();
    opportunities.reset();
    double.reset();
    interactions.reset();
    done.clear();
    placeMunshi();
    combat.reset();
    alarms.reset();
    ctx.input.lockPointer();
  }

  function playerBlended(): boolean {
    const hidingIn = blendCrowd(restricted, porters.positions, crowd.positions);
    // Two men standing to talk are company too, in the street.
    const neighbours = countWithin(player.position, hidingIn, DETECTION.blendRadius)
      + (restricted ? 0 : countWithin(player.position, flow.standing, DETECTION.companyRadius));
    return isBlended({ mode: player.mode, gait: player.gait, onRoof: player.onRoof, neighbours });
  }

  function updateActors(dt: number, watching: boolean, scene?: { markHeld: boolean }): void {
    // Mukund is not at his desk for a man who has not yet taken the clerk's pass.
    target.present = trail.hasPass;
    double.walk(dt, guards, trail.hasPass);
    const kesho = trail.kesho.position;
    const obstacles = [player.position, kesho, ...flow.standing, ...(target.present ? [target.position] : []), ...guards.map((g) => g.position)];
    crowd.update(dt, obstacles);
    porters.update(dt, [
      { position: player.position, space: PLAYER_SPACE },
      { position: kesho, space: BODY_SPACE },
      ...guards.filter((g) => g.alive).map((g) => ({ position: g.position, space: BODY_SPACE })),
    ]);
    prisoners.update(dt);
    doors.update(dt);
    const rateScale = suspicionScale(restricted);
    const suspect = restricted || state === 'escape';
    fort.update(chase.warned);
    for (const guard of guards) guard.update(dt, { player, blended, watching, rateScale: rateScale * fort.sharpness(guard), scene: !!scene, suspect, passes: portering.passes(guard), dark: inTheDark(guard.position, player.position) });
    keepApart(guards.filter((g) => g.alive), [{ position: player.position, space: PLAYER_SPACE }, { position: kesho, space: BODY_SPACE }], dt);
    alarms.afterGuards(dt, restricted);
    if (!scene?.markHeld) target.update(dt, guards, player);
    trail.update(dt, flow.step.id, watching, blended);
    clerk.update(dt);
    munshi.update(dt);
  }

  /** The nearest interaction in reach is offered; E performs it (instead of a strike) outside a fight. */
  function updateInteractions(): void {
    const active = isLive(state) && player.mode === 'ground' && !combat.inFight && !double.holding;
    const did = interactions.update(player.position, ctx.input, active);
    if (did && FEEDBACK[did.id]) overlay.toast(FEEDBACK[did.id]);
    if (active) portering.putDownOnE(!!interactions.prompt);
  }

  function updateOverlay(realDt: number): void {
    const found = isLive(state) ? interactions.discovered(player.position) : [];
    const places = flow.marks(); // what he knows of a place names it better than finding it did
    const known = places.filter((m) => !found.some((f) => f.id === m.id));
    overlay.update(realDt, {
      state, objective: flow.objective, goal: flow.goal, doubters, showMark: state === 'stalk' && flow.showsMark, blended, restricted,
      creeping: player.gait === 'sneak',
      marks: [...found.map((i) => ({ id: i.id, at: i.at(), label: i.label, ...places.find((m) => m.id === i.id) })), ...known],
      detection: suspicion(), strikeReady: isLive(state) && bladeFree() && combat.strikeReady(),
      action: trail.prompt ?? interactions.prompt?.label ?? null, notes: optionalLines(done), load: portering.card,
    });
  }

  /** Neither on top of the man he has caught nor under a load: E may be a blade, and is offered as one. */
  function bladeFree(): boolean {
    return !chase.holding && !portering.carrying && !double.holding;
  }

  /** How near anyone is to being sure of him: a guard, or the man he is following. */
  function suspicion(): number {
    return Math.max(mostAlert(guards), trail.kesho.doubt);
  }

  return {
    get state() { return state; },
    get detection() { return suspicion(); },
    get blended() { return blended; },
    get restricted() { return restricted; },
    get fleeing() { return crowd.fleeing; },
    thinCrowd: (on: boolean) => { crowd.strained = on; },
    get ledger() { return done.has('ledger'); },
    get done() { return optionalLines(done); },
    target,
    guards: garrison,
    hall,
    watch,
    combat,
    minimap: overlay.minimap,
    get step() { return flow.step.id; },
    get overlooked() { return flow.overlooked; },
    get record() { return flow.book.now; },
    deeds: done,
    get nathuDead() { return double.nathuDead; }, double,
    get checkpoint() { return flow.checkpoint?.label ?? null; },
    get porters() { return porters.positions; },
    clerk: munshi.position,
    trail,
    get hasPass() { return trail.hasPass; },
    portering,
    prisoners,
    update(realDt: number) {
      const dt = realDt * timeWarp.factor;
      screenTime = state === 'complete' || state === 'failed' ? screenTime + realDt : 0;
      handleScreens(realDt);
      restricted = inRestricted(player.position, FORT_PLAN.restricted);
      blended = isLive(state) && playerBlended();
      blindTime = Math.max(0, blindTime - realDt);
      updateActors(dt, isLive(state) && blindTime === 0);
      if (isLive(state)) portering.update(dt, state, combat.inFight);
      trail.holdBlade(dt, ctx.input);
      double.holdKeys(ctx.input);
      updateInteractions();
      combat.update(dt, isLive(state));
      for (const guard of guards) guard.pose();
      double.update(dt, combat.inFight);
      alarms.duringFight(dt, combat.inFight);
      if (player.mode === 'dead' && isLive(state)) dispatch('died');
      if (state === 'escape' && onSafehouseRoof(player.position)) dispatch('reachedSafehouse');
      const strikeReady = bladeFree() && combat.foeAtHand();
      if (isLive(state)) flow.update(dt, realDt, { state, blended, detection: suspicion(), inFight: combat.inFight, strikeReady });
      updateOverlay(realDt);
      timeWarp.tick(realDt);
    },
    ambient(dt: number, markHeld = false) {
      blindTime = WATCH_GRACE;
      updateActors(dt, false, { markHeld });
    },
    restart,
  };
}

function mostAlert(guards: readonly GuardView[]): number {
  return guards.reduce((max, g) => Math.max(max, g.detection), 0);
}
