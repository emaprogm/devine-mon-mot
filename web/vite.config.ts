import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const p = (s: string) => fileURLToPath(new URL(s, import.meta.url));

export default defineConfig(({ mode }) => ({
  // En mode « emulateur », l'appli parle aux émulateurs Firebase de cet ordinateur.
  define: mode === 'emulateur' ? { 'import.meta.env.VITE_EMULATEUR': JSON.stringify('1') } : {},
  plugins: [{
    name: 'csp-emulateur',
    transformIndexHtml: (html: string) => html.replace('%EMULATEUR%', mode === 'emulateur' ? ' http://127.0.0.1:8080 http://127.0.0.1:9099' : ''),
  }],
  // Chemins relatifs : la même interface s'ouvre dans Tauri (Windows, Android) et dans le navigateur.
  base: './',
  resolve: {
    alias: [
      { find: '@devine-mon-mot/dict/load', replacement: p('./tests/load.ts') },
      { find: '@devine-mon-mot/shared', replacement: p('./src/core/shared/index.ts') },
      { find: '@devine-mon-mot/dict', replacement: p('./src/core/dict/index.ts') },
    ],
  },
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
  worker: { format: 'es' },
  server: { port: 5173, strictPort: true, host: '127.0.0.1' },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 20000 },
}));
