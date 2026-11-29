import { configDefaults } from 'vitest/config';
import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5173, strictPort: false, watch: { ignored: ['**/.claude/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  // Agent worktrees live under .claude/; their copies of the tests are not ours.
  test: { exclude: [...configDefaults.exclude, '.claude/**'] },
});
