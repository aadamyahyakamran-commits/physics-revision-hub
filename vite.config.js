import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  base: './',
  server: { port: 5180, host: true },
  preview: { port: 5180, host: true },
  worker: { format: 'es', rollupOptions: { output: { entryFileNames: 'assets/[hash].js', chunkFileNames: 'assets/[hash].js' } } },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        fields: resolve(__dirname, 'topics/fields.html'),
        logic: resolve(__dirname, 'topics/logic.html'),
        motion: resolve(__dirname, 'topics/motion.html'),
        stellar: resolve(__dirname, 'topics/stellar.html'),
        aero: resolve(__dirname, 'topics/aero.html'),
        forces: resolve(__dirname, 'topics/forces.html'),
      },
      // hash-only bundle names so no module name (shooter code, bloom passes etc.) shows up in a URL
      output: { entryFileNames: 'assets/[hash].js', chunkFileNames: 'assets/[hash].js', assetFileNames: 'assets/[hash][extname]' },
    },
  },
});
