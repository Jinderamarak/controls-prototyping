import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// Bundles the bridge and its dependencies into one plain JavaScript file for Node 20 or newer.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  ssr: { noExternal: true, target: 'node' },
  build: {
    ssr: 'main.ts',
    target: 'node20',
    outDir: 'dist',
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      // Optional native speed-ups of ws, which it does without.
      external: ['bufferutil', 'utf-8-validate'],
      output: { entryFileNames: 'main.mjs', format: 'esm' },
    },
  },
})
