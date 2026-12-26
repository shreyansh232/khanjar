// The page's side of fightMotion.mjs: moves the game on picture by picture and notes where every fighter's joints are.
import { Box3, Matrix4, Vector3 } from 'three';

const JOINTS = ['pelvis', 'spine_03', 'neck_01', 'Head', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r',
  'foot_l', 'foot_r', 'ball_l', 'ball_r'];
const WEAPONS = ['talwar_hand', 'khanjar_hand'];
/** Men farther from him than this (m) are no part of the scene. */
const REACH = 6;

/** The far end of a weapon, in its own space: the end of its mesh's longest side away from the grip. */
const tips = new WeakMap();
function tipOf(weapon) {
  if (tips.has(weapon)) return tips.get(weapon);
  weapon.updateWorldMatrix(true, true);
  const inverse = new Matrix4().copy(weapon.matrixWorld).invert();
  const box = new Box3();
  weapon.traverse((o) => {
    if (!o.geometry) return;
    o.geometry.computeBoundingBox();
    box.union(o.geometry.boundingBox.clone().applyMatrix4(new Matrix4().multiplyMatrices(inverse, o.matrixWorld)));
  });
  const size = box.getSize(new Vector3());
  const axis = size.x > size.y && size.x > size.z ? 'x' : size.y > size.z ? 'y' : 'z';
  const tip = box.getCenter(new Vector3());
  tip[axis] = -box.min[axis] > box.max[axis] ? box.min[axis] : box.max[axis];
  tips.set(weapon, tip);
  return tip;
}

function man(id, character, alive) {
  const { root } = character;
  root.updateWorldMatrix(true, true);
  const at = (name) => root.getObjectByName(name).getWorldPosition(new Vector3()).toArray();
  const weapon = WEAPONS.map((name) => root.getObjectByName(name)).find((o) => o?.visible);
  const blade = weapon && [weapon.getWorldPosition(new Vector3()), weapon.localToWorld(tipOf(weapon).clone())].map((v) => v.toArray());
  const local = new Matrix4().copy(root.matrixWorld).invert();
  const joints = Object.fromEntries(JOINTS.map((name) => [name, at(name)]));
  const own = Object.fromEntries(JOINTS.map((name) => [name, new Vector3(...joints[name]).applyMatrix4(local).toArray()]));
  return { id, alive, joints, own, blade: blade ?? null };
}

/** `count` pictures of the game, each the fighters as they are after it. */
export function sample(count) {
  const { player, mission } = window.__khanjar;
  const pictures = [];
  for (let i = 0; i < count; i++) {
    window.__film.advance(1 / window.__film.PICTURES_PER_SECOND);
    const guards = mission.guards
      .map((guard, index) => ({ guard, index }))
      .filter(({ guard }) => guard.body.character.root.position.distanceTo(player.character.root.position) < REACH);
    pictures.push([
      man('him', player.character, player.mode !== 'dead'),
      ...guards.map(({ guard, index }) => man(`guard ${index}`, guard.body.character, guard.fighter.state !== 'dead')),
    ]);
  }
  return pictures;
}
