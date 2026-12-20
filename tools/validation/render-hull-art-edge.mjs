// Render player hulls with Edge CDP: writes apps/client/shipyard-art/<hull>.webp
// (catalog three-quarter view) and apps/client/mount-art/<hull>.webp plus its frames.json entry (plan view).
// Same meshes, finishes, mounts, camera and lights as the Playwright script; builds under WSL Linux Node.
//   node tools/validation/render-hull-art-edge.mjs --hull=caravan
//   node tools/validation/render-hull-art-edge.mjs --hull=all --catalog-only   (every player hull, shipyard-art only)
//   --hull accepts a comma list; --catalog-only skips the mount-art plan view and frames.json.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {launchEdge} from './lib/edge.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const hullId = process.argv.find((a) => a.startsWith('--hull='))?.slice(7);
if (!hullId) throw new Error('Pass --hull=<id>');
const {flightLoadouts, shipSales, retrofitOptions} = await import(pathToFileURL(join(root, 'packages/sim/flight-content.mjs')));
const hulls = new Map();
for (const fit of flightLoadouts) if (!hulls.has(fit.hullId)) hulls.set(fit.hullId, fit.id);
for (const sale of shipSales) hulls.set(sale.hullId, sale.loadoutId);
const catalogOnly = process.argv.includes('--catalog-only');
const hullIds = hullId === 'all' ? [...hulls.keys()] : hullId.split(',');
for (const id of hullIds) if (!hulls.has(id)) throw new Error('No player loadout for ' + id);
const scratch = join(root, '.tmp', 'hull-art');
const stage = join(scratch, 'stage');
mkdirSync(stage, {recursive: true});
writeFileSync(join(stage, 'index.html'), '<!doctype html><canvas width="720" height="720"></canvas><script type="module" src="./render.js"></script>');
writeFileSync(join(stage, 'render.js'), `
  import {Engine} from '@babylonjs/core/Engines/engine.js';
  import {Scene} from '@babylonjs/core/scene.js';
  import {Camera} from '@babylonjs/core/Cameras/camera.js';
  import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
  import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
  import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
  import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
  import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
  import {createShuttleFactory} from '../../../apps/client/shuttle.js';
  import {createShipEffects} from '../../../apps/client/ship-effects.js';
  const canvas=document.querySelector('canvas');
  const engine=new Engine(canvas,true,{alpha:true,preserveDrawingBuffer:true,adaptToDeviceRatio:false});
  const scene=new Scene(engine);scene.clearColor=new Color4(0,0,0,0);
  const camera=new FreeCamera('catalog camera',Vector3.Zero(),scene);camera.mode=Camera.ORTHOGRAPHIC_CAMERA;camera.minZ=.1;
  const lighting=new HemisphericLight('hangar bounce',new Vector3(.1,1,.5),scene);lighting.intensity=1.03;lighting.groundColor=new Color3(.21,.34,.43);
  const key=new DirectionalLight('overhead',new Vector3(-.45,-.72,-.3),scene);key.intensity=1.42;key.diffuse=new Color3(1,.92,.81);
  const rim=new DirectionalLight('rim',new Vector3(.65,-.14,.65),scene);rim.intensity=.54;rim.diffuse=new Color3(.6,.81,1);
  const hull=createShuttleFactory(scene),mount=createShipEffects(scene);
  const direction=new Vector3(1.05,.61,1.4).normalize();
  const right=Vector3.Cross(Vector3.Up(),direction).normalize(),up=Vector3.Cross(direction,right).normalize();
  engine.runRenderLoop(()=>scene.render());
  window.renderHull=async(hullId,loadoutId,plan,mounts)=>{
    const height=plan?720:400;engine.setSize(720,height);
    const root=hull(hullId,hullId);
    const {min,max}=root.getHierarchyBoundingVectors();
    const center=min.add(max).scale(.5),half=max.subtract(min).scale(.5);
    const projected=axis=>Math.abs(axis.x)*half.x+Math.abs(axis.y)*half.y+Math.abs(axis.z)*half.z;
    const aspect=720/height;
    const mountRadius=Math.max(0,...mounts.map(([x,,z])=>Math.max(Math.abs(x-center.x),Math.abs(z-center.z))));
    const top=plan?Math.max(1.14*Math.max(half.z,half.x),mountRadius*1.04):1.12*Math.max(projected(up),projected(right)/aspect);
    camera.maxZ=Math.max(10000,half.length()*8);
    camera.rotationQuaternion=null;
    if(plan){camera.position.copyFrom(center.add(new Vector3(0,half.length()*4,0)));camera.rotationQuaternion=Quaternion.RotationAxis(Vector3.Right(),Math.PI/2);}
    else{camera.position.copyFrom(center.add(direction.scale(half.length()*4)));camera.setTarget(center);}
    camera.orthoTop=top;camera.orthoBottom=-top;camera.orthoLeft=-top*aspect;camera.orthoRight=top*aspect;
    if(!plan)mount(root,hullId,loadoutId);
    await scene.whenReadyAsync();
    for(let i=0;i<3;i++)await new Promise(done=>scene.onAfterRenderObservable.addOnce(done));
    const pixels=canvas.toDataURL('image/webp',.92);
    root.dispose();
    return {pixels,frame:[center.x,center.z,top,half.x,half.z].map(n=>Number(n.toFixed(4)))};
  };
  window.ready=true;
`);
const nvm = readFileSync(join(root, '.nvmrc'), 'utf8').trim();
const wsl = (p) => resolve(p).replace(/^([A-Za-z]):/, (_, d) => '/mnt/' + d.toLowerCase()).replace(/\\/g, '/');
const dist = join(stage, 'dist');
const code = await new Promise((done) => spawn('wsl.exe', ['--distribution', 'Ubuntu-24.04', '--cd', wsl(root), '--exec', `./.toolchain/node-v${nvm}-linux-x64/bin/node`,
  'node_modules/vite/bin/vite.js', 'build', wsl(stage), '--outDir', wsl(dist), '--emptyOutDir', '--logLevel', 'error'], {stdio: 'inherit'}).once('exit', done));
if (code !== 0) throw new Error('Stage build failed: ' + code);
const types = {'.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.css': 'text/css'};
const server = createServer((req, res) => {
  const file = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[extname(file)] ?? 'application/octet-stream'}); res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
let page;
try {
  page = await launchEdge({name: 'hull-art', outDir: scratch, width: 1280, height: 720});
  await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
  assert.ok(await page.waitFor('window.ready===true', 60000), 'stage did not load: ' + page.errors[0]);
  for (const hullId of hullIds) for (const plan of catalogOnly ? [false] : [false, true]) {
    const loadoutId = hulls.get(hullId);
    const fit = flightLoadouts.find((candidate) => candidate.id === loadoutId);
    const mounts = [...fit.hull.mounts, ...retrofitOptions(hullId)].flatMap(({offset}) => offset ? [offset] : []);
    const {pixels, frame} = await page.js(`window.renderHull(...${JSON.stringify([hullId, loadoutId, plan, mounts])})`);
    assert.match(pixels, /^data:image\/webp;base64,/);
    const bytes = Buffer.from(pixels.split(',')[1], 'base64');
    assert.ok(bytes.length > 2000, hullId + ' produced a blank render');
    const directory = join(root, 'apps/client', plan ? 'mount-art' : 'shipyard-art');
    writeFileSync(join(directory, hullId + '.webp'), bytes);
    // A copy in .tmp for review.
    writeFileSync(join(scratch, hullId + (plan ? '-plan' : '-catalog') + '.webp'), bytes);
    if (plan) {
      const framesFile = join(directory, 'frames.json'), frames = JSON.parse(readFileSync(framesFile, 'utf8'));
      frames[hullId] = frame;
      const text = JSON.stringify(frames, null, 2) + '\n';
      writeFileSync(framesFile, readFileSync(framesFile, 'utf8').includes('\r\n') ? text.replace(/\n/g, '\r\n') : text);
    }
    console.log('Rendered', hullId, plan ? 'plan' : 'catalog', bytes.length, 'bytes');
  }
  assert.deepEqual(page.errors, []);
} finally {
  await page?.close();
  await new Promise((done) => server.close(done));
}
