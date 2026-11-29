// Where does the garbage come from? node e2e/tools/allocs.mjs [seconds=5]
// Samples V8 allocations in the busy bazaar and prints the heaviest allocating functions.
import { bootGame } from '../harness.mjs';

const seconds = Number(process.argv[2] ?? 5);
const game = await bootGame();
await game.begin();
await game.setInvulnerable(true);
await game.teleport(0, 0, -8);
await game.waitGame(1);
const cdp = await game.page.context().newCDPSession(game.page);
await cdp.send('HeapProfiler.enable');
await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
await game.page.waitForTimeout(seconds * 1000);
const { profile } = await cdp.send('HeapProfiler.stopSampling');
const totals = new Map();
const walk = (node) => {
  const f = node.callFrame;
  const key = `${f.functionName || '(anon)'} ${f.url.split('/').slice(-2).join('/')}:${f.lineNumber}`;
  totals.set(key, (totals.get(key) ?? 0) + node.selfSize);
  node.children.forEach(walk);
};
walk(profile.head);
const all = [...totals.values()].reduce((a, b) => a + b, 0);
for (const [k, v] of [...totals].sort((a, b) => b[1] - a[1]).slice(0, 14)) {
  console.log(`${(v / 1e6 / seconds).toFixed(2).padStart(6)} MB/s  ${k}`);
}
console.log(`total sampled live+freed ≈ ${(all / 1e6 / seconds).toFixed(1)} MB/s`);
await game.finish();
