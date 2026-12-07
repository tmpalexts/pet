import { existsSync, readFileSync, createReadStream } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const glbPath = resolve(repoRoot, 'assets/base_pet.glb');
const speciesModelPaths = Object.fromEntries(['dog', 'cat', 'rabbit', 'corgi'].map((model) => [
  `/models/${model}.glb`, resolve(repoRoot, `assets/external/${model}.glb`),
]));
const petModelPlugin: Plugin = {
  name: 'pet-model-asset',
  configureServer(server) {
    server.middlewares.use('/base_pet.glb', (_req, res) => {
      if (!existsSync(glbPath)) { res.statusCode = 404; res.end('base pet GLB has not been supplied'); return; }
      res.setHeader('content-type', 'model/gltf-binary');
      createReadStream(glbPath).pipe(res as never);
    });
    for (const [url, path] of Object.entries(speciesModelPaths)) server.middlewares.use(url, (_req, res) => {
      if (!existsSync(path)) { res.statusCode = 404; res.end('species prototype GLB has not been supplied'); return; }
      res.setHeader('content-type', 'model/gltf-binary');
      createReadStream(path).pipe(res as never);
    });
  },
  generateBundle() {
    if (existsSync(glbPath)) this.emitFile({ type: 'asset', fileName: 'base_pet.glb', source: readFileSync(glbPath) });
    for (const [url, path] of Object.entries(speciesModelPaths)) {
      if (existsSync(path)) this.emitFile({ type: 'asset', fileName: url.slice(1), source: readFileSync(path) });
    }
  },
};

export default defineConfig({
  root: 'web3d',
  publicDir: '../assets/skins',
  plugins: [petModelPlugin],
  base: process.env.GITHUB_ACTIONS ? '/pet/' : '/',
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8787', changeOrigin: true },
    },
  },
  build: { outDir: '../dist', emptyOutDir: true },
  test: {
    environment: 'node',
    include: ['../tests/**/*.test.ts'],
  },
});
