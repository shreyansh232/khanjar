// Walks the real player after Kesho along Kesho's own steps, with his own keys, as a player who minds himself would:
// some metres behind, stopping while the man looks round, hurrying only when he is getting away. It stops when
// `until` holds in the page (a source string with `kesho` and `report` in scope) or after `seconds` of game time.
export function shadow(page, { until = 'kesho.arrived && report.behind < 14', gap = 9, seconds = 240, speed = 1 } = {}) {
  return page.evaluate(({ until, gap, seconds, speed }) => new Promise((done) => {
    const K = window.__khanjar;
    const { player, mission } = K;
    const { kesho } = mission.trail;
    const holds = new Function('kesho', 'report', `return ${until}`);
    const keys = player.ctx.input.down;
    const update = player.update;
    const far = ([x, z], to) => Math.hypot(x - to.x, z - to.z);
    // Kesho's steps, and how far along them Arman has walked, both kept from one call to the next.
    const trail = (window.__shadow ??= { crumbs: [[kesho.position.x, kesho.position.z]], next: null });
    const report = { seconds: 0, doubt: 0, lost: false, modes: [], farthest: 0, behind: 0, ran: 0, met: false };
    K.timeScale = speed;
    const finish = () => {
      player.update = update;
      K.timeScale = 1;
      keys.clear();
      report.seconds = +report.seconds.toFixed(1);
      report.doubt = +report.doubt.toFixed(2);
      report.farthest = +report.farthest.toFixed(1);
      report.ran = +report.ran.toFixed(1);
      done(report);
    };
    player.update = (dt) => {
      const k = kesho.position;
      const { crumbs } = trail;
      const last = crumbs.at(-1);
      if (Math.hypot(k.x - last[0], k.z - last[1]) > 0.6) crumbs.push([k.x, k.z]);
      // Nothing to follow until he has gone by and on: then from the step of his nearest to where Arman stands.
      if (trail.next === null && crumbs.length > 8 && kesho.position.z < -4) {
        trail.next = crumbs.reduce((best, c, i) => (far(c, player.position) < far(crumbs[best], player.position) ? i : best), 0);
      }
      const mode = kesho.quarry.mode;
      if (report.modes.at(-1) !== mode) report.modes.push(mode);
      report.doubt = Math.max(report.doubt, kesho.doubt);
      report.lost ||= kesho.lost;
      report.farthest = Math.max(report.farthest, Math.hypot(k.x - player.position.x, k.z - player.position.z));
      keys.delete('KeyW');
      keys.delete('ShiftLeft');
      if (trail.next !== null) {
        while (trail.next < crumbs.length - 1 && far(crumbs[trail.next], player.position) < 0.9) trail.next++;
        let behind = far(crumbs[trail.next], player.position);
        for (let i = trail.next + 1; i < crumbs.length; i++) behind += Math.hypot(crumbs[i][0] - crumbs[i - 1][0], crumbs[i][1] - crumbs[i - 1][1]);
        report.behind = behind;
        const looking = mode === 'warning' || mode === 'looking';
        if (behind > gap && !looking) {
          const [x, z] = crumbs[trail.next];
          player.camera.yaw = Math.atan2(x - player.position.x, z - player.position.z);
          keys.add('KeyW');
          if (behind > 20) {
            keys.add('ShiftLeft');
            report.ran += dt;
          }
        }
      } else {
        report.behind = Math.hypot(k.x - player.position.x, k.z - player.position.z);
      }
      update.call(player, dt);
      report.seconds += dt;
      report.met = holds(kesho, report);
      if (report.met || report.seconds > seconds) finish();
    };
  }), { until, gap, seconds, speed });
}
