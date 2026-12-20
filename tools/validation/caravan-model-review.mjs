// Isolated render of the Caravan spine freighter model (apps/client/caravan-freighter.js) for art review.
// Windows Node driver: writes a stage page, builds it with Vite under the pinned Linux Node in WSL, serves the
// build on 127.0.0.1 and captures views with headless Edge (tools/validation/lib/edge.mjs). Never touches a host.
//   node tools/validation/caravan-model-review.mjs [--out .tmp/caravan-review] [--reference <image>]
// Writes <out>/<view>.png, <out>/side-by-side.png (when --reference is given) and <out>/model-stats.json.
import {spawn} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge, createChecks} from './lib/edge.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const out = resolve(root, arg('--out', '.tmp/caravan-review'));
const reference = arg('--reference');
const stage = join(root, '.tmp', 'caravan-review-stage');
mkdirSync(stage, {recursive: true}); mkdirSync(out, {recursive: true});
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
import {createCaravanFreighter} from '../../apps/client/caravan-freighter.js';
const canvas=document.querySelector('canvas');
// ?noaa: no multisampling, so silhouette pixels cannot pick up back-face samples in the culling comparison.
const engine=new Engine(canvas,!location.search.includes('noaa'),{preserveDrawingBuffer:true,adaptToDeviceRatio:false});
const scene=new Scene(engine);scene.clearColor=new Color4(.02,.025,.05,1);
const camera=new FreeCamera('review',new Vector3(0,0,-100),scene);camera.minZ=.5;camera.maxZ=2000;
const fill=new HemisphericLight('fill',new Vector3(0,1,0),scene);fill.intensity=.55;fill.groundColor=new Color3(.18,.2,.26);
const key=new DirectionalLight('key',new Vector3(.45,-.75,-.4),scene);key.intensity=1.25;key.diffuse=new Color3(1,.96,.9);
const rim=new DirectionalLight('rim',new Vector3(-.5,-.1,.6),scene);rim.intensity=.35;rim.diffuse=new Color3(.6,.72,1);
const ship=createCaravanFreighter(scene,'Caravan review');
const b=ship.getHierarchyBoundingVectors(true);
window.modelStats={dimensions:b.max.subtract(b.min).asArray(),min:b.min.asArray(),max:b.max.asArray(),
  meshes:ship.getChildMeshes().length,vertices:ship.getChildMeshes().reduce((n,m)=>n+m.getTotalVertices(),0),
  triangles:ship.getChildMeshes().reduce((n,m)=>n+m.getTotalIndices()/3,0),
  sockets:{drive:ship.metadata.driveSockets,brake:ship.metadata.brakeSockets,banks:ship.metadata.maneuverBanks},freightMeshes:ship.metadata.freightMeshes.length};
const views={
  // Front-left, slightly above, perspective: the reference picture's angle.
  reference:{pos:[-70,62,60],target:[10,-7,4],fov:.8},
  'front-quarter':{pos:[66,38,88],target:[0,-3,3],fov:.8},
  side:{pos:[-180,0,5],target:[0,0,5],ortho:58},
  top:{pos:[0,180,5.01],target:[0,0,5],ortho:58},
  behind:{pos:[-43,33,-103],target:[0,-2,0],fov:.8},
  front:{pos:[0,8,160],target:[0,-3,0],ortho:30},
  // Close-up of the bow disc and wedge pylon from above and in front.
  bow:{pos:[-20,24,70],target:[0,-5,36],fov:.8},
  // Port profile of the forward half: pylon outline, disc height against the spine, pod sections.
  // A few degrees below level so the pods' lower faces show under their upper decks.
  'side-bow':{pos:[-180,-30,22],target:[0,-3,22],ortho:22},
  // Level view straight down the spine from ahead, close in, for the pod cross-sections.
  'front-level':{pos:[0,-4,160],target:[0,-4,0],ortho:17},
};
engine.resize();
window.review=async(name,cull=true)=>{
  const v=views[name];
  for(const m of scene.materials)m.backFaceCulling=cull;
  camera.mode=v.ortho?FreeCamera.ORTHOGRAPHIC_CAMERA:FreeCamera.PERSPECTIVE_CAMERA;
  if(v.ortho){const a=canvas.width/canvas.height;camera.orthoTop=v.ortho;camera.orthoBottom=-v.ortho;camera.orthoLeft=-v.ortho*a;camera.orthoRight=v.ortho*a;}
  else camera.fov=v.fov;
  camera.position.set(...v.pos);
  if(name==='top')camera.upVector=new Vector3(0,0,1);else camera.upVector=new Vector3(0,1,0);
  camera.setTarget(new Vector3(...v.target));
  await scene.whenReadyAsync();
  for(let i=0;i<3;i++){scene.render();await new Promise(r=>requestAnimationFrame(r));}
  return true;
};
// Pixels that change when back-face culling is turned off: an inside-out shell shows its far wall.
window.cullDiff=async(name)=>{
  const read=async cull=>{await window.review(name,cull);scene.render();return await engine.readPixels(0,0,canvas.width,canvas.height);};
  const a=await read(true),c=await read(false);let diff=0;
  for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-c[i])+Math.abs(a[i+1]-c[i+1])+Math.abs(a[i+2]-c[i+2])>24)diff++;
  for(const m of scene.materials)m.backFaceCulling=true;
  return diff;
};
// Same check one material at a time, to name the shell that is inside out.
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

// Build with the pinned Linux Node (node_modules holds Linux binaries for Vite/Rollup).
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
writeFileSync(join(dist, 'compare.html'), `<!doctype html><html><body style="margin:0;background:#000;display:flex;gap:6px;font:14px system-ui;color:#ccd">
<figure style="margin:0"><img src="reference${reference ? extname(reference) : ''}" style="height:600px;display:block"><figcaption>Reference</figcaption></figure>
<figure style="margin:0"><img src="render-reference.png" style="height:600px;display:block"><figcaption>Caravan model (original procedural geometry)</figcaption></figure></body></html>`);

const types = {'.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.css': 'text/css'};
const server = createServer((req, res) => {
  const file = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[extname(file)] ?? 'application/octet-stream'}); res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/';
const page = await launchEdge({name: 'caravan-review', outDir: out, width: 960, height: 640});
const checks = createChecks();
try {
  await page.goto(base + 'index.html');
  checks.check('stage loaded', await page.waitFor('window.ready===true', 60000), page.errors[0]);
  const stats = await page.js('window.modelStats');
  writeFileSync(join(out, 'model-stats.json'), JSON.stringify(stats, null, 2) + '\n');
  console.log('dimensions', stats.dimensions.map((n) => n.toFixed(1)).join(' x '), 'triangles', stats.triangles);
  for (const view of ['reference', 'front-quarter', 'side', 'top', 'behind', 'front', 'bow', 'side-bow', 'front-level']) {
    await page.js(`window.review(${JSON.stringify(view)})`); await page.shot(view);
  }
  await page.goto(base + 'index.html?noaa'); await new Promise((r) => setTimeout(r, 1500)); await page.waitFor('window.ready===true', 60000);
  const diffs = {};
  for (const view of ['reference', 'behind', 'side', 'front']) diffs[view] = await page.js(`window.cullDiff(${JSON.stringify(view)})`);
  console.log('culled vs double-sided pixel differences', diffs);
  if (Object.values(diffs).some((n) => n >= 40)) console.log('by material', ...await Promise.all(Object.entries(diffs).filter(([, n]) => n >= 40).map(([view]) => page.js(`window.cullByMaterial(${JSON.stringify(view)})`))));
  checks.check('culled and double-sided renders match', Object.values(diffs).every((n) => n < 40), JSON.stringify(diffs));
  if (reference) {
    copyFileSync(join(out, 'reference.png'), join(dist, 'render-reference.png'));
    await page.setViewport(1500, 640); await page.goto(base + 'compare.html'); await new Promise((r) => setTimeout(r, 800));
    await page.shot('side-by-side');
  }
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} finally {
  server.close();
}
await checks.finish(page, 'results.json');
