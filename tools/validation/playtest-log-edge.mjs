// End-to-end check of the host's playtest log: a real staging host runs the real ch1-mind-war mission, a pilot undocks and flies with the
// ward, then abandons; exactly one JSON line must appear in logs/playtest/temporary.jsonl with sane values and no secrets.
// Usage: node tools/validation/playtest-log-edge.mjs <port> [outDir]   (port from your range; builds the client into outDir/client)
import {join, resolve} from 'node:path';
import {existsSync, readFileSync, rmSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';
const port = Number(process.argv[2]);
if (!port) throw new Error('Pass a port from your assigned range.');
const outDir = resolve(process.argv[3] ?? '.tmp/playtest-log'), secrets = [], checks = createChecks(secrets), c = checks.check;
const logFile = resolve('logs/playtest/temporary.jsonl');
rmSync(logFile, {force: true});
const root = await buildClient(join(outDir, 'client'));
const page = await launchEdge({name: 'log', outDir, width: 1280, height: 720});
const staging = await startStagingHost({script: 'tools/validation/playtest-log-host.mjs', port, staticRoot: root, controlDir: join(outDir, 'control')});
secrets.push(...staging.secrets);
try {
  c('joined', await joinAsPilot(page, staging.url, 'Log check', {focus: false}));
  const staged = await staging.command('stage', {});
  c('staged at depart', staged.outcome.ok && staged.outcome.result === 'depart', JSON.stringify(staged.outcome));
  await sleep(1500); await page.click('#undock'); await sleep(1500);
  await staging.command('fly'); await sleep(20000);
  c('no log line while the run is active', !existsSync(logFile));
  const ended = await staging.command('abandon', {});
  c('abandon accepted', ended.outcome.ok, JSON.stringify(ended.outcome));
  for (let t = Date.now(); Date.now() - t < 10000 && !existsSync(logFile); await sleep(500));
  await sleep(2500);
  const lines = existsSync(logFile) ? readFileSync(logFile, 'utf8').trim().split('\n') : [];
  c('exactly one log line', lines.length === 1, 'lines: ' + lines.length);
  const line = lines.length ? JSON.parse(lines[0]) : {};
  console.log(JSON.stringify(line));
  c('mission and outcome recorded', line.missionId === 'ch1-mind-war' && line.outcome === 'failure' && typeof line.version === 'number', line.outcome);
  c('total seconds is about the 20 s flown', line.totalSeconds > 10 && line.totalSeconds < 60, String(line.totalSeconds));
  const node = line.nodes?.find((entry) => entry.nodeId === 'depart');
  c('depart node has timings and an outcome', !!node && node.seconds > 10 && node.joinSeconds !== null && typeof node.outcome === 'string', JSON.stringify(node));
  c('no secrets in the line', !secrets.some((secret) => secret && lines.join('').includes(secret)) && !/invite|hostKey|owner/i.test(lines.join('')));
  c('no page errors', page.errors.length === 0, page.errors[0]);
} catch (error) { c('script', false, String(error?.stack ?? error)); }
staging.stop();
await checks.finish(page, 'results.json');
