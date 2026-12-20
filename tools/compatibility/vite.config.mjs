import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// Opt in explicitly. The named LAN host must be the hostname/IP used by browsers.
const lanHost = process.env.B5_LAN_HOST;
if (lanHost && !/^(?:[a-zA-Z0-9.-]+)$/.test(lanHost)) throw new Error('Invalid B5_LAN_HOST');
export default defineConfig({
  root: fileURLToPath(new URL('./web', import.meta.url)),
  publicDir: fileURLToPath(new URL('../../assets/fixtures', import.meta.url)),
  server: {
    host: lanHost ? '0.0.0.0' : '127.0.0.1',
    port: 5173,
    strictPort: true,
    allowedHosts: lanHost ? [lanHost] : [],
    proxy: { '/game': { target: 'http://127.0.0.1:2567', ws: true, rewrite: path => path.replace(/^\/game/, '') } },
  },
});
