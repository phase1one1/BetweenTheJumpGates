import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
export default defineConfig({
  testDir: fileURLToPath(new URL('./tests', import.meta.url)),
  timeout: 30000,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5173', headless: true },
  webServer: { command: 'node scripts/spike-dev.mjs', cwd: root, url: 'http://127.0.0.1:5173/game/health', timeout: 30000, reuseExistingServer: false },
});
