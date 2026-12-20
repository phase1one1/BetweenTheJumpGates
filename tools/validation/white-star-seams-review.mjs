// Isolated render of the White Star model (apps/client/white-star.js) for art review.
// Windows Node driver: writes a stage page, builds it with Vite under the pinned Linux Node in WSL, serves the
// build on 127.0.0.1 and captures views with headless Edge (tools/validation/lib/edge.mjs). Never touches a host.
//   node tools/validation/white-star-seams-review.mjs [--out .tmp/white-star-seams] [--reference <image>]
// Writes <out>/<view>.png, <out>/side-by-side.png (when --reference is given) and <out>/model-stats.json.
import {spawn} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge, createChecks} from './lib/edge.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const out = resolve(root, arg('--out', '.tmp/white-star-seams'));
const reference = arg('--reference');
const stage = join(root, '.tmp', 'white-star-seams-stage');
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
import {createWhiteStar} from '../../apps/client/white-star.js';
const canvas=document.querySelector('canvas');
// ?noaa: no multisampling, so silhouette pixels cannot pick up back-face samples in the culling comparison.
const engine=new Engine(canvas,!location.search.includes('noaa'),{preserveDrawingBuffer:true,adaptToDeviceRatio:false});
const scene=new Scene(engine);scene.clearColor=new Color4(.02,.025,.05,1);
const camera=new FreeCamera('review',new Vector3(0,0,-100),scene);camera.minZ=.5;camera.maxZ=2000;
const fill=new HemisphericLight('fill',new Vector3(0,1,0),scene);fill.intensity=.55;fill.groundColor=new Color3(.18,.2,.26);
const key=new DirectionalLight('key',new Vector3(.45,-.75,-.4),scene);key.intensity=1.25;key.diffuse=new Color3(1,.96,.9);
const rim=new DirectionalLight('rim',new Vector3(-.5,-.1,.6),scene);rim.intensity=.35;rim.diffuse=new Color3(.6,.72,1);
const ship=createWhiteStar(scene,'White Star review');
const b=ship.getHierarchyBoundingVectors(true);
window.modelStats={dimensions:b.max.subtract(b.min).asArray(),min:b.min.asArray(),max:b.max.asArray(),
  meshes:ship.getChildMeshes().length,vertices:ship.getChildMeshes().reduce((n,m)=>n+m.getTotalVertices(),0),
  triangles:ship.getChildMeshes().reduce((n,m)=>n+m.getTotalIndices()/3,0),
  sockets:{drive:ship.metadata.driveSockets,brake:ship.metadata.brakeSockets,banks:ship.metadata.maneuverBanks}};
const views={
  behind:{pos:[0,6,-110],target:[0,1,-8],fov:.2},
  'behind-high':{pos:[22,22,-90],target:[0,1,-8],fov:.22},
  'behind-close':{pos:[9,5,-40],target:[1.5,1,-8],fov:.6},
  top:{pos:[0,180,.01],target:[0,0,-4],ortho:18},
  'top-centre':{pos:[0,180,-6],target:[0,0,-6.01],ortho:6},
  'behind-centre':{pos:[0,5,-60],target:[0,1,-8],fov:.07},
  quarter:{pos:[-60,28,-70],target:[0,0,-6],fov:.4},
  below:{pos:[30,-45,-70],target:[0,0,-6],fov:.3},
  'below-behind':{pos:[0,-25,-100],target:[0,0,-8],fov:.7},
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
<figure style="margin:0"><img src="render-reference.png" style="height:600px;display:block"><figcaption>White Star</figcaption></figure></body></html>`);

const types = {'.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.css': 'text/css'};
const server = createServer((req, res) => {
  const file = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[extname(file)] ?? 'application/octet-stream'}); res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/';
const page = await launchEdge({name: 'white-star-seams', outDir: out, width: 960, height: 640});
const checks = createChecks();
try {
  await page.goto(base + 'index.html');
  checks.check('stage loaded', await page.waitFor('window.ready===true', 60000), page.errors[0]);
  const stats = await page.js('window.modelStats');
  writeFileSync(join(out, 'model-stats.json'), JSON.stringify(stats, null, 2) + '\n');
  console.log('dimensions', stats.dimensions.map((n) => n.toFixed(1)).join(' x '), 'triangles', stats.triangles);
  for (const view of ['behind', 'behind-high', 'behind-close', 'top', 'top-centre', 'behind-centre', 'quarter', 'below', 'below-behind']) {
    await page.js(`window.review(${JSON.stringify(view)})`); await page.shot(view);
  }
  await page.goto(base + 'index.html?noaa'); await new Promise((r) => setTimeout(r, 1500)); await page.waitFor('window.ready===true', 60000);
  const diffs = {};
  for (const view of ['behind', 'behind-high', 'below']) diffs[view] = await page.js(`window.cullDiff(${JSON.stringify(view)})`);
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
