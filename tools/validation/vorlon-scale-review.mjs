// Scale comparison for the Vorlon planet-killer: the planet-killer, the Babylon 5 station model (at its game scale), the
// Vorlon transport, the White Star and the Vorlon fighter in one orthographic side view, plus a close crop of the small ships.
// Windows Node driver (same pipeline as vorlon-model-review.mjs): Vite build under WSL Linux Node, headless Edge (muted).
//   node tools/validation/vorlon-scale-review.mjs [--out .tmp/vorlon-review/scale]
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge, createChecks} from './lib/edge.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const out = resolve(root, arg('--out', '.tmp/vorlon-review/scale'));
const stage = join(root, '.tmp', 'vorlon-scale-stage');
mkdirSync(stage, {recursive: true}); mkdirSync(out, {recursive: true});
writeFileSync(join(stage, 'index.html'), `<!doctype html><html><style>
body{margin:0;background:#05060b}canvas{display:block;width:1600px;height:700px}</style>
<canvas width="1600" height="700"></canvas><script type="module" src="./stage.js"></script></html>`);
writeFileSync(join(stage, 'stage.js'), `
import {Engine} from '@babylonjs/core/Engines/engine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {createVorlonFighter,createVorlonTransport,createVorlonPlanetKiller} from '../../apps/client/vorlon-ships.js';
import {createWhiteStar} from '../../apps/client/white-star.js';
import {buildBabylonStation} from '../../apps/client/station.js';
import {createStationFinishes} from '../../apps/client/surface-finishes.js';
import {babylonScale} from '../../packages/sim/station-bodies.mjs';
const canvas=document.querySelector('canvas');
const engine=new Engine(canvas,true,{preserveDrawingBuffer:true,adaptToDeviceRatio:false});
const scene=new Scene(engine);scene.clearColor=new Color4(.02,.025,.05,1);
const camera=new FreeCamera('scale',new Vector3(-30000,0,0),scene);camera.minZ=10;camera.maxZ=80000;
camera.mode=FreeCamera.ORTHOGRAPHIC_CAMERA;
const fill=new HemisphericLight('fill',new Vector3(0,1,0),scene);fill.intensity=.6;fill.groundColor=new Color3(.18,.2,.26);
const key=new DirectionalLight('key',new Vector3(.6,-.6,-.4),scene);key.intensity=1.2;
const mat=(name,diffuse,emissive='#000000')=>{const m=new StandardMaterial(name,scene);m.diffuseColor=Color3.FromHexString(diffuse);m.emissiveColor=Color3.FromHexString(emissive);return m;};
const place=(node,z,y=0)=>{node.position.set(0,y,z);return node;};
const killer=place(createVorlonPlanetKiller(scene,'planet-killer'),0);
const stationRoot=new TransformNode('station',scene);buildBabylonStation(scene,stationRoot,mat,createStationFinishes(scene,mat));
stationRoot.scaling.setAll(babylonScale);
const sb=()=>stationRoot.getHierarchyBoundingVectors(true);
let b=sb();stationRoot.position.set(0,-(b.min.y+b.max.y)/2,6200-b.min.z);
const transport=place(createVorlonTransport(scene,'transport'),9600);
const white=place(createWhiteStar(scene,'White Star'),9600,120);
const fighter=place(createVorlonFighter(scene,'fighter'),9600,-110);
const size=n=>{const v=n.getHierarchyBoundingVectors(true);return v.max.subtract(v.min).asArray().map(x=>Math.round(x));};
window.sizes={planetKiller:size(killer),babylon5:size(stationRoot),transport:size(transport),whiteStar:size(white),fighter:size(fighter)};
window.frame=async(cz,half)=>{
  const a=canvas.width/canvas.height;camera.orthoTop=half/a;camera.orthoBottom=-half/a;camera.orthoLeft=-half;camera.orthoRight=half;
  camera.position.set(-30000,0,cz);camera.setTarget(new Vector3(0,0,cz));
  await scene.whenReadyAsync();for(let i=0;i<3;i++){scene.render();await new Promise(r=>requestAnimationFrame(r));}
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
const types = {'.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png'};
const server = createServer((req, res) => {
  const file = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[extname(file)] ?? 'application/octet-stream'}); res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const page = await launchEdge({name: 'vorlon-scale', outDir: out, width: 1600, height: 700});
const checks = createChecks();
try {
  await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
  checks.check('stage loaded', await page.waitFor('window.ready===true', 90000), page.errors[0]);
  const sizes = await page.js('window.sizes');
  writeFileSync(join(out, 'sizes.json'), JSON.stringify(sizes, null, 2) + '\n');
  console.log('sizes (x, y, z metres)', JSON.stringify(sizes));
  await page.js('window.frame(3300,6800)'); await page.shot('scale-all');
  await page.js('window.frame(8600,1400)'); await page.shot('scale-station-and-ships');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} finally { server.close(); }
await checks.finish(page, 'results.json');
