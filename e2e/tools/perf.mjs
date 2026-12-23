// Frame-time and garbage probe: node e2e/tools/perf.mjs [seconds=5] [street|fight|roof|fort|fortfight|palace|a district of MAP_SPOTS]
// Samples rAF deltas (p50/p95/p99/max, main-thread ms per frame, frames > 33 ms per minute), draw calls, triangles and the JS heap's
// allocation rate (sum of heap growth between samples, so collections don't hide garbage) while the player
// stands in the busy bazaar, in a 3-guard fight there or in the fort's outer ward, on a roof overlooking the bazaar, or in the ward or the palace court.
// `width` is the picture's true width: less than 1.5 x the window means the resolution was lowered to keep up. Quote `load` with the numbers.
import { loadavg } from 'node:os';
import { bootGame } from '../harness.mjs';

const seconds = Number(process.argv[2] ?? 5);
const scenario = process.argv[3] ?? 'street';
const fight = scenario.endsWith('fight');
const game = await bootGame();
await game.begin();
await game.setInvulnerable(true, { blind: !fight });
/** Busy or far-seeing places in the newer quarters; the last two look over them from above. */
const MAP_SPOTS = {
  mohalla: [-10, 0, -64], square: [-92, 0, 56], mansion: [-130, 0, 71.6], nakhas: [-88, 0, -47], marble: [-153.5, 0, -63.5],
  sarai: [44, 0, 0.6], katra: [38, 0, 62.6], garden: [43.5, 0, 112], village: [54, 0, -70], ghat: [-158, 0, 113],
  tripolia: [-74, 11.2, 44.5], rampart: [-76, 14.1, -18],
};
const SPOTS = {
  roof: [-8, 7, -20], fort: [-98, 0, -3], fortfight: [-98, 0, -3], palace: [-130, 0, 3], fight: [0, 0, -32], street: [0, 0, -8], ...MAP_SPOTS,
};
const spot = SPOTS[scenario];
await game.teleport(...spot);
if (fight) {
  await game.run(([x, y, z]) => {
    const [a, b, c] = window.__khanjar.mission.guards;
    for (const [g, aside] of [[a, 0], [b, 2], [c, -2]]) { g.position.set(x + aside, y, z + 2.5); g.provoke({ x, z }); }
  }, spot);
}
await game.waitGame(1);
const cdp = await game.page.context().newCDPSession(game.page);
await cdp.send('Runtime.enable');
await cdp.send('Performance.enable');
const busy = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value;
const busyStart = await busy();
const frames = [];
let allocated = 0;
let last = (await cdp.send('Runtime.getHeapUsage')).usedSize;
const end = Date.now() + seconds * 1000;
await game.run(() => {
  window.__dts = [];
  let t = performance.now();
  const tick = (now) => { window.__dts.push(now - t); t = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
while (Date.now() < end) {
  await game.page.waitForTimeout(50);
  const used = (await cdp.send('Runtime.getHeapUsage')).usedSize;
  allocated += Math.max(0, used - last);
  last = used;
}
const busySeconds = (await busy()) - busyStart;
frames.push(...(await game.run(() => window.__dts)));
frames.sort((x, y) => x - y);
const at = (q) => frames[Math.min(frames.length - 1, Math.floor(frames.length * q))];
const info = await game.run(() => { const r = window.__khanjar.renderer.info.render; return { calls: r.calls, triangles: r.triangles, width: window.__khanjar.renderer.domElement.width }; });
console.log(JSON.stringify({
  scenario, frames: frames.length, p50: +at(0.5).toFixed(1), p95: +at(0.95).toFixed(1), p99: +at(0.99).toFixed(1),
  max: +frames[frames.length - 1].toFixed(1), longPerMin: Math.round(frames.filter((f) => f > 33).length * 60 / seconds),
  cpuMsPerFrame: +(busySeconds * 1000 / frames.length).toFixed(2), allocMBps: +(allocated / 1e6 / seconds).toFixed(2), ...info, load: +loadavg()[0].toFixed(1),
}));
await game.finish();
