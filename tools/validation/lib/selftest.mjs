// Self-test and worked example for the browser test harness (edge.mjs, host.mjs, bot.mjs).
// Usage: node tools/validation/lib/selftest.mjs <basePort> [outDir]     basePort from your assigned range; uses basePort and basePort+1.
// 1. play.mjs --temporary --build host (the real launcher), join, bot-fly 2 s, screenshot.
// 2. In-process staging host (selftest-host.mjs), client built into outDir, a staged move checked in the page.
// Writes <outDir>/results.json with invites redacted; leaves no host, browser or profile behind.
import {existsSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {createChecks, launchEdge, sleep} from './edge.mjs';
import {BOT_HOOK, botInput, botOn, gameState} from './bot.mjs';
import {startFilmstrip} from './filmstrip.mjs';
import {buildClient, joinAsPilot, startPlayHost, startStagingHost} from './host.mjs';
const base = Number(process.argv[2]);
if (!base) throw new Error('Pass a base port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/harness-selftest');
const secrets = [], checks = createChecks(secrets); let page, host, staging, film;
try {
  page = await launchEdge({name: 'selftest', outDir, hooks: [BOT_HOOK]});
  host = await startPlayHost({port: base});
  secrets.push(...host.secrets);
  checks.check('joined via play.mjs host', await joinAsPilot(page, host.url, 'Selftest'));
  const before = (await gameState(page))?.pilots.find((p) => p.account);
  await botOn(page, true); for (let i = 0; i < 20; i++) { await botInput(page, {thrust: 1}); await sleep(100); }
  const after = (await gameState(page))?.pilots.find((p) => p.account);
  film = await startFilmstrip(page, {outDir: join(outDir, 'filmstrips'), secrets}); film.watchState();
  checks.check('bot input moved the ship', before && after && Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z) > 0.5, JSON.stringify({before: before?.speed, after: after?.speed}));
  await page.shot('01-flying');
  await film.moment('selftest: bot flew', {after: 2}); host.stop(); host = null;

  const root = await buildClient(join(outDir, 'client'));
  staging = await startStagingHost({script: 'tools/validation/lib/selftest-host.mjs', port: base + 1, staticRoot: root, controlDir: join(outDir, 'control')});
  checks.check('joined via staging host', await joinAsPilot(page, staging.url, 'Selftest 2'));
  const r = await staging.command('move');
  checks.check('staged move answered', r.outcome.ok && r.state?.z === 3000, JSON.stringify(r.state));
  const index = await film.stop();
  checks.check('filmstrip wrote a strip and index', index.length >= 1 && existsSync(join(film.dir, index[0].file)) && existsSync(join(film.dir, 'index.html')), JSON.stringify(index));
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { checks.check('script completed', false, String(error?.stack ?? error)); }
host?.stop(); staging?.stop();
await checks.finish(page, 'results.json');
