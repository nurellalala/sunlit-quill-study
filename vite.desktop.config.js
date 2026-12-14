// Builds the whole app into ONE html file (dist-desktop/nurels-nook.html) with the scripts,
// styles and pictures inside it, so it can be saved anywhere (e.g. your Desktop) and opened
// with a double-click: npm run build:desktop
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [viteSingleFile()],
  build: {
    outDir: 'dist-desktop',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000, // put every picture inside the file
  },
});
