import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'exclude-local-ora-assets',
      apply: 'build',
      async closeBundle() {
        await rm(resolve('dist/local-ora-assets'), {
          recursive: true,
          force: true,
        });
      },
    },
  ],
  server: {
    host: '127.0.0.1',
    port: Number(process.env.ORA_FRONTEND_TEST_PORT || 5173),
    strictPort: true,
    proxy: {
      '/api': `http://127.0.0.1:${process.env.ORA_BACKEND_TEST_PORT || 8000}`,
    },
  },
  preview: {
    host: '127.0.0.1',
    port: Number(process.env.ORA_FRONTEND_TEST_PORT || 5173),
    strictPort: true,
  },
});
