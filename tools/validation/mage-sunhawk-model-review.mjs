// Isolated renders of the techno-mage transport and the Drazi Sun-Hawk models for art review (copied from
// caravan-model-review.mjs). Windows Node driver: writes a stage page, builds it with Vite under the pinned Linux
// Node in WSL, serves the build on 127.0.0.1 and captures views with headless Edge. Never touches a host.
//   node tools/validation/mage-sunhawk-model-review.mjs --ship technomage|sun-hawk [--out .tmp/mage-sunhawk/r1]
//     [--pair view=reference-image ...]
// Writes <out>/<ship>-<view>.png, one <out>/<ship>-compare-<view>.png per --pair, and <out>/<ship>-stats.json.
import {spawn} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {basename, dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge, createChecks} from './lib/edge.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const ship = arg('--ship', 'technomage');
const out = resolve(root, arg('--out', '.tmp/mage-sunhawk'));
const pairs = process.argv.flatMap((a, i) => a === '--pair' ? [process.argv[i + 1].split('=')] : []);
const stage = join(root, '.tmp', 'mage-sunhawk-stage');
mkdirSync(stage, {recursive: true}); mkdirSync(out, {recursive: true});
// Camera views per ship: perspective {pos,target,fov} or orthographic {pos,target,ortho}; up defaults to +Y.
const views = {
  technomage: {
    // The reference frame: seen from below and behind, banked, the fin up-left and the wings spread.
    // Pale backdrop like the hyperspace sky behind the reference silhouette.
    reference: {pos: [6, -20, -55], target: [0, 1, -6], fov: .8, roll: -.55, bg: [.55, .62, .78]},
    'ref-lit': {pos: [6, -20, -55], target: [0, 1, -6], fov: .8, roll: -.55},
    'three-quarter': {pos: [38, 22, 46], target: [0, 1, 0], fov: .8},
    side: {pos: [-120, 0, 0], target: [0, 1, 0], ortho: 24},
    front: {pos: [0, 2, 120], target: [0, 2, 0], ortho: 24},
    top: {pos: [0, 120, .01], target: [0, 0, 0], ortho: 26, up: [0, 0, 1]},
    behind: {pos: [-30, 18, -50], target: [0, 1, -3], fov: .8},
  },
  'sun-hawk': {
    // The model-kit photos: from above and ahead (nose up the frame), above and astern, three-quarter and head-on.
    'top-front': {pos: [0, 150, 70], target: [0, 0, 0], fov: .8, up: [0, 0, 1]},
    'top-rear': {pos: [0, 140, -95], target: [0, 0, -2], fov: .8, up: [0, 0, 1]},
    // The Deathwalker aft view: close, astern and above to port, the egg filling the left of the frame.
    'aft-close': {pos: [52, 26, -70], target: [-6, 0, 2], fov: .8, roll: .2},
    'three-quarter': {pos: [95, 95, 70], target: [0, -2, 0], fov: .8},
    // The Deathwalker frame: below and to port, flying right.
    reference: {pos: [70, -78, 30], target: [0, -4, 4], fov: .8, roll: -.25},
    side: {pos: [-200, 0, 0], target: [0, 0, 0], ortho: 56},
    front: {pos: [0, 4, 200], target: [0, 0, 0], ortho: 46},
    top: {pos: [0, 200, .01], target: [0, 0, 0], ortho: 58, up: [0, 0, 1]},
  },
}[ship];
const factory = {technomage: ['createTechnomageShip', 'technomage-ship.js'], 'sun-hawk': ['createSunHawk', 'sun-hawk.js']}[ship];
writeFileSync(join(stage, 'index.html'), `<!doctype html><html><style>
body{margin:0;background:#05060b}canvas{display:block;width:960px;height:640px}</style>
<canvas width="960" height="640"></canvas><script type="module" src="./stage.js"></script></html>`);
writeFileSync(join(stage, 'stage.js'), `
import {Engine} from '@babylonjs/core/Engines/engine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {${factory[0]} as build} from '../../apps/client/${factory[1]}';
const canvas=document.querySelector('canvas');
const engine=new Engine(canvas,!location.search.includes('noaa'),{preserveDrawingBuffer:true,adaptToDeviceRatio:false});
const scene=new Scene(engine);scene.clearColor=new Color4(.02,.025,.05,1);
const camera=new FreeCamera('review',new Vector3(0,0,-100),scene);camera.minZ=.5;camera.maxZ=4000;
const fill=new HemisphericLight('fill',new Vector3(0,1,0),scene);fill.intensity=.55;fill.groundColor=new Color3(.18,.2,.26);
const key=new DirectionalLight('key',new Vector3(.45,-.75,-.4),scene);key.intensity=1.25;key.diffuse=new Color3(1,.96,.9);
const rim=new DirectionalLight('rim',new Vector3(-.5,-.1,.6),scene);rim.intensity=.35;rim.diffuse=new Color3(.6,.72,1);
const ship=build(scene,'review');
const b=ship.getHierarchyBoundingVectors(true);
window.modelStats={dimensions:b.max.subtract(b.min).asArray(),min:b.min.asArray(),max:b.max.asArray(),
  meshes:ship.getChildMeshes().length,vertices:ship.getChildMeshes().reduce((n,m)=>n+m.getTotalVertices(),0),
  triangles:ship.getChildMeshes().reduce((n,m)=>n+m.getTotalIndices()/3,0),
  sockets:{drive:ship.metadata.driveSockets,brake:ship.metadata.brakeSockets,banks:ship.metadata.maneuverBanks}};
const views=${JSON.stringify(views)};
engine.resize();
window.review=async(name,cull=true)=>{
  const v=views[name];
  for(const m of scene.materials)m.backFaceCulling=cull;
  scene.clearColor=v.bg?new Color4(...v.bg,1):new Color4(.02,.025,.05,1);
  camera.mode=v.ortho?FreeCamera.ORTHOGRAPHIC_CAMERA:FreeCamera.PERSPECTIVE_CAMERA;
  if(v.ortho){const a=canvas.width/canvas.height;camera.orthoTop=v.ortho;camera.orthoBottom=-v.ortho;camera.orthoLeft=-v.ortho*a;camera.orthoRight=v.ortho*a;}
  else camera.fov=v.fov;
  camera.position.set(...v.pos);
  // Roll turns the up vector about the view direction (Rodrigues), so repeated calls give the same frame.
  const f=new Vector3(...v.target).subtract(camera.position).normalize();
  let up=new Vector3(...(v.up??[0,1,0]));up=up.subtract(f.scale(Vector3.Dot(up,f))).normalize();
  if(v.roll)up=up.scale(Math.cos(v.roll)).add(Vector3.Cross(f,up).scale(Math.sin(v.roll)));
  camera.upVector=up;camera.rotation.z=0;camera.setTarget(new Vector3(...v.target));
  await scene.whenReadyAsync();
  for(let i=0;i<3;i++){scene.render();await new Promise(r=>requestAnimationFrame(r));}
  return true;
};
window.cullDiff=async(name)=>{
  const read=async cull=>{await window.review(name,cull);scene.render();return await engine.readPixels(0,0,canvas.width,canvas.height);};
  const a=await read(true),c=await read(false);let diff=0;
  for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-c[i])+Math.abs(a[i+1]-c[i+1])+Math.abs(a[i+2]-c[i+2])>24)diff++;
  for(const m of scene.materials)m.backFaceCulling=true;
  return diff;
};
window.cullByMaterial=async(name)=>{
  await window.review(name,true);scene.render();const a=await engine.readPixels(0,0,canvas.width,canvas.height),out={};
  for(const m of scene.materials){
    m.backFaceCulling=false;scene.render();const c=await engine.readPixels(0,0,canvas.width,canvas.height);m.backFaceCulling=true;
    let diff=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-c[i])+Math.abs(a[i+1]-c[i+1])+Math.abs(a[i+2]-c[i+2])>24)diff++;
    if(diff)out[m.name]=diff;
  }
  return out;
};
window.ready=true;
`);

const nvm = readFileSync(join(root, '.nvmrc'), 'utf8').trim();
const wsl = (p) => resolve(p).replace(/^([A-Za-z]):/, (_, d) => '/mnt/' + d.toLowerCase()).replace(/\\/g, '/');
const dist = join(stage, 'dist');
const code = await new Promise((done) => {
  const child = spawn('wsl.exe', ['--distribution', 'Ubuntu-24.04', '--cd', wsl(root), '--exec', `./.toolchain/node-v${nvm}-linux-x64/bin/node`,
    'node_modules/vite/bin/vite.js', 'build', wsl(stage), '--outDir', wsl(dist), '--emptyOutDir', '--logLevel', 'error'], {stdio: 'inherit'});
  child.once('exit', done);
});
if (code !== 0) throw new Error('Stage build failed: ' + code);
for (const [view, image] of pairs) {
  copyFileSync(resolve(root, image), join(dist, 'ref-' + view + extname(image)));
  writeFileSync(join(dist, 'compare-' + view + '.html'), `<!doctype html><html><body style="margin:0;background:#000;display:flex;gap:6px;font:14px system-ui;color:#ccd">
<figure style="margin:0"><img src="ref-${view}${extname(image)}" style="height:600px;max-width:900px;object-fit:contain;display:block"><figcaption>Reference · ${basename(image)}</figcaption></figure>
<figure style="margin:0"><img src="render-${view}.png" style="height:600px;display:block"><figcaption>Model · ${ship} · ${view}</figcaption></figure></body></html>`);
}

const types = {'.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.css': 'text/css'};
const server = createServer((req, res) => {
  const file = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[extname(file)] ?? 'application/octet-stream'}); res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/';
const page = await launchEdge({name: 'mage-sunhawk-review', outDir: out, width: 960, height: 640});
const checks = createChecks();
try {
  await page.goto(base + 'index.html');
  checks.check('stage loaded', await page.waitFor('window.ready===true', 60000), page.errors[0]);
  const stats = await page.js('window.modelStats');
  writeFileSync(join(out, ship + '-stats.json'), JSON.stringify(stats, null, 2) + '\n');
  console.log('dimensions', stats.dimensions.map((n) => n.toFixed(1)).join(' x '), 'triangles', stats.triangles);
  for (const view of Object.keys(views)) {
    await page.js(`window.review(${JSON.stringify(view)})`); await page.shot(ship + '-' + view);
  }
  await page.goto(base + 'index.html?noaa'); await new Promise((r) => setTimeout(r, 1500)); await page.waitFor('window.ready===true', 60000);
  const diffs = {};
  for (const view of Object.keys(views)) diffs[view] = await page.js(`window.cullDiff(${JSON.stringify(view)})`);
  console.log('culled vs double-sided pixel differences', diffs);
  if (Object.values(diffs).some((n) => n >= 40)) console.log('by material', ...await Promise.all(Object.entries(diffs).filter(([, n]) => n >= 40).map(([view]) => page.js(`window.cullByMaterial(${JSON.stringify(view)})`))));
  checks.check('culled and double-sided renders match', Object.values(diffs).every((n) => n < 40), JSON.stringify(diffs));
  // Contact sheet of every view, for a quick look.
  const names = Object.keys(views);
  for (const view of names) copyFileSync(join(out, ship + '-' + view + '.png'), join(dist, 'sheet-' + view + '.png'));
  writeFileSync(join(dist, 'sheet.html'), `<!doctype html><html><body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(4,470px);gap:4px;font:12px system-ui;color:#ccd">
${names.map((v) => `<figure style="margin:0"><img src="sheet-${v}.png" style="width:470px;display:block"><figcaption>${v}</figcaption></figure>`).join('')}</body></html>`);
  await page.setViewport(1900, 340 * Math.ceil(names.length / 4)); await page.goto(base + 'sheet.html'); await new Promise((r) => setTimeout(r, 800));
  await page.shot(ship + '-sheet');
  for (const [view] of pairs) {
    copyFileSync(join(out, ship + '-' + view + '.png'), join(dist, 'render-' + view + '.png'));
    await page.setViewport(1880, 640); await page.goto(base + 'compare-' + view + '.html'); await new Promise((r) => setTimeout(r, 800));
    await page.shot(ship + '-compare-' + view);
  }
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} finally {
  server.close();
}
await checks.finish(page, ship + '-results.json');
