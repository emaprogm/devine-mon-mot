import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
const web = (p: string) => fileURLToPath(new URL(`../web/${p}`, import.meta.url));
export default defineConfig({
  resolve: {
    alias: {
      '@devine-mon-mot/shared': web('src/core/shared/index.ts'),
      '@devine-mon-mot/dict/load': web('tests/load.ts'),
      '@devine-mon-mot/dict': web('src/core/dict/index.ts'),
    },
  },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60000, hookTimeout: 60000, fileParallelism: false },
});
