// Shared headless Microsoft Edge driver (Chrome DevTools Protocol, no Playwright, no downloads).
// Runs under Windows Node. Part of the browser test harness: edge.mjs (browser), host.mjs (disposable game host), bot.mjs (pilot bots).
//
//   import {launchEdge, createChecks} from './lib/edge.mjs';
//   const page = await launchEdge({name: 'my-check', outDir: '.tmp/my-check'});   // outDir for screenshots / results
//   await page.goto(url);
//   await page.waitForSelector('#callsign');
//   await page.click('#launchButton');  await page.clickText('Request docking');
//   await page.tap('KeyK');             await page.shot('01-after-fire');        // -> <outDir>/01-after-fire.png
//   const checks = createChecks(); checks.check('no page errors', page.errors.length === 0, page.errors[0]);
//   await checks.finish(page, 'results.json');                                    // writes redacted JSON, closes Edge, exits 0/1
//
// Motion review: lib/filmstrip.mjs (startFilmstrip(page,{outDir}) + moment(label)); checks.finish() stops it.
// Always applied: --mute-audio (never plays through the owner's speakers), software GL (swiftshader), an absolute
// temporary --user-data-dir (a relative one makes Edge fail silently) that is deleted on close(), a free CDP port.
// page.errors collects uncaught exceptions and console.error output. Redact invites and host keys with redact()
// before writing any text to a file that might be committed.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {newEdgeProfile} from './edge-profile.mjs';

/** The active filmstrip recorder (set by startFilmstrip); createChecks FAILs add a moment and finish() stops it. */
export const recorders = {active: null};
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Double backslashes before a quote and before the closing quote (Windows argv rules).
const quoteWindowsArg = (arg) => '"' + arg.replace(/(\\*)"/g, '$1$1\\"').replace(/\\+$/, '$&$&') + '"';
const edgeJobScript = fileURLToPath(new URL('./edge-job.ps1', import.meta.url));

/** Replace invite codes, host keys and any extra secrets in text. */
export function redact(text, secrets = []) {
  let out = String(text).replace(/(invite=|hostKey=|B5_INVITE=|B5_HOST_KEY=)[^&\s"',]+/gi, '$1<redacted>');
  for (const s of secrets) if (s) out = out.split(s).join('<redacted>');
  return out;
}

export function findEdge() {
  const candidates = [process.env.EDGE_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
  const found = candidates.find((p) => p && existsSync(p));
  if (!found) throw new Error('Microsoft Edge not found. Set EDGE_PATH to msedge.exe.');
  return found;
}

const freePort = () => new Promise((res, rej) => {
  const s = createServer().once('error', rej).listen(0, '127.0.0.1', () => { const {port} = s.address(); s.close(() => res(port)); });
});

// Windows virtual key codes for Input.dispatchKeyEvent (letters, digits and common keys).
const SPECIAL = {Escape: 27, Enter: 13, Space: 32, Tab: 9, Backspace: 8, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, ShiftLeft: 16, ControlLeft: 17, AltLeft: 18, Period: 190, Semicolon: 186, Equal: 187, Minus: 189, Quote: 222};
const keyInfo = (code) => {
  if (/^Key[A-Z]$/.test(code)) return {key: code.slice(3).toLowerCase(), vk: code.charCodeAt(3)};
  if (/^Digit\d$/.test(code)) return {key: code.slice(5), vk: code.charCodeAt(5)};
  if (code === 'Semicolon') return {key: ';', vk: 186};
  if (code === 'Quote') return {key: "'", vk: 222};
  if (SPECIAL[code]) return {key: code === 'Space' ? ' ' : code === 'Period' ? '.' : code === 'Equal' ? '=' : code === 'Minus' ? '-' : code.replace(/Left$/, ''), vk: SPECIAL[code]};
  throw new Error('Unknown key code ' + code + ' (add it to SPECIAL in edge.mjs).');
};

export class Page {
  constructor({name, outDir, width, height, mobile}) {
    Object.assign(this, {name, outDir: resolve(outDir), width, height, mobile, errors: [], id: 0, pending: new Map()});
    mkdirSync(this.outDir, {recursive: true});
  }

  async start({port, reducedMotion, hooks, extraArgs}) {
    this.profile = newEdgeProfile('b5-edge-' + this.name.replace(/\W+/g, '-') + '-');
    this.cdpPort = port ?? await freePort();
    const executable = findEdge();
    const args = ['--headless=new', '--mute-audio', '--remote-debugging-port=' + this.cdpPort, '--user-data-dir=' + this.profile,
      '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--autoplay-policy=no-user-gesture-required', ...extraArgs, 'about:blank'];
    const windows = process.platform === 'win32';
    this.edge = windows
      ? spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', edgeJobScript, executable],
        {windowsHide: true, stdio: ['pipe', 'ignore', 'pipe']})
      : spawn(executable, args, {stdio: 'ignore'});
    let launchError = '';
    this.edge.on('error', (error) => { launchError = error.message; });
    this.edge.stderr?.on('data', (chunk) => { launchError = (launchError + chunk).slice(-2000); });
    if (windows) {
      this.edge.stdin.on('error', (error) => { launchError ||= error.message; });
      this.edge.stdin.write(JSON.stringify(args.map(quoteWindowsArg).join(' ')) + '\n');
    }
    let targets;
    for (let i = 0; i < 120 && !targets?.some((t) => t.type === 'page'); i++) {
      if (!this.edge.pid || this.edge.exitCode !== null) throw new Error('Edge launcher exited: ' + launchError.trim());
      try { targets = await (await fetch('http://127.0.0.1:' + this.cdpPort + '/json', {signal: AbortSignal.timeout(1000)})).json(); } catch { /* Edge is starting */ }
      if (!targets?.some((t) => t.type === 'page')) await sleep(250);
    }
    const target = targets?.find((t) => t.type === 'page');
    if (!target) throw new Error('Edge did not open its debugging port. ' + launchError.trim());
    this.ws = new WebSocket(target.webSocketDebuggerUrl);
    await once(this.ws, 'open', {signal: AbortSignal.timeout(5000)});
    this.ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)(m); this.pending.delete(m.id); }
      else if (this.events?.has(m.method)) this.events.get(m.method)(m.params);
      else if (m.method === 'Runtime.exceptionThrown') this.errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(m.params.type)) this.errors.push('console.' + m.params.type + ' ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    };
    await this.send('Page.enable'); await this.send('Runtime.enable');
    await this.setViewport(this.width, this.height, this.mobile);
    if (reducedMotion !== undefined) await this.send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference'}]});
    for (const source of hooks) await this.send('Page.addScriptToEvaluateOnNewDocument', {source}); // run before the page's own scripts
  }

  send(method, params = {}) { return new Promise((r) => { const i = ++this.id; this.pending.set(i, r); this.ws.send(JSON.stringify({id: i, method, params})); }); }
  setViewport(width, height, mobile = false, scale = mobile ? 2 : 1) { return this.send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: scale, mobile}); }
  goto(url) { return this.send('Page.navigate', {url}); }

  /** Evaluate an expression in the page (awaits promises). Throws on a page exception. */
  async js(expr) {
    const r = await this.send('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true});
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
    return r.result?.result?.value;
  }
  /** Poll a JS expression until truthy. Resolves true/false, never throws on timeout. */
  async waitFor(expr, ms = 30000) {
    const t = Date.now();
    while (Date.now() - t < ms) { try { if (await this.js(expr)) return true; } catch { /* page still loading */ } await sleep(250); }
    return false;
  }
  waitForSelector(sel, ms = 30000, {visible = false} = {}) {
    const q = JSON.stringify(sel);
    return this.waitFor(visible ? `(()=>{const e=document.querySelector(${q});return !!e&&!!e.offsetParent;})()` : `!!document.querySelector(${q})`, ms);
  }
  /** Click an enabled element by selector. Returns false when missing or disabled. */
  click(sel) { return this.js(`(()=>{const b=document.querySelector(${JSON.stringify(sel)});if(!b||b.disabled)return false;b.click();return true;})()`); }
  /** Click the first visible button whose text starts with `text`. */
  clickText(text) { return this.js(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.innerText.trim().startsWith(${JSON.stringify(text)}));if(!b)return false;b.click();return true;})()`); }
  /** Set an input's value and fire an input event. */
  type(sel, value) { return this.js(`(()=>{const i=document.querySelector(${JSON.stringify(sel)});if(!i)return false;i.value=${JSON.stringify(value)};i.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`); }
  /** Real mouse click at viewport coordinates (also gives the canvas focus so flight keys work). */
  async mouseClick(x, y) {
    for (const type of ['mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1});
  }
  async keyDown(code) { const {key, vk} = keyInfo(code); return this.send('Input.dispatchKeyEvent', {type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk}); }
  async keyUp(code) { const {key, vk} = keyInfo(code); return this.send('Input.dispatchKeyEvent', {type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk}); }
  async tap(code, ms = 100) { await this.keyDown(code); await sleep(ms); await this.keyUp(code); }
  /** Screenshot to <outDir>/<name>.png (a full path is also accepted). */
  /** Hear one kind of browser event, for example 'Page.screencastFrame'. */
  on(method, fn) { (this.events ??= new Map()).set(method, fn); }
  /** One capture at a time: a still taken while a filmstrip frame is captured at half size came out as a small picture in one corner. */
  capture(params) {
    const run = () => this.send('Page.captureScreenshot', params), next = (this.capturing ?? Promise.resolve()).then(run, run);
    this.capturing = Promise.race([next, sleep(10000)]).catch(() => {});
    return next;
  }
  async shot(name) {
    const r = await this.capture({format: 'png'});
    const file = /[\\/]/.test(name) ? name : join(this.outDir, name + '.png');
    writeFileSync(file, Buffer.from(r.result.data, 'base64')); console.log('shot', file); return file;
  }
  fps(ms = 3000) { return this.js(`new Promise(r=>{let n=0;const t=performance.now();(function f(){n++;if(performance.now()-t<${ms})requestAnimationFrame(f);else r(n/${ms / 1000});})();})`); }

  /** Close Edge (whole process tree) and delete the temporary profile. */
  async close() {
    try { this.ws.close(); } catch { /* already closed */ }
    const launcher = this.edge;
    if (launcher?.pid && launcher.exitCode === null && launcher.signalCode === null) {
      if (launcher.stdin) launcher.stdin.end();
      else launcher.kill();
      try { await once(launcher, 'exit', {signal: AbortSignal.timeout(5000)}); }
      catch { launcher.kill(); }
    }
    await sleep(400);
    try { rmSync(this.profile, {recursive: true, force: true, maxRetries: 8, retryDelay: 250}); } catch { /* profile still locked; the OS temp cleaner gets it */ }
  }
}

/**
 * Launch headless Edge and return a started Page.
 * Options: name, outDir (default .tmp/<name>), width/height (1400x900), mobile, port (default: a free port),
 * reducedMotion (true/false; default leaves the browser's own setting), hooks (JS sources run before page scripts), extraArgs.
 */
export async function launchEdge({name = 'edge', outDir, width = 1400, height = 900, mobile = false, port, reducedMotion, hooks = [], extraArgs = []} = {}) {
  const page = new Page({name, outDir: outDir ?? join('.tmp', name), width, height, mobile});
  try { await page.start({port, reducedMotion, hooks, extraArgs}); } catch (error) { await page.close(); throw error; }
  return page;
}

/** PASS/FAIL bookkeeping. finish() writes the redacted results JSON, closes Edge and exits 0 (all passed) or 1. */
export function createChecks(secrets = []) {
  const results = [];
  return {
    results,
    check(name, ok, detail = '') { results.push({name, ok: !!ok, detail: redact(detail, secrets)}); if (!ok) recorders.active?.moment('FAIL: ' + name); console.log(ok ? 'PASS' : 'FAIL', name, redact(detail, secrets)); return !!ok; },
    async finish(page, file = 'results.json', extra = {}) {
      try { await recorders.active?.stop(); } catch (error) { console.log('filmstrip stop failed', String(error).slice(0, 200)); }
      const errors = (page?.errors ?? []).map((e) => redact(e, secrets));
      try {
        writeFileSync(/[\\/]/.test(file) ? file : join(page.outDir, file), JSON.stringify({results, errors, ...extra}, null, 1));
        console.log(errors.length ? 'page errors: ' + errors.slice(0, 5).join(' | ') : 'no page errors');
      } finally {
        await page?.close();
      }
      process.exit(results.every((r) => r.ok) ? 0 : 1);
    },
  };
}
