import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolveBuildPackages } from './scripts/release-downloads.mjs';

const packages = resolveBuildPackages({
  downloadsDir: 'public/downloads',
  isVercel: Boolean(process.env.VERCEL),
  publishDownloads: process.env.PUBLISH_DOWNLOADS === '1',
  releaseSourceDir: process.env.RELEASE_SOURCE_DIR || '',
  manifestPath: '.release-manifest.json'
});

export default defineConfig({
  plugins: [svelte()],
  define: { __PACKAGES__: JSON.stringify(packages) },
  build: { target: 'es2022', sourcemap: false }
});
