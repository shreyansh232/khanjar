// PLACEHOLDER (player agent replaces): walk/run/jump with a fixed-offset camera.
// No climbing. Kept just functional enough for the game agent to test against.
import { Vector3 } from 'three';
import type { Gait, GameContext, Player, PlayerMode } from '../core/types';

const RADIUS = 0.3;
const HEIGHT = 1.8;
const GRAVITY = 20;

export function createPlayer(ctx: GameContext, spawn: Vector3): Player {
  const character = ctx.characters.create('player', 0);
  ctx.scene.add(character.root);
  const position = spawn.clone();
  const velocity = new Vector3();
  let mode: PlayerMode = 'ground';
  let gait: Gait = 'idle';
  let actionTimer = 0;
  let onRoof = false;

  const player: Player = {
    character,
    position,
    yaw: 0,
    get mode() { return mode; },
    get gait() { return gait; },
    get onRoof() { return onRoof; },
    performStab(onHit) {
      mode = 'action';
      actionTimer = 0.6;
      onHit();
    },
    kill() { mode = 'dead'; },
    teleport(x, y, z) {
      position.set(x, y, z);
      velocity.set(0, 0, 0);
      mode = 'ground';
    },
    update(dt) {
      const { input, collision, camera } = ctx;
      player.yaw -= input.mouseDelta().x * 0.003;
      if (mode === 'action') {
        actionTimer -= dt;
        if (actionTimer <= 0) mode = 'ground';
      }
      const move = new Vector3();
      if (mode === 'ground' || mode === 'air') {
        const f = Number(input.isDown('KeyW')) - Number(input.isDown('KeyS'));
        const s = Number(input.isDown('KeyD')) - Number(input.isDown('KeyA'));
        const sin = Math.sin(player.yaw);
        const cos = Math.cos(player.yaw);
        move.set(sin * f - cos * s, 0, cos * f + sin * s);
        if (move.lengthSq() > 0) move.normalize();
        const running = input.isDown('ShiftLeft');
        gait = move.lengthSq() === 0 ? 'idle' : running ? 'run' : 'walk';
        move.multiplyScalar(running ? 6 : 2);
        if (mode === 'ground' && input.wasPressed('Space')) velocity.y = 7;
      }
      velocity.y -= GRAVITY * dt;
      const res = collision.move(position, new Vector3(move.x * dt, velocity.y * dt, move.z * dt), RADIUS, HEIGHT);
      if (res.grounded) velocity.y = 0;
      if (mode !== 'action' && mode !== 'dead') mode = res.grounded ? 'ground' : 'air';
      onRoof = res.grounded && position.y > 1;

      character.root.position.copy(position);
      character.root.rotation.y = player.yaw;
      character.update(dt);
      const back = new Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
      camera.position.copy(position).addScaledVector(back, 4).add(new Vector3(0, 2.5, 0));
      camera.lookAt(position.x, position.y + 1.5, position.z);
    },
  };
  return player;
}
