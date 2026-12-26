// Takes the real player where he is sent with his own keys, looking where he is going, as one who knows the way would:
// one leg after another, over roofs and leaps. A leg ends when he is by `to`, or when `until` holds of the player.

const KEYS = {
  walk: ['KeyW'],
  run: ['KeyW', 'ShiftLeft'],
  // Free-running takes walls and gaps; "down" lowers him over an edge or hops him off it.
  free: ['KeyW', 'ShiftLeft', 'Space'],
  down: ['KeyW', 'ShiftLeft', 'KeyC'],
};

/** Returns where he got to: `legs` done in full, or the leg that took more than `seconds`. */
export function travel(page, legs, { seconds = 20 } = {}) {
  return page.evaluate(({ legs, seconds, KEYS }) => new Promise((done) => {
    const { player } = window.__khanjar;
    const keys = player.ctx.input.down;
    const update = player.update;
    const tests = legs.map(({ until }) => until && new Function('p', `return ${until}`));
    let leg = 0;
    let spent = 0;
    let total = 0;
    const finish = (ok) => {
      player.update = update;
      keys.clear();
      const { x, y, z } = player.position;
      done({ ok, leg, seconds: +total.toFixed(1), at: [+x.toFixed(1), +y.toFixed(1), +z.toFixed(1)], mode: player.mode });
    };
    player.update = (dt) => {
      const { to: [x, z], gait = 'free' } = legs[leg];
      player.camera.yaw = Math.atan2(x - player.position.x, z - player.position.z);
      keys.clear();
      for (const key of KEYS[gait]) keys.add(key);
      update.call(player, dt);
      spent += dt;
      total += dt;
      const there = tests[leg] ? tests[leg](player) : Math.hypot(x - player.position.x, z - player.position.z) < 1.2;
      if (there) {
        leg++;
        spent = 0;
        if (leg === legs.length) finish(true);
      } else if (spent > seconds) {
        finish(false);
      }
    };
  }), { legs, seconds, KEYS });
}
