import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';
/** BONSAI_DEV=1 baut die Entwickler-Version mit Tempo-Regler nach dist-dev. */
const dev = process.env.BONSAI_DEV === '1';
export default defineConfig(({ command }) => ({
  define: { __DEV_TOOLS__: JSON.stringify(command === 'serve' || dev), __DEV_BUILD__: JSON.stringify(dev) },
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  build: { target: 'es2022', outDir: dev ? 'dist-dev' : 'dist', rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), widget: resolve(import.meta.dirname, 'widget.html') } } },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60000 },
}));
