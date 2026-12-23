// Walks the real player out of somewhere with his own controls, against live guards and with his own health, and tells
// how it went. He knows the way round walls (the guards' own paths) and nothing else: he does not wait, hide or fight.
// `run`: 'never', 'always', or 'hunted' (he walks until someone is after him, as an unhurried player does).
export function leaveFor(page, { x, z }, { run = 'hunted', seconds = 150, speed = 1 } = {}) {
  return page.evaluate(async ({ x, z, run, seconds, speed }) => {
    const { PathFollower, pathfinderFor } = await import('/src/ai/pathfinder.ts');
    const { events } = await import('/src/core/events.ts');
    const K = window.__khanjar;
    const { mission, player, collision } = K;
    const path = new PathFollower(player.position);
    const keys = player.ctx.input.down;
    const report = { run, out: false, died: false, seconds: 0, sights: 0, blows: 0, health: 1, hunters: 0, after: [], firstHunted: null, trail: [] };
    const listeners = [
      events.on('alert', ({ cause }) => { if (cause === 'sight') report.sights++; }),
      events.on('playerHurt', ({ health, max }) => { report.blows++; report.health = +(health / max).toFixed(2); }),
    ];
    const hunting = () => mission.guards.filter((g) => g.alive && g.aware).length;
    const update = player.update;
    K.timeScale = speed;
    return new Promise((done) => {
      const finish = () => {
        player.update = update;
        K.timeScale = 1;
        keys.clear();
        for (const off of listeners) off();
        done({ ...report, seconds: +report.seconds.toFixed(1), after: report.after.join(' '), trail: report.trail.join(' ') });
      };
      player.update = (dt) => {
        const next = path.steer(pathfinderFor(collision), { x, y: 0, z }, dt);
        const hunters = hunting();
        const hurry = run === 'always' || (run === 'hunted' && hunters > 0);
        keys[next ? 'add' : 'delete']('KeyW');
        keys[next && hurry ? 'add' : 'delete']('ShiftLeft');
        if (next) player.camera.yaw = Math.atan2(next.x - player.position.x, next.z - player.position.z);
        update.call(player, dt);
        report.seconds += dt;
        report.hunters = Math.max(report.hunters, hunters);
        if (hunters && report.firstHunted === null) report.firstHunted = +report.seconds.toFixed(1);
        // Every five seconds: how many are on him, and where he has got to.
        if (report.seconds / 5 > report.after.length) {
          report.after.push(hunters);
          report.trail.push(`${player.position.x.toFixed()}/${player.position.z.toFixed()}`);
        }
        report.out = Math.hypot(player.position.x - x, player.position.z - z) < 1.5;
        report.died = player.mode === 'dead';
        if (report.out || report.died || report.seconds > seconds) finish();
      };
    });
  }, { x, z, run, seconds, speed });
}
