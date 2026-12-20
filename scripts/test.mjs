#!/usr/bin/env node
// Committed test runner (code review ENG-1/ENG-2).
//
//   node scripts/test.mjs <tier> [--jobs N] [--windows] [--owner-approved] [--list] [--times]
//
// Tiers
//   fast      sim, client, server and validation unit tests except SLOW_FILES (target < 10 min at 2 jobs)
//   slow      the SLOW_FILES (balance / flown / sweep), except the mission playthroughs
//   missions  mission-autoplay + mission-combat-autoplay (40+ minutes; refuses to run without
//             --owner-approved, per AGENTS.md: ask the owner first)
//   missions --missions <id,id>   plays only the named missions in both autoplay files (minutes, a focused
//             test: no --owner-approved needed). Whole-suite tallies skip. Sets B5_MISSIONS for the test files.
//   storyboard --missions <id,id>   the merge gate for new or changed missions: the mission storyboard in strict mode
//             (tools/reports/mission-storyboard.mjs --strict) into .tmp/storyboards-gate. Prints the index lines; exits
//             non-zero on any FAIL.
//
// Execution: node_modules was installed from WSL (Linux symlinks), so Windows Node cannot load
// @babylonjs/core, pg, @colyseus/core, ajv and jsonc-parser. On Windows the runner therefore re-runs
// itself under the repo's pinned Linux Node through wsl.exe. `--windows` runs with the current Node
// instead (expect the old baseline failures). On Linux the runner just runs.
//
// Each test file runs in its own `node --test` process (so a file's duration and failures are
// attributable); --jobs files run at once (default 2: the owner plays on the same PC).
// Output is quiet: one dot per passing file, failing tests listed, then one count line.
// Exit code is non-zero if any file fails.
//
// Memory cap (2026-12-19): under Linux, a test file whose processes together pass MEMORY_CAP_MB is killed and reported as
// failed. One runaway file once used 14.5 GB; the kernel's out-of-memory kill then made systemd stop every WSL session 90 s
// after each start until `wsl --shutdown`. The memory was outside the V8 heap, so --max-old-space-size does not stop it.
// A usual cause is assert.equal on a Babylon object: the failure report copies the whole scene. Compare with assert.ok(a===b).

import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, existsSync, statSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Directories scanned for *.test.mjs (non-recursive; archive/ and node_modules are never scanned).
const TEST_DIRS = ['packages/sim', 'packages/content-compiler', 'packages/test-fixtures', 'apps/client', 'apps/server', 'tools/validation', 'tools/balance', 'tools/reports', 'tools/admin'];

// Mission playthroughs: owner approval required (AGENTS.md, owner 2026-11-29).
const MISSION_FILES = ['packages/sim/mission-autoplay.test.mjs', 'packages/sim/mission-combat-autoplay.test.mjs'];

// Slow files, kept out of `fast`. Classified by measured per-file duration (see `--times`);
// anything over ~60 s at 2 jobs on the dev PC goes here. Re-measure with `--times` when in doubt.
const SLOW_FILES = [
  // measured 2026-12-02, WSL Linux Node, 2 jobs, other agents running (seconds)
  'packages/sim/mission-player-path.test.mjs', // 641 (plays missions from the port; a playthrough in all but name)
  'packages/sim/convoy-station-stop.test.mjs', // 240 (flies whole convoys, 2026-12-19)
  'packages/sim/escort-needs-pilot.test.mjs', // 150 (flies 16 story escorts with a pilot who never fires, 4 seeds each, 2026-12-19)
  'packages/sim/escort-need-sweep.test.mjs', // escort contracts with and without help: every level, distance and size (2026-12-19)
  'packages/sim/mission-engagement.test.mjs', // 150
  'packages/sim/gate-avoidance.test.mjs', // 131
  'packages/sim/gate-autopilot-loops.test.mjs', // 91
  'packages/sim/bot-line-of-fire.test.mjs', // 88
  'packages/sim/aim-assist-eval.test.mjs', // 88
  'packages/sim/gate-slot-traffic.test.mjs', // 50
  'packages/sim/gate-pilot-transit.test.mjs', // 45
  'packages/sim/gate-lane.test.mjs', // 40
  'packages/sim/mission-flown-boarding.test.mjs', // 35
  'packages/sim/mission-flown-convoy.test.mjs', // 35
  'packages/sim/chapter4-battle.test.mjs', // the real 4.3 battle flown, 4 runs (several minutes each on Windows Node)
  'packages/sim/boarding-balance.test.mjs', // balance
  'packages/sim/weapons-range-pd-balance.test.mjs', // balance
  'tools/balance/balance.test.mjs', // balance
  'tools/validation/coop-regional-performance.test.mjs', // 28, timing-sensitive: fails when the PC is loaded
  'packages/sim/pilot-skill-order.test.mjs', // player-model tier ordering in real missions (about 20 min)
  'packages/sim/pilot-human-slow.test.mjs', // player-model duels over many seeds and the human-path pin
];

function listTests(dir) {
  const abs = join(root, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).filter((f) => f.endsWith('.test.mjs') && statSync(join(abs, f)).isFile()).sort().map((f) => `${dir}/${f}`);
}

function tierFiles(tier) {
  const all = TEST_DIRS.flatMap(listTests);
  const slow = new Set(SLOW_FILES);
  const missions = new Set(MISSION_FILES);
  if (tier === 'fast') return all.filter((f) => !slow.has(f) && !missions.has(f));
  if (tier === 'slow') return all.filter((f) => slow.has(f));
  if (tier === 'missions') return all.filter((f) => missions.has(f));
  return null;
}

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const valueOf = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const optionValues = new Set([valueOf('jobs'), valueOf('missions')].filter(Boolean));
const tier = args.find((a) => !a.startsWith('--') && !optionValues.has(a));
const jobsIdx = args.indexOf('--jobs');
const jobs = Math.max(1, jobsIdx >= 0 ? Number(args[jobsIdx + 1]) || 2 : 2);
const fileArgs = args.filter((a) => a.endsWith('.mjs') && !a.startsWith('--'));
const onlyMissions = valueOf('missions');
if (flag('missions') && (!onlyMissions || onlyMissions.startsWith('--'))) { console.error('--missions needs a comma-separated list of mission ids.'); process.exit(2); }
if (tier === 'storyboard' && !onlyMissions) { console.error('The storyboard tier needs --missions <id,id> (the missions to gate).'); process.exit(2); }

if (!tier && !fileArgs.length) {
  console.error('usage: node scripts/test.mjs <fast|slow|missions|storyboard> [--missions <id,id>] [--jobs N] [--windows] [--owner-approved] [--list] [--times]');
  process.exit(2);
}
let files;
if (fileArgs.length) files = fileArgs.map((f) => f.replaceAll('\\', '/'));
else if (tier === 'storyboard') files = [];
else {
  files = tierFiles(tier);
  if (!files) { console.error(`unknown tier "${tier}" (fast, slow, missions, storyboard)`); process.exit(2); }
}
if (tier === 'missions' && !onlyMissions && !flag('owner-approved')) {
  console.error('The missions tier plays every mission (40+ minutes on the owner\'s PC). Ask the owner first, then pass --owner-approved.');
  process.exit(2);
}
if (flag('list')) { console.log(files.join('\n')); process.exit(0); }

// Re-exec under WSL Linux Node on Windows (unless --windows).
if (process.platform === 'win32' && !flag('windows')) {
  const toolchain = join(root, '.toolchain');
  const nodeDir = existsSync(toolchain) ? readdirSync(toolchain).find((d) => /^node-v24.*-linux-x64$/.test(d)) : null;
  if (!nodeDir) { console.error('No .toolchain/node-v24*-linux-x64 found; run scripts/setup or use --windows.'); process.exit(2); }
  const drive = root[0].toLowerCase();
  const wslRoot = `/mnt/${drive}${root.slice(2).replaceAll('\\', '/')}`;
  const res = spawnSync('wsl.exe', ['--cd', wslRoot, '-e', `.toolchain/${nodeDir}/bin/node`, 'scripts/test.mjs', ...args], {
    stdio: 'inherit',
    env: { ...process.env, MSYS_NO_PATHCONV: '1', MSYS2_ARG_CONV_EXCL: '*' },
  });
  process.exit(res.status ?? 1);
}

if (onlyMissions) {
  process.env.B5_MISSIONS = onlyMissions;// read by packages/sim/mission-autoplay-support.mjs in each spawned test file
  try { await import('../packages/sim/mission-autoplay-support.mjs'); } catch (error) { console.error(error.message); process.exit(2); }// names an unknown id up front
}
// The storyboard gate: one strict storyboard run over the named missions (it re-uses the --missions check above for unknown ids).
if (tier === 'storyboard') {
  const outDir = '.tmp/storyboards-gate';
  const env = { ...process.env };
  delete env.B5_MISSIONS;// the storyboard needs the whole registry (prerequisites, flags written by other missions)
  const started = Date.now();
  const res = spawnSync(process.execPath, ['tools/reports/mission-storyboard.mjs', onlyMissions, '--strict', '--out', outDir], { cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024 });
  const indexPath = join(root, outDir, 'index.md');
  const lines = res.status === 0 && existsSync(indexPath) ? readFileSync(indexPath, 'utf8').split(/\r?\n/).filter((line) => /^- \*\*(PASS|WARN|FAIL)\*\*/.test(line)) : [];
  for (const line of lines) console.log(line);
  const failed = res.status !== 0 || !lines.length || lines.some((line) => line.startsWith('- **FAIL**'));
  if (res.status !== 0) console.log((res.stdout ?? '').split(/\r?\n/).slice(-20).join('\n'));
  console.log('storyboard gate: ' + (failed ? 'FAIL' : 'PASS') + ' (' + lines.length + ' mission(s), ' + ((Date.now() - started) / 1000).toFixed(0) + ' s; storyboards in ' + outDir + ')');
  process.exit(failed ? 1 : 0);
}
const MEMORY_CAP_MB = 3072;// four jobs at the cap still fit in WSL's memory
const running = new Map();// child pid -> its run record
function watchMemory() {
  const procs = new Map(), kids = new Map();
  for (const name of readdirSync('/proc')) {
    if (!/^\d+$/.test(name)) continue;
    let stat;
    try { stat = readFileSync(`/proc/${name}/stat`, 'utf8'); } catch { continue; }// it exited meanwhile
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' '), pid = Number(name), parent = Number(fields[1]);
    procs.set(pid, Number(fields[21]) / 256);// resident 4 KB pages -> MB
    if (kids.has(parent)) kids.get(parent).push(pid); else kids.set(parent, [pid]);
  }
  for (const [root, run] of running) {
    const tree = [root];
    for (let i = 0; i < tree.length; i++) tree.push(...(kids.get(tree[i]) ?? []));
    const mb = tree.reduce((sum, pid) => sum + (procs.get(pid) ?? 0), 0);
    if (mb <= MEMORY_CAP_MB) continue;
    run.overMb = Math.round(mb);
    for (const pid of tree) try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
  }
}
if (process.platform === 'linux') setInterval(watchMemory, 250).unref();

const totals = { tests: 0, pass: 0, fail: 0, todo: 0, skipped: 0 };
const failedFiles = [];
const durations = [];
const startAll = Date.now();
let next = 0;
let dots = 0;

function runFile(file) {
  return new Promise((done) => {
    const t0 = Date.now();
    const child = spawn(process.execPath, ['--test', '--test-reporter=tap', '--test-concurrency=1', file], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    const run = {};
    running.set(child.pid, run);
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('close', (code) => {
      running.delete(child.pid);
      const ms = Date.now() - t0;
      const num = (k) => { const m = out.match(new RegExp(`^# ${k} (\\d+)`, 'm')); return m ? Number(m[1]) : 0; };
      const r = { tests: num('tests'), pass: num('pass'), fail: num('fail'), todo: num('todo'), skipped: num('skipped') };
      for (const k of Object.keys(totals)) totals[k] += r[k];
      durations.push([file, ms]);
      if (code !== 0 || r.fail > 0) {
        const names = [...out.matchAll(/^\s*not ok \d+ - (.*?)(?: # .*)?$/gm)].map((m) => m[1]);
        const lines = out.split(/\r?\n/);
        const errs = [];
        lines.forEach((l, i) => {
          const m = l.match(/^\s*error: (.*)$/);
          if (!m) return;
          let msg = m[1].replace(/^'|'$/g, '');
          if (/^\|-?$/.test(msg)) msg = (lines[i + 1] || '').trim();
          errs.push(msg.slice(0, 200));
        });
        if (run.overMb) errs.unshift(`stopped at ${run.overMb} MB: over the ${MEMORY_CAP_MB} MB memory cap for one test file`);
        const loadError = r.tests === 0 && !run.overMb ? (out.match(/(Error[^\n]{0,200}|Cannot find[^\n]{0,200})/) || [''])[0] : '';
        failedFiles.push({ file, code, names, errs, loadError });
        process.stdout.write('F');
      } else process.stdout.write('.');
      if (++dots % 80 === 0) process.stdout.write('\n');
      done();
    });
  });
}

async function worker() {
  while (next < files.length) await runFile(files[next++]);
}

await Promise.all(Array.from({ length: Math.min(jobs, files.length) }, worker));
const secs = ((Date.now() - startAll) / 1000).toFixed(0);
console.log('');
for (const f of failedFiles) {
  console.log(`FAIL ${f.file}${f.loadError ? ` (did not load: ${f.loadError})` : ''}`);
  for (const n of f.names.slice(0, 8)) console.log(`   not ok ${n}`);
  for (const e of f.errs.slice(0, 3)) console.log(`   ${e}`);
}
if (flag('times')) {
  console.log('--- file durations (s), slowest first');
  for (const [f, ms] of durations.sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(`${(ms / 1000).toFixed(1).padStart(7)}  ${f}`);
}
console.log(`files ${files.length}  tests ${totals.tests}  pass ${totals.pass}  fail ${totals.fail}  todo ${totals.todo}  skipped ${totals.skipped}  failed-files ${failedFiles.length}  ${secs}s  (jobs ${jobs}, ${process.platform})`);
process.exit(failedFiles.length ? 1 : 0);
