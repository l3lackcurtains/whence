import { defineConfig } from 'wxt';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

// wasm-bindgen emits its output into apps/web/src/pkg/ (see packages/wasm/moon.yml).
const WASM_PKG = join(fileURLToPath(new URL('..', import.meta.url)), 'web/src/pkg');

export default defineConfig({
  manifest: {
    name: 'whence',
    description: 'Check where content came from before you trust it.',
    permissions: ['activeTab', 'storage'],
    host_permissions: ['<all_urls>'],
  },
  srcDir: 'src',
  outDir: '.output',
  vite: () => ({
    plugins: [
      {
        name: 'whence-wasm-asset',
        // Emit the .wasm binary as a named asset so it lands at the extension root
        // alongside background.js.  background.ts calls init() with the explicit
        // chrome.runtime.getURL('whence_wasm_bg.wasm') URL.
        async buildStart() {
          const source = await readFile(join(WASM_PKG, 'whence_wasm_bg.wasm'));
          this.emitFile({
            type: 'asset',
            fileName: 'whence_wasm_bg.wasm',
            source,
          });
        },
      },
    ],
    resolve: {
      // Bundle the wasm-bindgen JS glue from the pkg directory.
      alias: { '/wasm': WASM_PKG },
    },
    build: {
      assetsInlineLimit: 0,
    },
  }),
});
