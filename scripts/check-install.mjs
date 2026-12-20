import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkInstall } from './install-state.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
try {
  checkInstall(root);
  console.log('Successful frozen-install state matches the current environment and dependency inputs.');
  console.log('Direct dependency manifests match; package contents, transitives and service readiness are not verified.');
} catch (error) {
  console.error(`Install state check failed: ${error.message}`);
  process.exitCode = 1;
}
