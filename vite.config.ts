import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'portable' ? [viteSingleFile()] : [])],
  build: {
    outDir: mode === 'portable' ? 'portable' : 'dist',
    // Let the browser cache the 3D runtime independently of edits to the survey UI.
    rolldownOptions:
      mode === 'portable'
        ? {}
        : {
            output: {
              codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] },
            },
          },
    chunkSizeWarningLimit: 1200,
  },
}));
