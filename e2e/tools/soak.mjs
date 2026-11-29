// Leak soak: node e2e/tools/soak.mjs [seconds=240] [sampleSeconds=15]
// Plays in a loop (street walk/run, fights with kills, restarts, a climb) and logs every sample: rAF frame
// time p50/p95/max, JS heap after a forced GC (retained, so garbage doesn't mask a leak), renderer.info
// calls/geometries/textures, scene object count, live audio voices, event-bus listener total, guards.
import { bootGame } from '../harness.mjs';

const total = Number(process.argv[2] ?? 240);
const every = Number(process.argv[3] ?? 15);
const game = await bootGame();
const { page, run } = game;
await game.begin();
await game.setInvulnerable(true, { blind: false });
const cdp = await page.context().newCDPSession(page);
await run(() => {
  window.__dts = [];
  let t = performance.now();
  const tick = (now) => { window.__dts.push(now - t); t = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});

async function sample(label) {
  await cdp.send('HeapProfiler.collectGarbage');
  const s = await run(async () => {
    const k = window.__khanjar;
    const { events } = await import('/src/core/events.ts');
    const dts = window.__dts.splice(0).sort((a, b) => a - b);
    const at = (q) => dts[Math.min(dts.length - 1, Math.floor(dts.length * q))] ?? 0;
    let objects = 0;
    k.player.character.root.parent.traverse(() => { objects++; });
    const info = k.renderer.info;
    let listeners = 0;
    for (const set of events.listeners.values()) listeners += set.size;
    return {
      p50: at(0.5), p95: at(0.95), max: dts[dts.length - 1] ?? 0, objects, listeners,
      calls: info.render.calls, geo: info.memory.geometries, tex: info.memory.textures,
      voices: k.audio?.voices ?? 0, guards: k.mission.guards.length, dom: document.getElementsByTagName('*').length,
    };
  });
  const heap = (await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6;
  console.log(JSON.stringify({ t: label, heapMB: +heap.toFixed(1), ...s, p50: +s.p50.toFixed(1), p95: +s.p95.toFixed(1), max: +s.max.toFixed(1) }));
}

const fight = async () => {
  await game.teleport(0, 0, -32);
  await run(() => {
    const [a, b] = window.__khanjar.mission.guards;
    for (const [g, x] of [[a, 0], [b, 1.5]]) { g.position.set(x, 0, -29.8); g.provoke({ x: 0, z: -32 }); }
  });
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press(i % 5 === 4 ? 'Space' : 'KeyE');
    await page.waitForTimeout(260);
  }
};
const walk = async () => {
  await game.teleport(0, 0, -30);
  await game.holdUntil(['KeyW'], (s) => s.z > -20, 3);
  await game.holdUntil(['ShiftLeft', 'KeyW'], (s) => s.z > -8, 3);
};
const climb = async () => {
  await game.teleport(-2.6, 0, -17);
  await page.keyboard.down('KeyD');
  await game.until((s) => s.x < -2.8, 2);
  await page.keyboard.down('Space');
  await game.until((s) => s.onRoof, 6);
  await page.keyboard.up('Space'); await page.keyboard.up('KeyD');
};
const restart = async () => { await page.keyboard.press('KeyR'); await game.waitState('stalk', 5000); };

const start = Date.now();
let nextSample = 0;
await sample('0s');
for (let cycle = 0; (Date.now() - start) / 1000 < total; cycle++) {
  for (const act of [walk, fight, restart, climb, restart]) {
    await act();
    const elapsed = (Date.now() - start) / 1000;
    if (elapsed >= nextSample + every) { nextSample = elapsed; await sample(`${Math.round(elapsed)}s`); }
  }
}
await sample('end');
await game.finish();
