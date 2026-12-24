import { configDefaults } from 'vitest/config';
import { defineConfig } from 'vite';
import { gameAssets, noAssets } from './tools/build/gameAssets.ts';

export default defineConfig({
  plugins: [gameAssets()],
  server: { port: 5173, strictPort: false, watch: { ignored: ['**/.claude/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  // The workers calculate with three's vectors and shapes and never draw: taken from its source, the rest of it stays out.
  worker: { plugins: () => [noAssets(), { name: 'three-in-parts', enforce: 'pre', resolveId(id, importer) { return id === 'three' ? this.resolve('three/src/Three.js', importer) : null; } }] },
  // Agent worktrees live under .claude/; their copies of the tests are not ours.
  // The time limit only catches a test that hangs: beside browser runs the slow ones take many times as long.
  test: { exclude: [...configDefaults.exclude, '.claude/**'], testTimeout: 60_000 },
});
