// @ts-check
import { defineConfig } from 'astro/config';
import localCityTrace from './tools/local-city-trace.mjs';

// https://astro.build/config
// `site` gives absolute canonical and Open Graph URLs.
// In development, /api and /admin go to the back-office server (server/admin-server.mjs), as Nginx does online.
export default defineConfig({
  redirects: { '/projets/nokturne-studio': '/projets/mlj-studio/' },
  site: 'https://clementbertrandportfolio.store',
  integrations: [localCityTrace()],
  vite: { server: { proxy: { '/api': 'http://127.0.0.1:8787', '/admin': 'http://127.0.0.1:8787' } } },
});
