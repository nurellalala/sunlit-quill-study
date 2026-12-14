// Web build (npm run build → dist/): works from any folder or web address (relative paths),
// and includes the offline service worker and install manifest for phones (see pwa/sw.js).
import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

function serviceWorker() {
  return {
    name: 'nook-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).concat(['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png']);
      const src = readFileSync('pwa/sw.js', 'utf8')
        .replace('__VERSION__', Date.now().toString(36))
        .replace('__PRECACHE__', JSON.stringify(files.map((f) => `./${f}`)));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [serviceWorker()],
});
