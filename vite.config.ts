import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target: `http://localhost:${process.env.API_PORT ?? 8787}`, configure: (proxy) => { proxy.on('proxyReq', (pr, req) => { if (req.headers.host) pr.setHeader('x-forwarded-host', req.headers.host); }); } },
    },
  },
  build: { chunkSizeWarningLimit: 900 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], testTimeout: 15000 },
});
