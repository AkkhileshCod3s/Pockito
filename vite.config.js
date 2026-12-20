import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  build: {
    target: 'chrome130',
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        notch: resolve(root, 'notch.html'),
        notchChat: resolve(root, 'notch-chat.html'),
        dock: resolve(root, 'src/dock/dock.html'),
      },
    },
  },
  server: {
    host: 'localhost',
    port: 5173,
  },
});