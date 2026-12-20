// Edge check for the Gantry maintenance tender on Babylon 5 (apps/client/station.js). Builds the real station with the
// scene's own scaling (x12) in a small Vite stage, steps animate() through time and captures frames.
//   node tools/validation/station-tender-edge.mjs [outDir]        (Windows Node; the stage build runs under WSL Linux Node)
// Writes close-01..03 (camera follows the tender at three work stops), move-01..08 (wide follow camera, 7 s apart) and trail.json.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge} from './lib/edge.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = resolve(process.argv[2] ?? join(root, '.tmp', 'station-tender'));
mkdirSync(outDir, {recursive: true});
const stage = join(root, '.tmp', 'station-tender-stage');
mkdirSync(stage, {recursive: true});
writeFileSync(join(stage, 'index.html'), '<!doctype html><body style="margin:0;overflow:hidden"><canvas width="1280" height="720" style="display:block"></canvas><script type="module" src="./render.js"></script>');
writeFileSync(join(stage, 'render.js'), `
  import {Engine} from '@babylonjs/core/Engines/engine.js';
  import {Scene} from '@babylonjs/core/scene.js';
  import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
  import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
  import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
  import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
  import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
  import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
  import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
  import {buildBabylonStation} from '../../apps/client/station.js';
  import {babylonScale} from '../../packages/sim/station-bodies.mjs';
  const canvas=document.querySelector('canvas');
  const engine=new Engine(canvas,true,{preserveDrawingBuffer:true,adaptToDeviceRatio:false});
  engine.setSize(1280,720);
  const scene=new Scene(engine);scene.clearColor=new Color4(.01,.015,.03,1);
  const camera=new FreeCamera('cam',Vector3.Zero(),scene);camera.minZ=1;camera.maxZ=20000;camera.fov=.7;
  const hemi=new HemisphericLight('h',new Vector3(.2,1,.3),scene);hemi.intensity=.7;hemi.groundColor=new Color3(.15,.2,.3);
  const sun=new DirectionalLight('s',new Vector3(-.5,-.4,.6),scene);sun.intensity=1.4;
  const color=h=>Color3.FromHexString(h);
  const material=(name,diffuse,emissive='#000000',specular='#28323d')=>{const m=new StandardMaterial(name,scene);m.diffuseColor=color(diffuse);m.emissiveColor=color(emissive);m.specularColor=color(specular);return m;};
  const stationRoot=new TransformNode('station',scene);stationRoot.scaling.setAll(babylonScale);
  const drum=buildBabylonStation(scene,stationRoot,material,null);
  const tender=scene.getTransformNodeByName('B5 maintenance tender');
  window.info=()=>({tender:!!tender,pickable:scene.meshes.filter(m=>m.isPickable&&m.isDescendantOf(tender)).length,meshes:scene.meshes.length});
  // mode 'follow': camera close beside the tender; 'wide': camera 3x farther, still on the tender, with the station behind.
  window.frame=async(t,mode)=>{
    drum.metadata.animate(t);
    stationRoot.computeWorldMatrix(true);tender.computeWorldMatrix(true);
    const p=tender.getAbsolutePosition(),pose=tender.position;
    if(mode==='follow')camera.position.copyFrom(p.add(new Vector3(55,25,-62)));
    else camera.position.copyFrom(p.add(new Vector3(180,90,-230)));
    camera.setTarget(p);camera.fov=.7;
    for(let i=0;i<3;i++){scene.render();await new Promise(r=>requestAnimationFrame(r));}
    await scene.whenReadyAsync();scene.render();
    return {t,pos:[pose.x,pose.y,pose.z].map(n=>Number(n.toFixed(2))),rot:[tender.rotation.x,tender.rotation.y].map(n=>Number(n.toFixed(2)))};
  };
  window.ready=true;
`);
const nvm = readFileSync(join(root, '.nvmrc'), 'utf8').trim();
const wsl = (p) => resolve(p).replace(/^([A-Za-z]):/, (_, d) => '/mnt/' + d.toLowerCase()).replace(/\\/g, '/');
const dist = join(stage, 'dist');
const code = await new Promise((done) => spawn('wsl.exe', ['--distribution', 'Ubuntu-24.04', '--cd', wsl(root), '--exec', `./.toolchain/node-v${nvm}-linux-x64/bin/node`,
  'node_modules/vite/bin/vite.js', 'build', wsl(stage), '--outDir', wsl(dist), '--emptyOutDir', '--logLevel', 'error'], {stdio: 'inherit'}).once('exit', done));
if (code !== 0) throw new Error('Stage build failed: ' + code);
const types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css'};
const server = createServer((req, res) => {
  const file = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[extname(file)] ?? 'application/octet-stream'}); res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const page = await launchEdge({name: 'station-tender', outDir, width: 1280, height: 720});
try {
  await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
  assert.ok(await page.waitFor('window.ready===true', 90000), 'stage did not load: ' + page.errors[0]);
  const info = await page.js('window.info()');
  console.log('info', JSON.stringify(info));
  assert.equal(info.tender, true);
  assert.equal(info.pickable, 0, 'tender meshes must not be pickable');
  const trail = [];
  const shot = async (name, t, mode) => { trail.push({name, ...(await page.js(`window.frame(${t},${JSON.stringify(mode)})`))}); await page.shot(name); };
  for (const [i, t] of [8, 40, 85].entries()) await shot('close-0' + (i + 1), t, 'follow');
  for (let i = 0; i < 8; i++) await shot('move-0' + (i + 1), 2 + i * 7, 'wide');
  for (let t = 0; t < 400; t += 5) { const r = await page.js(`window.frame(${t},'wide')`); trail.push({name: 'trail', ...r}); }
  writeFileSync(join(outDir, 'trail.json'), JSON.stringify(trail));
  assert.deepEqual(page.errors, []);
} finally {
  server.close(); await page.close();
}
