// The page's side of the film tool (filmstrip.mjs). Vite serves it into the running game, so it shares the game's three.
// It takes over the screen's clock, sets the camera and clears the stage, and hands back one picture at a time.
import { Box3, BoxGeometry, GridHelper, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';

export const PICTURES_PER_SECOND = 60;
const PICTURE_MS = 1000 / PICTURES_PER_SECOND;
/** A framed camera's height closes on his with this time constant (s), so a pull upward shows on screen. */
const GLIDE_SECONDS = 0.2;
/** Guards this near him (m) stay in a fight scene. */
const FIGHT_REACH = 4.5;

let now = 0;
let waiting = [];
let released = false;

/** Takes the screen's clock over: from here on the game moves only when told, by exact steps. */
export async function holdClock() {
  now = Number(document.timeline.currentTime);
  Object.defineProperty(document.timeline, 'currentTime', { configurable: true, get: () => now });
  const realFrame = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => waiting.push(callback);
  await new Promise((resolve) => realFrame(resolve)); // the frame already asked for goes by first
}

/** One picture's worth of game: the frame callbacks run here, so the canvas holds the picture afterwards. */
function tick() {
  now += PICTURE_MS;
  const due = waiting;
  waiting = [];
  for (const callback of due) callback(now);
}

export function advance(seconds) {
  for (let left = Math.round(seconds * PICTURES_PER_SECOND); left > 0; left--) tick();
}

/** `source`: a function of the player, as text. Advances until it holds. */
export function advanceUntil(source, limit = 20) {
  const reached = fromText(source);
  for (let left = limit * PICTURES_PER_SECOND; !reached(window.__khanjar.player); left--) {
    if (left === 0) throw new Error(`never happened within ${limit} s of game: ${source}`);
    tick();
  }
}

const fromText = (source) => new Function('player', `return (${source})(player)`);

/** A crate in his way, `ahead` m in front of him: solid, and unnamed, so that a bare stage keeps it. */
export function crate({ ahead, height, deep, width = 1.2 }) {
  const { player, collision } = window.__khanjar;
  const { x, y, z } = player.position;
  const box = new Box3(new Vector3(x - width / 2, y, z + ahead), new Vector3(x + width / 2, y + height, z + ahead + deep));
  collision.add(box, false, 'goods');
  const mesh = new Mesh(new BoxGeometry(width, height, deep), new MeshStandardMaterial({ color: '#6e4b30', roughness: 1 }));
  box.getCenter(mesh.position);
  mesh.castShadow = mesh.receiveShadow = true;
  player.character.root.parent.add(mesh);
}

/** Sets the stage for a scenario: who and what stays in view, and where the camera stands. */
export function dress({ fight, bare, camera }) {
  clearPeople(fight);
  if (bare) clearTown();
  standCamera(camera);
}

const scene = () => window.__khanjar.player.character.root.parent;

/** Passers-by walk into the shot, so only he stays, and in a fight the guards at hand. */
function clearPeople(fight) {
  const { player, mission } = window.__khanjar;
  const him = player.character.root;
  const stay = new Set([him]);
  if (fight) {
    for (const { body } of mission.guards) {
      if (body.character.root.position.distanceTo(him.position) < FIGHT_REACH) stay.add(body.character.root);
    }
  }
  for (const o of [...scene().children]) if (o.name === 'character' && !stay.has(o)) o.removeFromParent();
}

/**
 * Takes the town away (hiding it does not last: the shadow pass shows the still world again each frame) and lays a floor
 * ruled in half metres, which shows a sliding foot. Lights, sky, people and unnamed effects (blood, sparks) stay.
 */
function clearTown() {
  const stays = (o) => o.isLight || o.type === 'Object3D' || o.name === 'sky' || o.name === 'character'
    || ((o.isMesh || o.isSprite) && !o.name);
  for (const o of [...scene().children]) if (!stays(o)) o.removeFromParent();
  const floor = new Mesh(new PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#a5826c', roughness: 1 }));
  floor.receiveShadow = true;
  const rules = new GridHelper(80, 160, '#4d382c', '#6e5242');
  rules.position.y = 0.003;
  floor.add(rules);
  floor.position.y = window.__khanjar.player.position.y;
  scene().add(floor);
}

/**
 * The camera keeps its place beside him: `side` radians round from his facing, `distance` m off, looking `lookUp` m above
 * his feet and `ahead` m in front of him. With `view` (m of height the picture spans at him) it takes a longer lens and
 * follows his height softly. A `still` camera stays where it stood round him at the start, however he turns.
 */
function standCamera({ side, distance, ahead, lookUp, view, still }) {
  const k = window.__khanjar;
  const follow = view ? 1 - Math.exp(-1 / PICTURES_PER_SECOND / GLIDE_SECONDS) : 1;
  let height = k.player.position.y;
  const first = k.player.yaw;
  k.cameraOverride = (camera) => {
    const { position } = k.player;
    const yaw = still ? first : k.player.yaw;
    height += (position.y - height) * follow;
    const x = position.x + Math.sin(yaw) * ahead;
    const z = position.z + Math.cos(yaw) * ahead;
    if (view) {
      camera.fov = 2 * Math.atan(view / 2 / distance) * (180 / Math.PI);
      camera.updateProjectionMatrix();
    }
    camera.position.set(x + Math.sin(yaw + side) * distance, height + lookUp + 0.3, z + Math.cos(yaw + side) * distance);
    camera.lookAt(x, height + lookUp, z);
  };
}

/**
 * Moves the game on by one picture and returns it as a JPEG data URL, `width` × `height` CSS pixels from the middle of
 * the canvas (so never the HUD). `release` (a function of the player, as text): once it holds, `keys` are let go.
 */
export function shoot({ width, height, release, keys }) {
  if (release && !released && fromText(release)(window.__khanjar.player)) {
    released = true;
    for (const code of keys) window.dispatchEvent(new KeyboardEvent('keyup', { code }));
  }
  tick();
  const game = document.querySelector('#game');
  const scale = game.width / game.clientWidth;
  const cut = document.createElement('canvas');
  cut.width = width;
  cut.height = height;
  cut.getContext('2d').drawImage(
    game, ((game.clientWidth - width) / 2) * scale, ((game.clientHeight - height) / 2) * scale, width * scale, height * scale,
    0, 0, width, height,
  );
  return cut.toDataURL('image/jpeg', 0.93);
}
