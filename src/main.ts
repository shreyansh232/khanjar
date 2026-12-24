// Builds the scene behind the title page, wires world, characters, player and mission, runs the loop.
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { pathfinderFor } from './ai/pathfinder';
import { createAudio } from './audio';
import { loadCharacters } from './characters/factory';
import { CollisionWorld } from './core/collision';
import { frameTime } from './core/frameTime';
import { Input } from './core/input';
import type { GameContext } from './core/types';
import { exposeDebug } from './debug';
import { type Attempt, keepAttempt } from './game/attempt';
import { createMission } from './game/mission';
import { breaks } from './loading/frames';
import { NEED, watchOpening } from './loading/line';
import { fetchNearestFirst } from './loading/nearness';
import { keepForNextTime } from './loading/offline';
import { hangWith, hungWithin } from './loading/pictures';
import { openView } from './player/openView';
import { createPlayer } from './player/player';
import { createRenderer } from './render/renderer';
import { createStory } from './story';
import { FillLight } from './story/fillLight';
import { loadSheets } from './story/sheets';
import { createPause } from './ui/pause';
import { watchPicture } from './ui/pictureLost';
import type { TitlePage } from './ui/titlePage';
import { buildWorld } from './world/build';
import { addLayoutColliders } from './world/colliders';
import { PLAYER_SPAWN } from './world/layout';

/** Caps a frame's step so a stalled tab doesn't tunnel the player through walls. */
const MAX_DT = 1 / 20;
/** Of the wait behind the title page, how much is fetching; the rest is the first drawing. On a first visit they take about as long. */
const FETCHING = 0.5;
/** What stands this near (m) to his first step is there before the game can begin; the rest comes behind the first scene. */
const STREET = 30;

/** `kept`: what a page that lost its picture left behind, to go on from. */
export async function startGame(titlePage: TitlePage, kept: Attempt | null = null): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game');
  if (!canvas) throw new Error('#game canvas missing');

  const view = createRenderer(canvas);
  const scene = new Scene();
  const camera = new PerspectiveCamera(60, 1, 0.1, 1500);
  const collision = new CollisionWorld();
  addLayoutColliders(collision);

  const wait = { fetched: 0, prepared: 0 };
  const tell = (more: Partial<typeof wait>): void => {
    Object.assign(wait, more);
    titlePage.progress(FETCHING * wait.fetched + (1 - FETCHING) * wait.prepared);
  };
  watchOpening((share) => tell({ fetched: share }));
  hangWith(view.renderer);
  const start = new Vector3(PLAYER_SPAWN[0], 0, PLAYER_SPAWN[1]);
  const fill = new FillLight(scene);
  const world = buildWorld(scene, collision).then(() => {
    fetchNearestFirst(scene, start);
    view.prepare(scene, camera, (share) => tell({ prepared: share })); // while the people are still on their way
  });
  const [characters] = await Promise.all([loadCharacters(), world, loadSheets()]);
  await hungWithin(NEED.opening);
  const ctx: GameContext = { scene, camera, collision, input: new Input(canvas), characters };
  // Each of these takes long enough to be felt, so the title page gets its turn in between.
  const breather = breaks();
  await breather();
  const player = createPlayer(ctx, start);
  await breather();
  const mission = createMission(ctx, player, titlePage);
  if (kept?.knowledge) mission.goOnFrom(kept.knowledge);
  const debug = exposeDebug({ player, mission, collision, camera });
  await breather();
  debug.audio = createAudio({ player, mission, camera, collision });
  debug.renderer = view.renderer;
  await breather();
  const story = (debug.story = createStory(ctx, player, mission, fill, kept?.scenes));
  watchPicture(canvas, () => {
    view.renderer.setAnimationLoop(null);
    if (mission.state === 'title') titlePage.fail('The graphics card dropped the picture.');
    else keepAttempt({ scenes: story.seen, knowledge: mission.knowledge });
    return mission.state !== 'title';
  });

  const resize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    view.resize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', resize);
  resize();
  canvas.addEventListener('click', () => {
    if (mission.state !== 'title') ctx.input.lockPointer();
  });
  const pause = createPause({
    input: ctx.input,
    canvas,
    playing: () => mission.state === 'stalk' || mission.state === 'escape',
    cutscene: () => story.playing !== null,
    changingPicture: () => view.changingQuality,
    restart: () => mission.restart(),
  });

  titlePage.tell('Preparing the graphics. This takes longest the first time.');
  await view.rehearse().catch((err: unknown) => {
    console.warn('not everything was drawn beforehand, so play may stutter at first:', err);
  });

  await hungWithin(STREET); // his first steps, should the first scene be skipped

  const pathfinder = pathfinderFor(collision);
  let last = frameTime();
  view.renderer.setAnimationLoop(() => {
    const now = frameTime();
    const elapsed = Math.min((now - last) / 1000, MAX_DT);
    last = now;
    const dt = elapsed * (debug.timeScale ?? 1);
    ctx.input.poll(dt);
    const paused = pause.update();
    if (view.changingQuality) return ctx.input.endFrame();
    if (!paused) {
      if (!story.update(dt)) {
        if (mission.state !== 'title') player.update(dt);
        mission.update(dt);
      }
      pathfinder.tick();
    }
    player.readScenery(elapsed);
    debug.cameraOverride?.(camera);
    openView(camera, story.playing || mission.state === 'title' ? null : player.position);
    view.render(scene, camera);
    ctx.input.endFrame();
  });
  titlePage.ready();
  await hungWithin(Infinity);
  keepForNextTime();
  document.body.dataset.ready = 'true'; // for the browser checks: from here on nothing changes by itself
}
