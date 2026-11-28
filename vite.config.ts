import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createTreeMiddleware } from './src/server/treeApi.ts';

export default defineConfig({
  base: process.env.VITE_STATIC_EXPORT === '1' ? './' : '/',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'family-tree-api',
      configureServer(server) {
        server.middlewares.use(createTreeMiddleware(process.cwd()));
      },
      configurePreviewServer(server) {
        server.middlewares.use(createTreeMiddleware(process.cwd()));
      },
    },
  ],
  server: {
    host: true,
    port: 5173,
    allowedHosts: ['omax.tail54747.ts.net', '.ts.net'],
    watch: {
      ignored: ['**/data/**', '**/media/**'],
    },
  },
  preview: {
    host: true,
    port: 4173,
    allowedHosts: ['omax.tail54747.ts.net', '.ts.net'],
  },
});
