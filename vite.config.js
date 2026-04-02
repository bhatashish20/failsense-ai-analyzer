import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rbacSource = path.resolve(__dirname, 'src/shared/rbac.ts');
const rbacStubPath = path.resolve(__dirname, 'src/shared/rbac.js');

export default defineConfig({
  plugins: [react()],
  root: 'src/testify-frontend',
  resolve: {
    alias: {
      [rbacStubPath]: rbacSource,
    },
  },
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
  },
  server: {
    // Avoid CORS mismatch when 3000/3001 are taken: set VITE_DEV_PORT + FRONTEND_HOST to the same origin.
    port: Number(process.env.VITE_DEV_PORT) || 3000,
    strictPort: process.env.VITE_STRICT_PORT === '1',
    proxy: {
      '/api-test-results': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/ui-test-results': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/auth': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/me': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/admin': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/ui-tests': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/failsense': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/scheduled-runs-temp': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version),
  },
});
