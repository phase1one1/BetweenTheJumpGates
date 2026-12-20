// Isolated render of the Vorlon ship models (apps/client/vorlon-ships.js) for art review, after caravan-model-review.mjs.
// Windows Node driver: writes a stage page, builds it with Vite under the pinned Linux Node in WSL, serves the build on
// 127.0.0.1 and captures views with headless Edge (tools/validation/lib/edge.mjs, muted). Never touches a host.
//   node tools/validation/vorlon-model-review.mjs --ship fighter|transport|killer [--out <dir>] [--reference <image>]
// Writes <out>/<view>.png, <out>/side-by-side.png (reference beside the matched three-quarter, side and front renders)
// and <out>/model-stats.json.
import {spawn} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge, createChecks} from './lib/edge.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const ship = arg('--ship', 'fighter');
const out = resolve(root, arg('--out', '.tmp/vorlon-review/' + ship));
const reference = arg('--reference');
const stage = join(root, '.tmp', 'vorlon-review-stage-' + ship);
mkdirSync(stage, {recursive: true}); mkdirSync(out, {recursive: true});
// Per ship: builder, a scale for the camera distances (views are authored for a 22 m fighter), and the reference angle.
const ships = {
  // Canon frame Vorlonfighter34.jpg: port side, a little below and ahead, bow to the left.
  fighter: {build: 'createVorlonFighter', k: 1, ref: {pos: [-22, -2.5, 4], target: [0, 0, -2.5], fov: .8}},
  transport: {build: 'createVorlonTransport', k: 9, ref: {pos: [-13.3, 2, -15.9], target: [0, 0, -.67], fov: .8}},
  // Views are authored for the 22 m fighter; k scales them to the 8 km planet-killer. The matched view looks forward along
  // the starboard flank just below the seam, outside the starboard wing, toward the focus (Ventauri3.jpg).
  killer: {build: 'createVorlonPlanetKiller', k: 340, ref: {pos: [10, -.35, 1.8], target: [0, .25, 14], fov: .75}},
};
const spec = ships[ship];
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
import {${spec.build}} from '../../apps/client/vorlon-ships.js';
const canvas=document.querySelector('canvas');
const engine=new Engine(canvas,!location.search.includes('noaa'),{preserveDrawingBuffer:true,adaptToDeviceRatio:false});
const scene=new Scene(engine);scene.clearColor=new Color4(.02,.025,.05,1);
const camera=new FreeCamera('review',new Vector3(0,0,-100),scene);camera.minZ=.5*${spec.k};camera.maxZ=4000*${spec.k};
const fill=new HemisphericLight('fill',new Vector3(0,1,0),scene);fill.intensity=.55;fill.groundColor=new Color3(.18,.2,.26);
const key=new DirectionalLight('key',new Vector3(.45,-.75,-.4),scene);key.intensity=1.25;key.diffuse=new Color3(1,.96,.9);
const rim=new DirectionalLight('rim',new Vector3(-.5,-.1,.6),scene);rim.intensity=.35;rim.diffuse=new Color3(.6,.72,1);
globalThis.vorlonReviewByLabel=location.search.includes('labels');
const model=${spec.build}(scene,'Vorlon review');
const b=model.getHierarchyBoundingVectors(true);
window.modelStats={dimensions:b.max.subtract(b.min).asArray(),min:b.min.asArray(),max:b.max.asArray(),
  meshes:model.getChildMeshes().length,vertices:model.getChildMeshes().reduce((n,m)=>n+m.getTotalVertices(),0),
  triangles:model.getChildMeshes().reduce((n,m)=>n+m.getTotalIndices()/3,0),materials:model.getChildMeshes().map(m=>m.material?.name)};
const k=${spec.k},s=v=>v.map(n=>n*k);
const views={
  reference:${JSON.stringify(spec.ref)},
  'three-quarter':{pos:[-15,8,14],target:[0,0,-1],fov:.8},
  side:{pos:[-180,0,-2],target:[0,0,-2],ortho:8.5},
  front:{pos:[0,0,180],target:[0,0,0],ortho:5},
  top:{pos:[0,180,-2.01],target:[0,0,-2],ortho:8.5},
  behind:{pos:[12,8,-20],target:[0,0,-2],fov:.8},
  // Transport only: one petal face-on from astern and a little outboard, to show its two-pointed edge.
  petal:{pos:[-3.6,3.6,-13.5],target:[-2.6,2.6,-5.6],fov:.75},
};
engine.resize();
window.review=async(name,cull=true)=>{
  const v=views[name];
  // The planet-killer's weapon focus is lit only in the matched view (the reference frame shows it firing).
  model.metadata?.weaponFocus?.setEnabled(name==='reference');
  for(const m of scene.materials)m.backFaceCulling=cull;
  camera.mode=v.ortho?FreeCamera.ORTHOGRAPHIC_CAMERA:FreeCamera.PERSPECTIVE_CAMERA;
  if(v.ortho){const a=canvas.width/canvas.height,o=v.ortho*k;camera.orthoTop=o;camera.orthoBottom=-o;camera.orthoLeft=-o*a;camera.orthoRight=o*a;}
  else camera.fov=v.fov;
  camera.position.set(...s(v.pos));
  camera.upVector=name==='top'?new Vector3(0,0,1):new Vector3(0,1,0);
  camera.setTarget(new Vector3(...s(v.target)));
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
if (reference) copyFileSync(reference, join(dist, 'reference' + extname(reference)));
const figure = (src, caption, h) => `<figure style="margin:0"><img src="${src}" style="height:${h}px;display:block"><figcaption>${caption}</figcaption></figure>`;
writeFileSync(join(dist, 'compare.html'), `<!doctype html><html><body style="margin:0;background:#000;font:14px system-ui;color:#ccd;display:flex;flex-direction:column;gap:6px">
<div style="display:flex;gap:6px">${figure('reference' + (reference ? extname(reference) : ''), 'Canon reference', 420)}${figure('render-reference.png', 'Model, matched angle (original procedural geometry)', 420)}</div>
<div style="display:flex;gap:6px">${figure('render-three-quarter.png', 'Three-quarter', 300)}${figure('render-side.png', 'Side (port)', 300)}${figure('render-front.png', 'Front', 300)}${figure('render-behind.png', 'Rear three-quarter', 300)}${ship === 'transport' ? figure('render-petal.png', 'Petal close-up', 300) : ''}</div></body></html>`);

const types = {'.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.css': 'text/css'};
const server = createServer((req, res) => {
  const file = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[extname(file)] ?? 'application/octet-stream'}); res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/';
const page = await launchEdge({name: 'vorlon-review-' + ship, outDir: out, width: 960, height: 640});
const checks = createChecks();
try {
  await page.goto(base + 'index.html');
  checks.check('stage loaded', await page.waitFor('window.ready===true', 60000), page.errors[0]);
  const stats = await page.js('window.modelStats');
  writeFileSync(join(out, 'model-stats.json'), JSON.stringify(stats, null, 2) + '\n');
  console.log('dimensions', stats.dimensions.map((n) => n.toFixed(1)).join(' x '), 'triangles', stats.triangles, 'meshes', stats.meshes);
  for (const view of ['reference', 'three-quarter', 'side', 'front', 'top', 'behind', ...(ship === 'transport' ? ['petal'] : [])]) {
    await page.js(`window.review(${JSON.stringify(view)})`); await page.shot(view);
  }
  await page.goto(base + 'index.html?noaa'); await new Promise((r) => setTimeout(r, 1500)); await page.waitFor('window.ready===true', 60000);
  const diffs = {};
  for (const view of ['reference', 'behind', 'side', 'front']) diffs[view] = await page.js(`window.cullDiff(${JSON.stringify(view)})`);
  console.log('culled vs double-sided pixel differences', diffs);
  const faulty = Object.entries(diffs).filter(([, n]) => n >= 60);
  if (faulty.length && process.argv.includes('--labels')) {
    // One material per part label (slow under software GL: every clone compiles its own shader).
    await page.goto(base + 'index.html?noaa&labels'); await new Promise((r) => setTimeout(r, 1500)); await page.waitFor('window.ready===true', 120000);
    for (const [view] of faulty) console.log('by part', view, JSON.stringify(await page.js(`window.cullByMaterial(${JSON.stringify(view)})`)));
  }
  checks.check('culled and double-sided renders match', Object.values(diffs).every((n) => n < 60), JSON.stringify(diffs));
  for (const view of ['reference', 'three-quarter', 'side', 'front', 'behind', ...(ship === 'transport' ? ['petal'] : [])]) copyFileSync(join(out, view + '.png'), join(dist, 'render-' + view + '.png'));
  await page.setViewport(ship === 'transport' ? 2290 : 1830, 780); await page.goto(base + 'compare.html'); await new Promise((r) => setTimeout(r, 800));
  await page.shot('side-by-side');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} finally {
  server.close();
}
await checks.finish(page, 'results.json');
