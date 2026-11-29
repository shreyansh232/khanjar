// PLACEHOLDER (game agent replaces): bare mission loop with one static target, no guards or HUD.
import { Vector3 } from 'three';
import type { GameContext, Mission, MissionState, Player } from '../core/types';
import { SAFEHOUSE, TARGET_ROUTE } from '../world/layout';

export function createMission(ctx: GameContext, player: Player): Mission {
  let state: MissionState = 'title';
  const target = ctx.characters.create('target', 0);
  target.root.position.set(TARGET_ROUTE[0][0], 0, TARGET_ROUTE[0][1]);
  ctx.scene.add(target.root);

  const button = document.createElement('button');
  button.textContent = 'Begin';
  button.id = 'start';
  button.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);font-size:24px';
  button.onclick = () => {
    button.remove();
    ctx.input.lockPointer();
    state = 'stalk';
  };
  document.body.append(button);

  return {
    get state() { return state; },
    detection: 0,
    blended: false,
    update() {
      if (state === 'stalk' && ctx.input.wasPressed('KeyE') && player.position.distanceTo(target.root.position) < 2) {
        player.performStab(() => target.root.removeFromParent());
        state = 'escape';
      }
      const safe = new Vector3(SAFEHOUSE.x, player.position.y, SAFEHOUSE.z);
      if (state === 'escape' && player.position.distanceTo(safe) < SAFEHOUSE.radius) state = 'complete';
    },
  };
}
