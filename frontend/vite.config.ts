import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { rm, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'ora-service-worker',
      apply: 'build',
      async generateBundle(_options, bundle) {
        const shell = [
          '/index.html',
          '/manifest.webmanifest',
          '/icons/ora-placeholder-192.png',
          '/icons/ora-placeholder-512.png',
          ...Object.keys(bundle)
            .filter((name) => /\.(js|css)$/.test(name))
            .map((name) => `/${name}`),
        ];
        const version = createHash('sha256')
          .update(JSON.stringify(shell))
          .update(await readFile(resolve('index.html')))
          .update(await readFile(resolve('public/manifest.webmanifest')))
          .update(await readFile(resolve('src/sw-template.js')))
          .digest('hex')
          .slice(0, 12);
        const template = await readFile(resolve('src/sw-template.js'), 'utf8');
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: template
            .replace('__VERSION__', version)
            .replace('__ASSETS__', JSON.stringify(shell)),
        });
      },
    },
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
