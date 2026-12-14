import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative asset URLs: one build works at the root and under a subpath. The API
  // injects <base href> at runtime (from DOMAIN_PATH), and the assets resolve against it.
  base: './',
  plugins: [react()],
  server: {
    port: 4173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
});
