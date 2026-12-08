import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  base: './',
  server: { port: 5180, host: true },
  preview: { port: 5180, host: true },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        rift: resolve(__dirname, 'games/rift.html'),
        gambit: resolve(__dirname, 'games/gambit.html'),
        velocity: resolve(__dirname, 'games/velocity.html'),
        starforge: resolve(__dirname, 'games/starforge.html'),
        skyfront: resolve(__dirname, 'games/skyfront.html'),
      },
    },
  },
});
