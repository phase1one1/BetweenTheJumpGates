// Headless Edge check: the diagnostic watchdog records a forced render stall and the host writes it to logs/diag/<save>.jsonl.
// Usage: node tools/validation/diag-watchdog-edge.mjs <port> [outDir]      (starts its own temporary host)
import {existsSync,readFileSync,rmSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {joinAsPilot, startPlayHost} from './lib/host.mjs';
const [port = '3800', outDir = '.tmp/diag-watchdog'] = process.argv.slice(2);
const logFile = 'logs/diag/temporary.jsonl';
if (existsSync(logFile)) rmSync(logFile);
const host = await startPlayHost({port: Number(port)});
const checks = createChecks(host.secrets);
const c = checks.check;
let page;
try {
  page = await launchEdge({name: 'diag-watchdog', outDir});
  c('launched', await joinAsPilot(page, host.url, 'Diag pilot', {settleMs: 2500}));
  await sleep(1500);
  // A busy loop inside a frame callback: the next frame arrives about 900 ms late.
  await page.js(`(()=>{const end=performance.now()+900;requestAnimationFrame(()=>{while(performance.now()<end);});return true;})()`);
  await sleep(1500);
  // A thrown error inside a frame is reported too (the view keeps running).
  await page.js(`(()=>{setTimeout(()=>{throw new Error('forced diag test error');},10);return true;})()`);
  await sleep(7000);
  const rows = existsSync(logFile) ? readFileSync(logFile, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [];
  console.log(rows.map(r => JSON.stringify(r)).join('\n'));
  const gap = rows.find(r => r.kind === 'frame-gap' && r.durationMs >= 700);
  c('frame-gap line landed', !!gap, JSON.stringify(gap));
  c('line carries pilot and save', typeof gap?.pilot === 'string' && gap.pilot.length > 0 && gap?.save === 'temporary');
  c('line carries scene counters', typeof gap?.activeMeshes === 'number' && typeof gap?.systemId === 'string', JSON.stringify(gap));
  c('window error line landed', rows.some(r => r.kind === 'error' && /forced diag test error/.test(r.message ?? '')));
  const text = readFileSync(logFile, 'utf8');
  c('no invite or host key in the log', !(host.secrets ?? []).some(s => s && text.includes(s)));
} catch (e) { c('script', false, e.message); }
finally { await host.stop(); await checks.finish(page, 'results.json'); }
