#!/usr/bin/env node
// Committed test runner (code review ENG-1/ENG-2).
//
//   node scripts/test.mjs <tier> [--jobs N] [--timeout S] [--windows] [--owner-approved] [--list] [--times] [--no-snapshot] [--fresh] [--resume]
//
// Tiers
//   fast      sim, client, server and validation unit tests except SLOW_FILES (target < 10 min at 2 jobs)
//   slow      the SLOW_FILES (balance / flown / sweep), except the mission playthroughs
//   missions  mission-autoplay + mission-combat-autoplay: can every mission be played to its end, are wards whole when the
//             escort reaches them (no win rates). Long, so it refuses to run without
//             --owner-approved, per AGENTS.md: ask the owner first
//   missions --missions <id,id>   plays only the named missions in both autoplay files (minutes, a focused
//             test: no --owner-approved needed). Whole-suite tallies skip. Sets B5_MISSIONS for the test files.
//   storyboard --missions <id,id>   can each path be finished, and which lines are never heard: the mission storyboard
//             (tools/reports/mission-storyboard.mjs), --jobs at once, into .tmp/storyboards-gate/<mission>. Prints the index lines; exits
//             non-zero on any FAIL. The merge gate for a mission is scripts/mission-review.mjs.
//   x <files...>   the named test files. A name that does not exist stops the run before it starts.
//
// Execution: node_modules was installed from WSL (Linux symlinks), so Windows Node cannot load
// @babylonjs/core, pg, @colyseus/core, ajv and jsonc-parser. On Windows the runner therefore re-runs
// itself under the repo's pinned Linux Node through wsl.exe. `--windows` runs with the current Node
// instead (expect the old baseline failures). On Linux the runner just runs.
//
// Each test file runs in its own `node --test` process (so a file's duration and failures are
// attributable); --jobs files run at once (default 2: the owner plays on the same PC).
// Output: one line per file as it finishes (how many are done, the time so far, about how long is left), a line every 30 s while nothing
// finishes, a failure at once with its reason, then the failures again and one count line. Pipe it through `tail` to see only the end.
// Resume: a file that passed is not run again while everything it used is unchanged (scripts/test-deps.mjs notes what that was; the notes are
// in .tmp/test-run/passed/). So a stopped run goes on where it was, and after a fix only the files that use the changed code run again.
// The tiers do this by themselves; --fresh runs every file. `x` runs every file it is given unless --resume is there.
// Failures always run again, and so does anything older than RESULT_DAYS.
// Exit code is non-zero if any file fails. A failed file's whole output is kept in .tmp/test-run/logs/ and the last line reruns only those.
// The slowest files start first (.tmp/test-run/times.json remembers them), so a run does not end waiting for one long file.
// A file that runs longer than --timeout seconds (default 1200; 7200 for slow and missions) is stopped and reported.
// A file that declares no test fails: it would otherwise look like a pass.
//
// Source snapshot (scripts/test-snapshot.mjs): the modules are read once per run and each test process loads them from that one file.
// Loading the sim takes under 2 s that way, against 8 to 9 s from the Windows drive. --no-snapshot loads every file as usual.
//
// Memory cap (2026-12-19): under Linux, a test file whose processes together pass MEMORY_CAP_MB is killed and reported as
// failed. While the PC's Linux memory is short (other agents test and fly at the same time), no further file is started, however many --jobs there
// are, and when it runs out all the same, the largest file is stopped and runs once more at the end. One runaway file once used 14.5 GB; the kernel's out-of-memory kill then made systemd stop every WSL session 90 s
// after each start until `wsl --shutdown`. The memory was outside the V8 heap, so --max-old-space-size does not stop it.
// A usual cause is assert.equal on a Babylon object: the failure report copies the whole scene. Compare with assert.ok(a===b).

import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, existsSync, statSync, readFileSync, writeFileSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashOf, stateOf } from './test-deps.mjs';
import { removeSnapshot, writeSnapshot } from './test-snapshot.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Directories scanned for *.test.mjs (non-recursive; archive/ and node_modules are never scanned).
const TEST_DIRS = ['packages/sim', 'packages/content-compiler', 'packages/test-fixtures', 'apps/client', 'apps/server', 'tools/validation', 'tools/balance', 'tools/reports', 'tools/admin', 'tools/playtest', 'tools/review', 'tools/tune', 'tools/calibrate'];

// Mission playthroughs: owner approval required (AGENTS.md, owner 2026-11-29).
const MISSION_FILES = ['packages/sim/mission-autoplay.test.mjs', 'packages/sim/mission-combat-autoplay.test.mjs'];

// Slow files, kept out of `fast`. Classified by measured per-file duration (see `--times`);
// anything over ~60 s at 2 jobs on the dev PC goes here. Re-measure with `--times` when in doubt.
const SLOW_FILES = [
  // measured 2026-12-02, WSL Linux Node, 2 jobs, other agents running (seconds)
  'packages/sim/mission-player-path.test.mjs', // 641 (plays missions from the port; a playthrough in all but name)
  'packages/sim/contract-twists-flown.test.mjs', // flies every twist and two operations (2026-12-22)
  'packages/sim/chapter4-apotheosis-flown.test.mjs', // flies 4.1's lane once for each answer at the dock (2026-12-30)
  'packages/sim/sanctuary-battle-flown.test.mjs', // six whole battles, a minute each (2026-12-22)
  'packages/sim/convoy-station-stop.test.mjs', // 240 (flies whole convoys, 2026-12-19)
  'packages/sim/escort-needs-pilot.test.mjs', // 150 (flies 16 story escorts with a pilot who never fires, 4 seeds each, 2026-12-19)
  'packages/sim/escort-need-sweep.test.mjs', // escort contracts with and without help: every level, distance and size (2026-12-19)
  'packages/sim/mission-engagement.test.mjs', // 150
  'packages/sim/mission-veil.test.mjs', // 160 (flies the stealth mission four times, 2026-12-24)
  'packages/sim/mission-mars-air.test.mjs', // flies the crossing three times and 4.5's escort four times (2026-12-25)
  'packages/sim/mission-movements.test.mjs', // flies 5.5's yard, chase and gate run (2026-12-24)
  'packages/sim/mission-burning-sky.test.mjs', // flies 5.5's bombardment, family ships and landing (2026-12-25)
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
const optionValues = new Set([valueOf('jobs'), valueOf('missions'), valueOf('timeout')].filter(Boolean));
const tier = args.find((a) => !a.startsWith('--') && !optionValues.has(a));
const jobsIdx = args.indexOf('--jobs');
const jobs = Math.max(1, jobsIdx >= 0 ? Number(args[jobsIdx + 1]) || 2 : 2);
const fileArgs = args.filter((a) => a.endsWith('.mjs') && !a.startsWith('--'));
const onlyMissions = valueOf('missions');
if (flag('missions') && (!onlyMissions || onlyMissions.startsWith('--'))) { console.error('--missions needs a comma-separated list of mission ids.'); process.exit(2); }
if (tier === 'storyboard' && !onlyMissions) { console.error('The storyboard tier needs --missions <id,id> (the missions to play).'); process.exit(2); }

if (!tier && !fileArgs.length) {
  console.error('usage: node scripts/test.mjs <fast|slow|missions|storyboard> [--missions <id,id>] [--jobs N] [--windows] [--owner-approved] [--list] [--times] [--fresh]');
  process.exit(2);
}
let files;
if (fileArgs.length) {
  files = [...new Set(fileArgs.map((f) => f.replaceAll('\\', '/')))];
  const missing = files.filter((f) => !existsSync(resolve(root, f)));
  if (missing.length) {
    const known = TEST_DIRS.flatMap(listTests), base = (f) => f.split('/').at(-1);
    console.error('No such test file (nothing was run):\n' + missing.map((f) => { const same = known.find((k) => base(k) === base(f)); return '  ' + f + (same ? '   did you mean ' + same + '?' : ''); }).join('\n'));
    process.exit(2);
  }
}
else if (tier === 'storyboard') files = [];
else {
  files = tierFiles(tier);
  if (!files) { console.error(`unknown tier "${tier}" (fast, slow, missions, storyboard)`); process.exit(2); }
}
if (tier === 'missions' && !onlyMissions && !flag('owner-approved')) {
  console.error('The missions tier plays every mission (a long run on the owner\'s PC). Ask the owner first, then pass --owner-approved.');
  process.exit(2);
}
if (flag('list')) { console.log(files.join('\n')); process.exit(0); }

/** The exact checkout: the committed tree and the content of every changed file. Empty when git cannot say; then nothing that needs it is reused. */
function checkoutId() {
  if (process.env.B5_CHECKOUT) return process.env.B5_CHECKOUT;
  const git = (...words) => { const r = spawnSync('git', words, { cwd: root, encoding: 'utf8', maxBuffer: 1e8 }); return r.status === 0 ? r.stdout : null; };
  const tree = git('rev-parse', 'HEAD^{tree}'), changed = git('status', '--porcelain=v1', '-z', '-uall', '--no-renames', '--', '.', ':!.tmp', ':!samples');
  if (!tree || changed === null) return '';
  return hashOf(tree + changed.split('\0').filter(Boolean).map((row) => row + ' ' + stateOf('r', row.slice(3))).join('\n'));
}

// Re-exec under WSL Linux Node on Windows (unless --windows).
if (process.platform === 'win32' && !flag('windows')) {
  const toolchain = join(root, '.toolchain');
  const nodeDir = existsSync(toolchain) ? readdirSync(toolchain).find((d) => /^node-v24.*-linux-x64$/.test(d)) : null;
  if (!nodeDir) { console.error('No .toolchain/node-v24*-linux-x64 found; run scripts/setup or use --windows.'); process.exit(2); }
  const drive = root[0].toLowerCase();
  const wslRoot = `/mnt/${drive}${root.slice(2).replaceAll('\\', '/')}`;
  const res = spawnSync('wsl.exe', ['--cd', wslRoot, '-e', `.toolchain/${nodeDir}/bin/node`, 'scripts/test.mjs', ...args], {
    stdio: 'inherit',
    env: { ...process.env, B5_CHECKOUT: checkoutId(), WSLENV: [process.env.WSLENV, 'B5_CHECKOUT'].filter(Boolean).join(':'), MSYS_NO_PATHCONV: '1', MSYS2_ARG_CONV_EXCL: '*' },// WSL's git cannot read a worktree made by Windows
  });
  process.exit(res.status ?? 1);
}

if (onlyMissions) {
  process.env.B5_MISSIONS = onlyMissions;// read by packages/sim/mission-autoplay-support.mjs in each spawned test file
  try { await import('../packages/sim/mission-autoplay-support.mjs'); } catch (error) { console.error(error.message); process.exit(2); }// names an unknown id up front
}
// The storyboard tier: one storyboard run for each named mission (it re-uses the --missions check above for unknown ids), --jobs at once,
// each in its own folder. Node itself has crashed in these long runs (signal 11, twice on 2026-12-22, at different addresses). That says nothing
// about the mission, so a crashed run is repeated once, and the output says so. A second crash fails the run.
if (tier === 'storyboard') {
  const env = { ...process.env };
  delete env.B5_MISSIONS;// the storyboard needs the whole registry (prerequisites, flags written by other missions)
  const started = Date.now(), queue = [...new Set(onlyMissions.split(',').map((id) => id.trim()).filter(Boolean))], count = queue.length;
  const play = (id, outDir) => new Promise((done) => {
    const child = spawn(process.execPath, ['tools/reports/mission-storyboard.mjs', id, '--out', outDir], { cwd: root, env, stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.on('data', (chunk) => { text = (text + chunk).slice(-20000); });
    child.on('close', (code, signal) => done({ code, signal, text }));
  });
  let failures = 0;
  const work = async () => {
    for (let id; (id = queue.shift());) {
      const outDir = '.tmp/storyboards-gate/' + id, indexPath = join(root, outDir, 'index.md');
      rmSync(indexPath, { force: true });// never read the result of an earlier run
      let res = await play(id, outDir);
      if (res.signal) { console.log(id + ': Node crashed (' + res.signal + '). Playing it again.'); res = await play(id, outDir); }
      const lines = res.code === 0 && existsSync(indexPath) ? readFileSync(indexPath, 'utf8').split(/\r?\n/).filter((line) => /^- \*\*(PASS|WARN|FAIL)\*\*/.test(line)) : [];
      const failed = !lines.length || lines.some((line) => line.startsWith('- **FAIL**'));
      if (failed) failures++;
      for (const line of lines) console.log(line);
      if (!lines.length) console.log(id + ': no storyboard (' + (res.signal ?? 'exit ' + res.code) + ')\n' + res.text.split(/\r?\n/).slice(-20).join('\n'));
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs, count) }, work));
  console.log('storyboard: ' + (failures ? 'FAIL' : 'PASS') + ' (' + count + ' mission(s), ' + failures + ' failed, ' + ((Date.now() - started) / 1000).toFixed(0) + ' s; storyboards in .tmp/storyboards-gate/<mission>)');
  process.exit(failures ? 1 : 0);
}
const MEMORY_CAP_MB = 3072;// four jobs at the cap still fit in WSL's memory
const MEMORY_START_MB = 2560;// a further file starts only while this much is free: a usual one takes 400 to 900 MB
const MEMORY_FLOOR_MB = 1024;// below this much free memory the largest running file is stopped, before the kernel picks a victim
const availableMb = () => { try { return Number(readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s+(\d+)/m)?.[1]) / 1024; } catch { return Infinity; } };
const stopTree = (tree) => { for (const pid of tree) try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ } };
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
  const measured = [];
  for (const [root, run] of running) {
    const tree = [root];
    for (let i = 0; i < tree.length; i++) tree.push(...(kids.get(tree[i]) ?? []));
    const mb = tree.reduce((sum, pid) => sum + (procs.get(pid) ?? 0), 0);
    const late = Date.now() - run.startedAt > timeoutMs;
    if (late) run.late = true;
    else if (mb > MEMORY_CAP_MB) run.stopped = `stopped at ${Math.round(mb)} MB: over the ${MEMORY_CAP_MB} MB memory cap for one test file`;
    else { if (!run.stopped) measured.push({ run, tree, mb }); continue; }
    if (late) run.stopped = `stopped after ${timeoutMs / 1000} s: it hangs, or it needs a longer --timeout`;
    stopTree(tree);
  }
  if (measured.length > 1 && availableMb() < MEMORY_FLOOR_MB) {
    const largest = measured.reduce((a, b) => (b.mb > a.mb ? b : a));
    largest.run.short = true;
    largest.run.stopped = `stopped at ${Math.round(largest.mb)} MB: Linux was nearly out of memory. Run it again with fewer --jobs`;
    stopTree(largest.tree);
  }
}
if (process.platform === 'linux') setInterval(watchMemory, 250).unref();

// Windows has no /proc: there the runner only enforces the time limit.
const timeoutMs = 1000 * (Number(valueOf('timeout')) || (tier === 'slow' || tier === 'missions' ? 7200 : 1200));
if (process.platform !== 'linux') setInterval(() => {
  for (const run of running.values()) if (!run.stopped && Date.now() - run.startedAt > timeoutMs) { run.stopped = `stopped after ${timeoutMs / 1000} s`; run.child.kill('SIGKILL'); }
}, 1000).unref();

const runDir = join(root, '.tmp/test-run'), logDir = join(runDir, 'logs'), timesPath = join(runDir, 'times.json');
mkdirSync(logDir, { recursive: true });
let times = {};
try { times = JSON.parse(readFileSync(timesPath, 'utf8')); } catch { /* the first run here */ }
// Slowest first; a file nobody has timed yet goes with the slow ones.
files = files.map((file, i) => ({ file, i, ms: times[file] ?? (SLOW_FILES.includes(file) ? 1e9 : 6e4) })).sort((a, b) => b.ms - a.ms || a.i - b.i).map((row) => row.file);
let snapshot = null, sources = null;
if (process.platform === 'linux' && !flag('no-snapshot')) {
  for (const name of readdirSync(runDir)) if (/^(snapshot|uses)-\d+/.test(name) && !existsSync('/proc/' + name.match(/\d+/)[0])) rmSync(join(runDir, name), { force: true });// left by a run that was killed
  snapshot = join(runDir, `snapshot-${process.pid}.json`);
  sources = await writeSnapshot(snapshot);
  process.on('exit', () => removeSnapshot(snapshot));
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(130));
}

// Results that still stand (see "Resume" at the top).
const RESULT_DAYS = 7;
const passedDir = join(runDir, 'passed');
mkdirSync(passedDir, { recursive: true });
const noteName = (file) => file.replaceAll('/', '__').replace(/[^\w.-]/g, '_') + '.json';
const setting = hashOf([process.version, process.platform, onlyMissions ?? '', stateOf('r', 'pnpm-lock.yaml')].join('|')), checkout = checkoutId();
const states = new Map();
const fingerprint = (uses, whole) => hashOf(uses.map((use) => { if (!states.has(use)) states.set(use, stateOf(use[0], use.slice(1), sources)); return use + ' ' + states.get(use); }).join('\n') + (whole ? '\n' + checkout : ''));
/** The kept result of a file, or null when it has to run. */
function standing(file) {
  try {
    const note = JSON.parse(readFileSync(join(passedDir, noteName(file)), 'utf8'));
    return note.file === file && note.setting === setting && Date.now() - note.at < RESULT_DAYS * 864e5 && (!note.whole || checkout) && fingerprint(note.uses, note.whole) === note.print ? note : null;
  } catch { return null; }
}
/** Keeps a pass with what it used. A file that somebody changed while the test ran is no evidence: then nothing is kept. */
function keep(file, notesPath, startedAt, counts, ms) {
  const path = join(passedDir, noteName(file));
  rmSync(path, { force: true });
  let notes;
  try { notes = JSON.parse(readFileSync(notesPath, 'utf8')); } catch { return; }
  finally { rmSync(notesPath, { force: true }); }
  const now = new Map();
  for (const use of notes.uses) {
    const kind = use[0], used = use.slice(1), loaded = kind === 'i' && sources && used in sources;
    if (!loaded && kind !== 'e') try { if (statSync(resolve(root, used)).mtimeMs > startedAt - 2000) return; } catch { /* it was not there for the test either */ }
    now.set(use, loaded ? hashOf(sources[used]) : stateOf(kind, used));
  }
  const print = hashOf(notes.uses.map((use) => use + ' ' + now.get(use)).join('\n') + (notes.whole ? '\n' + checkout : ''));
  const draft = path + '.' + process.pid;
  writeFileSync(draft, JSON.stringify({ file, at: Date.now(), setting, whole: notes.whole, counts, ms, print, uses: notes.uses }));
  renameSync(draft, path);
}
const totals = { tests: 0, pass: 0, fail: 0, todo: 0, skipped: 0 };
const failedFiles = [];
const durations = [];
const startAll = Date.now();
const again = new Set();// stopped for want of memory, not by a fault of their own
let next = 0, done = 0, reused = 0, spoke = Date.now();
if (fileArgs.length ? flag('resume') : !flag('fresh')) {
  files = files.filter((file) => {
    const note = standing(file);
    if (!note) return true;
    for (const k of Object.keys(totals)) totals[k] += note.counts[k] ?? 0;
    reused++;
    return false;
  });
  if (reused) console.log(`${reused} files passed before and nothing they use has changed; ${files.length} to run (--fresh runs all)`);
}
const clock = (ms) => { const s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const say = (line) => { spoke = Date.now(); console.log(line); };
/** About how long is left: the usual time of what waits and what runs, shared by the jobs, and never less than the longest of them. */
function left() {
  const usual = (file) => times[file] ?? 6e4, rest = [...files.slice(next).map(usual), ...[...running.values()].map((run) => Math.max(0, usual(run.file) - (Date.now() - run.startedAt)))];
  return clock(Math.max(0, ...rest, rest.reduce((a, b) => a + b, 0) / jobs));
}
const tally = () => `[${String(done).padStart(String(files.length).length)}/${files.length}]`;
setInterval(() => {
  if (running.size && Date.now() - spoke > 30e3) say(`${tally()} still running: ${[...running.values()].map((run) => run.file.split('/').at(-1) + ' ' + clock(Date.now() - run.startedAt)).join(', ')}   (${clock(Date.now() - startAll)}, about ${left()} left)`);
}, 5000).unref();

function runFile(file) {
  return new Promise((finished) => {
    const t0 = Date.now(), notesPath = join(runDir, `uses-${process.pid}-${noteName(file)}`);
    const child = spawn(process.execPath, [...(snapshot ? ['--import', './scripts/test-snapshot.mjs'] : []), '--import', './scripts/test-deps.mjs', '--test', '--test-reporter=tap', '--test-concurrency=1', file], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, B5_TEST_DEPS: notesPath, ...(snapshot ? { B5_TEST_SNAPSHOT: snapshot } : {}) } });
    const run = { startedAt: t0, child, file };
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
      if (!run.short) times[file] = ms;
      try { writeFileSync(timesPath, JSON.stringify(times)); } catch { /* only the order of the next run */ }
      if (run.short && !again.has(file)) {
        again.add(file);
        files.push(file);
        rmSync(notesPath, { force: true });
        for (const k of Object.keys(totals)) totals[k] -= r[k];
        durations.pop();
        files.splice(files.indexOf(file), 1);
        next--;
        say(`${tally()} memory is short: ${file} runs again at the end`);
        finished();
        return;
      }
      done++;
      const after = () => `(${clock(Date.now() - startAll)}${done < files.length ? `, about ${left()} left` : ''})`, took = (ms / 1000).toFixed(1).padStart(6) + ' s';
      const empty = r.tests === 0 || r.tests === 1 && out.match(/^# Subtest: (.*)$/m)?.[1].replaceAll('\\\\', '/').endsWith(file) && r.fail === 0;
      if (code !== 0 || r.fail > 0 || empty) {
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
        if (run.stopped) errs.unshift(run.stopped);
        else if (empty && code === 0) errs.unshift('it declares no test');
        const loadError = code !== 0 && !run.stopped && names.every((n) => n.replaceAll('\\\\', '/').endsWith(file)) ? (out.match(/(Error[^\n]{0,200}|Cannot find[^\n]{0,200})/) || [''])[0] : '';
        const log = join(logDir, file.replaceAll('/', '__') + '.log');
        writeFileSync(log, run.stopped ? `# ${run.stopped}\n${out}` : out);
        failedFiles.push({ file, code, names, errs, loadError });
        rmSync(join(passedDir, noteName(file)), { force: true });
        rmSync(notesPath, { force: true });
        say(`${tally()} FAIL ${took}  ${file}  ${(names[0] ?? '').slice(0, 90)}${errs[0] ? ': ' + errs[0].slice(0, 120) : ''}   ${after()}`);
      } else { rmSync(join(logDir, file.replaceAll('/', '__') + '.log'), { force: true }); try { keep(file, notesPath, t0, r, ms); } catch { /* it runs again next time */ } say(`${tally()} ok   ${took}  ${file}   ${after()}`); }
      finished();
    });
  });
}

async function worker() {
  while (next < files.length) {
    // One file always runs; the others wait for room.
    if (running.size && process.platform === 'linux' && availableMb() < MEMORY_START_MB) { await new Promise((go) => setTimeout(go, 2000 + 1000 * Math.random())); continue; }
    await runFile(files[next++]);
    await new Promise((go) => setTimeout(go, 50));
  }
}

await Promise.all(Array.from({ length: Math.min(jobs, files.length) }, worker));
const secs = ((Date.now() - startAll) / 1000).toFixed(0);
console.log('');
for (const f of failedFiles) {
  console.log(`FAIL ${f.file}${f.loadError ? ` (did not load: ${f.loadError})` : ''}`);
  for (const n of f.names.slice(0, 8)) console.log(`   not ok ${n}`);
  for (const e of f.errs.slice(0, 3)) console.log(`   ${e}`);
}
if (failedFiles.length) console.log(`full output in .tmp/test-run/logs/   rerun: node scripts/test.mjs x ${failedFiles.map((f) => f.file).join(' ')}`);
if (flag('times')) {
  console.log('--- file durations (s), slowest first');
  for (const [f, ms] of durations.sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(`${(ms / 1000).toFixed(1).padStart(7)}  ${f}`);
}
console.log(`files ${files.length + reused}  tests ${totals.tests}  pass ${totals.pass}  fail ${totals.fail}  todo ${totals.todo}  skipped ${totals.skipped}  failed-files ${failedFiles.length}  ${secs}s  (jobs ${jobs}, ${process.platform}${reused ? `, ${reused} files kept from earlier runs` : ''})`);
process.exit(failedFiles.length ? 1 : 0);
