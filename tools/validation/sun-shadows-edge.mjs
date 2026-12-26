// Sun shadow and hard-sun review on the real graphics card: the same staged views from two client builds, side by side.
// Usage: node tools/validation/sun-shadows-edge.mjs <port> <set,...> --before <clientDir> --after <clientDir>
//          [--out dir] [--sun "roll,away,shade,rim;gain"] [--toggle] [--hud]
//   sets: sweep:<hull> (8 headings, 240 m), close:<hull> (4 passes at 60-120 m), babylon5, port:<systemId>, fleet
//   Build a client first with buildClient (lib/host.mjs), one from main and one from the branch. --toggle takes "before" from the
//   --after build with the shader's shadow flag forced off instead. --sun tries another light balance without a rebuild.
// The switches live in the page hook below; the game itself has none.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {launchEdge, sleep} from './lib/edge.mjs';
import {joinAsPilot, startStagingHost} from './lib/host.mjs';

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const [port, sets] = args, out = resolve(opt('out', '.tmp/sun-shadows'));
if (!port || !sets) throw new Error('Pass a port from your range and at least one set.');
mkdirSync(out, {recursive: true});
export const GPU = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--force_high_performance_gpu'];
const HOOK = `(()=>{const P=WebGL2RenderingContext.prototype,rows=new Map(),get=P.getUniformLocation,set=P.uniform4f,src=P.shaderSource;let on=true;
P.getUniformLocation=function(p,n){const l=get.call(this,p,n);if(l&&n==='sunOrigin')rows.set(l,{gl:this,p,v:[0,0,0,0]});return l;};
P.uniform4f=function(l,x,y,z,w){const r=l&&rows.get(l);if(r){r.v=[x,y,z,w];if(!on)w=0;}return set.call(this,l,x,y,z,w);};
globalThis.b5SunShadows=value=>{on=value;for(const [l,{gl,p,v}] of rows){if(!gl.isProgram(p))continue;const was=gl.getParameter(gl.CURRENT_PROGRAM);gl.useProgram(p);set.call(gl,l,v[0],v[1],v[2],on?v[3]:0);gl.useProgram(was);}};
P.shaderSource=function(s,t){const v=globalThis.__sun;if(v)t=t.replace(/hardSun=vec4\\([^)]*\\)/,'hardSun=vec4('+v.hard+')').replace(/sunGain=[\\d.]+/,'sunGain='+v.gain);return src.call(this,s,t);};})();`;
const pilot = {system: 'epsilon', fit: 'aurora-standard', at: [-2350, 940, -1500]};
const around = (n, make) => Array.from({length: n}, (_, i) => make(i));
function views(set) {
  const [name, arg] = set.split(':');
  if (name === 'sweep') return around(8, (i) => { const yaw = i * Math.PI / 4; return {...pilot, yaw, pitch: -.12, ships: [{hull: arg, d: [Math.sin(yaw) * 240, -45, Math.cos(yaw) * 240], yaw: yaw + 1 + i * 1.9}]}; });
  // Fly along the flank: the hull runs 25 degrees across the nose, 90 m to one side.
  if (name === 'close') return around(4, (i) => { const yaw = .5 + i * Math.PI / 2, side = i % 2 ? -1 : 1, hull = yaw + side * .42 + (i > 1 ? Math.PI : 0);
    return {...pilot, yaw, pitch: -.1, ships: [{hull: arg, d: [Math.sin(yaw) * 170 + Math.cos(yaw) * 62 * side, -42, Math.cos(yaw) * 170 - Math.sin(yaw) * 62 * side], yaw: hull}]}; });
  if (name === 'babylon5') return [[1130, 370, -1680, -.72, -.13], [-1100, 560, -2000, .55, -.2], [-1250, 250, 500, 2.0, -.12], [900, 700, 900, -2.6, -.35]].map(([x, y, z, yaw, pitch]) => ({...pilot, at: [x, y, z], yaw, pitch, ships: []}));
  if (name === 'port') return around(4, (i) => ({...pilot, system: arg, orbit: {bearing: .6 + i * Math.PI / 2, distance: 620, up: 160}, ships: []}));
  if (name === 'fleet') return [{...pilot, yaw: -1.2, ships: [['omega', -520, -60, 60, 1], ['hyperion', -430, 40, 330, .2], ['sharlin', -900, -20, -250, 2.6], ['octurion', -1000, -170, 520, .9], ['starfury', -200, 10, 120, -1.2], ['frazi', -290, 10, 30, 1], ['gquan', -560, -150, 250, -2.6]].map(([hull, x, y, z, yaw]) => ({hull, d: [x, y, z], yaw}))},
    {...pilot, yaw: 1.9, ships: [['omega', 500, -60, -60, 1], ['hyperion', 430, 40, -330, .2], ['sharlin', 900, -20, 250, 2.6], ['vorchan', 420, -70, 60, .9], ['starfury', 200, 10, -120, 1.9], ['frazi', 290, 10, -30, 1], ['gquan', 560, -150, -250, -2.6]].map(([hull, x, y, z, yaw]) => ({hull, d: [x, y, z], yaw}))}];
  throw new Error('Unknown set ' + set);
}
const HIDE = `(()=>{if(document.querySelector('#hideHud'))return;const s=document.createElement('style');s.id='hideHud';s.textContent='body *{visibility:hidden!important}canvas{visibility:hidden!important}';document.head.append(s);
[...document.querySelectorAll('canvas')].sort((a,b)=>b.width*b.height-a.width*a.height)[0].style.setProperty('visibility','visible','important');})()`;
const toggle = args.includes('--toggle'), after = resolve(opt('after', '.tmp/shadows/client-after')), before = toggle ? after : opt('before') && resolve(opt('before'));
const sun = opt('sun') && {hard: opt('sun').split(';')[0], gain: opt('sun').split(';')[1]}, tag = opt('tag', 'after');
const names = sets.split(','), file = (set, i, label) => join(out, `${set.replace(':', '-')}-${i}-${label}.png`);
async function take(client, label, shadows) {
  const staging = await startStagingHost({script: 'tools/validation/sun-shadows-host.mjs', port: +port, staticRoot: client, controlDir: join(out, 'control')});
  let page;
  try {
    page = await launchEdge({name: 'sun-' + label, outDir: out, width: 1280, height: 720, hooks: [HOOK, ...(sun && label !== 'before' ? ['globalThis.__sun=' + JSON.stringify(sun)] : [])], extraArgs: GPU});
    if (!await joinAsPilot(page, staging.url, 'Shade')) throw new Error('did not join');
    let first = true;
    for (const set of names) for (const [i, view] of views(set).entries()) {
      const r = await staging.command('stage', view); if (!r.outcome.ok) throw new Error(set + ': ' + r.outcome.error);
      await sleep(first || !i ? 5000 : 1300); first = false;
      if (!args.includes('--hud')) await page.js(HIDE);
      if (!shadows) { await page.js('b5SunShadows(false)'); await sleep(150); }
      await page.shot(file(set, i, label));
    }
    if (page.errors.length) console.log(label, 'page errors', page.errors.slice(0, 3));
  } finally { await page?.close(); staging.stop(); }
}
if (before) await take(before, 'before', !toggle);
await take(after, tag, true);
// One sheet per set. --compare adds earlier tags as extra columns.
const columns = ['before', ...(opt('compare')?.split(',') ?? []), tag];
for (const set of names) {
  const n = views(set).length, across = Math.max(1, Math.floor(4 / columns.length)), w = Math.floor(1920 / (across * columns.length));
  const cell = (i, c) => `<div style="position:relative;height:${Math.round(w * .5625)}px"><img src="${pathToFileURL(file(set, i, c)).href}" style="width:${w}px;display:block"><b style="position:absolute;left:4px;top:2px">${i} ${c}</b></div>`;
  const html = join(out, 'sheet.html');
  writeFileSync(html, `<body style="margin:0;background:#000;color:#ff0;font:14px sans-serif;display:grid;gap:2px;grid-template-columns:repeat(${across * columns.length},${w}px)">` + around(n, (i) => columns.map((c) => cell(i, c)).join('')).join(''));
  const sheet = await launchEdge({name: 'sheet', outDir: out, width: 1928, height: Math.ceil(n / across) * (Math.round(w * .5625) + 2)});
  try { await sheet.goto(pathToFileURL(html).href); await sleep(1500); await sheet.shot(`sheet-${set.replace(':', '-')}-${tag}`); } finally { await sheet.close(); }
}
