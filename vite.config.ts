import { configDefaults } from 'vitest/config';
import { defineConfig } from 'vite';
import { gameAssets } from './tools/build/gameAssets.ts';

export default defineConfig({
  plugins: [gameAssets()],
  server: { port: 5173, strictPort: false, watch: { ignored: ['**/.claude/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  // Agent worktrees live under .claude/; their copies of the tests are not ours.
  // The time limit only catches a test that hangs: beside browser runs the slow ones take many times as long.
  test: { exclude: [...configDefaults.exclude, '.claude/**'], testTimeout: 60_000 },
});
