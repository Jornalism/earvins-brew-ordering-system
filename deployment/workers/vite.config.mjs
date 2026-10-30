import {defineConfig} from 'vite';
import vinext from 'vinext';
import {cloudflare} from '@cloudflare/vite-plugin';
import {resolve} from 'node:path';
export default defineConfig({
  define: {'process.env.EARVINS_RELEASE_ARTIFACT': JSON.stringify('1')},
  resolve: {alias: [
    {find: /^\.\/image-runtime$/, replacement: resolve('src/lib/admin/workers-image-runtime.ts').replaceAll('\\', '/')},
    {find: resolve('src/lib/admin/image-runtime.ts').replaceAll('\\', '/'), replacement: resolve('src/lib/admin/workers-image-runtime.ts').replaceAll('\\', '/')},
  ]},
  plugins: [vinext(), cloudflare({viteEnvironment: {name: 'rsc', childEnvironments: ['ssr']}})],
});
