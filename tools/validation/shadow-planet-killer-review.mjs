// Isolated render of the Shadow planet-killer (apps/client/shadow-planet-killer.js) for art review, after
// caravan-model-review.mjs. Builds a stage page with Vite under the pinned Linux Node in WSL, serves it on 127.0.0.1
// (port 4400 by default) and captures views with headless Edge. Never touches a game host.
//   node tools/validation/shadow-planet-killer-review.mjs [--out .tmp/spk/round1] [--port 4400] [--refs .tmp/spk/ref]
// Every whole-ship view frames the hull's bounding sphere, so the camera always sits outside the hull.
import {spawn} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge, createChecks} from './lib/edge.mjs';
import {planetKillerScale} from '../../packages/sim/shadow-planet-killer.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const out = resolve(root, arg('--out', '.tmp/spk/review'));
const refs = resolve(root, arg('--refs', '.tmp/spk/ref'));
const port = Number(arg('--port', 4400));
const stage = join(root, '.tmp', 'spk-review-stage');
mkdirSync(stage, {recursive: true}); mkdirSync(out, {recursive: true});
writeFileSync(join(stage, 'index.html'), `<!doctype html><html><style>
body{margin:0;background:#020306}canvas{display:block;width:960px;height:640px}</style>
<canvas width="960" height="640"></canvas><script type="module" src="./stage.js"></script></html>`);
writeFileSync(join(stage, 'stage.js'), `
import {Engine} from '@babylonjs/core/Engines/engine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {createShadowPlanetKiller,releaseBombSwarm} from '../../apps/client/shadow-planet-killer.js';
import {createFleetHull} from '../../apps/client/fleet-hulls.js';
import {createWhiteStar} from '../../apps/client/white-star.js';
import {buildBabylonStation} from '../../apps/client/station.js';
import {createStationFinishes} from '../../apps/client/surface-finishes.js';
import {babylonScale} from '../../packages/sim/station-bodies.mjs';
import {planetKillerControl,planetKillerHub,planetKillerScale,planetKillerSpines} from '../../packages/sim/shadow-planet-killer.mjs';
const canvas=document.querySelector('canvas');
const engine=new Engine(canvas,true,{preserveDrawingBuffer:true,adaptToDeviceRatio:false});
const scene=new Scene(engine);scene.clearColor=new Color4(.008,.01,.02,1);
const camera=new FreeCamera('review',new Vector3(0,0,-100),scene);camera.minZ=2;camera.maxZ=60000;
const fill=new HemisphericLight('fill',new Vector3(0,1,0),scene);fill.intensity=.75;fill.groundColor=new Color3(.12,.12,.2);
const key=new DirectionalLight('key',new Vector3(.45,-.6,-.55),scene);key.intensity=1.3;key.diffuse=new Color3(1,.96,.92);
const rim=new DirectionalLight('rim',new Vector3(-.5,.2,.7),scene);rim.intensity=.6;rim.diffuse=new Color3(.62,.55,1);
const ship=createFleetHull(scene,'shadow-planet-killer','Shadow planet-killer');
const box=ship.getHierarchyBoundingVectors(true);
const center=box.min.add(box.max).scale(.5),radius=box.max.subtract(box.min).length()/2;
const stats={dimensions:box.max.subtract(box.min).asArray().map(n=>Math.round(n)),min:box.min.asArray(),max:box.max.asArray(),radius,
  meshes:ship.getChildMeshes().length,vertices:ship.getChildMeshes().reduce((n,m)=>n+m.getTotalVertices(),0),
  triangles:ship.getChildMeshes().reduce((n,m)=>n+m.getTotalIndices()/3,0),spines:planetKillerSpines.length,
  junctions:planetKillerSpines.reduce((n,s)=>n+s.junctions.length,0),pods:planetKillerSpines.reduce((n,s)=>n+2*s.pods.length,0)};
// Comparison hulls, hidden until the scale view.
const extras=new TransformNode('comparison',scene);
const mat=(name,diffuse,emissive='#000000')=>{const m=new StandardMaterial(name,scene);m.diffuseColor=Color3.FromHexString(diffuse);m.emissiveColor=Color3.FromHexString(emissive);m.specularColor=Color3.FromHexString('#111822');return m;};
const station=new TransformNode('Babylon 5',scene);buildBabylonStation(scene,station,mat,createStationFinishes(scene,mat));
station.scaling.setAll(babylonScale);station.parent=extras;
const whiteStar=createWhiteStar(scene,'White Star');whiteStar.parent=extras;
const crab=createFleetHull(scene,'shadow-vessel','Shadow vessel');crab.parent=extras;
extras.setEnabled(false);
const sb=station.getHierarchyBoundingVectors(true);stats.babylon5=sb.max.subtract(sb.min).asArray().map(n=>Math.round(n));
const wb=whiteStar.getHierarchyBoundingVectors(true);stats.whiteStar=wb.max.subtract(wb.min).asArray().map(n=>Math.round(+n.toFixed(1)));
const cb=crab.getHierarchyBoundingVectors(true);stats.shadowVessel=cb.max.subtract(cb.min).asArray().map(n=>Math.round(n));
stats.badTextures=scene.materials.filter(m=>m.diffuseTexture&&typeof m.diffuseTexture.isReadyOrNotBlocking!=='function').map(m=>m.name+':'+typeof m.diffuseTexture+':'+(m.diffuseTexture?.constructor?.name));
window.modelStats=stats;
let swarm=null;
// Frame the whole hull: the camera sits on a sphere enclosing every vertex, so it can never be inside the hull.
const whole=(dir,fov=.7,margin=.8)=>{const d=new Vector3(...dir).normalize();return {pos:center.add(d.scale(Math.max(radius*1.05,radius*margin/Math.sin(fov/2)))).asArray(),target:center.asArray(),fov};};
const ctl=planetKillerControl.at,K=planetKillerScale;
const spine=planetKillerSpines.find(s=>s.phi===80&&s.side===1),j=spine.junctions[0].at,p=spine.pods[4].at;
const views={
  front:whole([0,.02,1]),
  'three-quarter':whole([.75,.45,.9]),
  side:whole([1,.05,0]),
  rear:whole([0,.08,-1]),
  top:whole([0.001,1,-.02]),
  // Close views matched to the canon tactical frames.
  junction:{pos:[j[0]-90*K,j[1]+60*K,j[2]+640*K],target:j,fov:.7},
  control:{pos:[ctl[0]+520*K,ctl[1]+200*K,ctl[2]+330*K],target:[ctl[0],ctl[1]+20*K,ctl[2]+140*K],fov:.7},
  pods:{pos:[p[0]-260*K,p[1]+120*K,p[2]+170*K],target:[p[0]+120*K,p[1],p[2]+10*K],fov:.8},
  // The canon scan crops the hub and the inner half of the spines, seen almost face on.
  'front-close':{pos:[-120*K,160*K,2300*K],target:[0,40*K,0],fov:.7},
  mouth:{pos:[center.x+300*K,center.y+500*K,center.z+1500*K],target:[0,0,100*K],fov:.8},
  swarm:{pos:[center.x+4200*K,center.y+1600*K,center.z+2600*K],target:[0,0,1600*K],fov:.8},
};
engine.resize();
window.review=async(name,opts={})=>{
  const v=opts.view??views[name];
  extras.setEnabled(name.startsWith('scale'));
  if(name==='scale'){
    // Babylon 5 (length laid across the frame) beside the planet-killer, both in flight metres.
    station.rotation.y=Math.PI/2;station.position.set(box.min.x-1700,0,0);
  }
  if(name==='scale-close'){
    // A White Star and the Shadow battlecrab off the hub's mouth.
    const h=planetKillerHub.at(-5);
    whiteStar.position.set(-420*K,-60*K,h[0]+160*K);whiteStar.rotation.y=Math.PI*.8;
    crab.position.set(-170*K,-260*K,h[0]+120*K);crab.rotation.y=Math.PI*.85;
  }
  if(swarm){swarm.dispose();swarm=null;}
  if(name==='swarm'){swarm=releaseBombSwarm(scene,ship);swarm.seek(opts.time??9);}
  camera.fov=v.fov;camera.position.set(...v.pos);camera.upVector=name==='top'?new Vector3(0,0,1):new Vector3(0,1,0);
  camera.setTarget(new Vector3(...v.target));
  const ready=await Promise.race([scene.whenReadyAsync().then(()=>true),new Promise(r=>setTimeout(()=>r(false),20000))]);
  for(let i=0;i<3;i++){scene.render();await new Promise(r=>requestAnimationFrame(r));}
  return ready||'not ready: '+scene.meshes.filter(m=>!m.isReady(true)).map(m=>m.name).join(', ');
};
window.views=views;window.center=center.asArray();window.radius=radius;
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
// Canon frames from the Babylon 5 wiki (see the README in docs/reviews/evidence/shadow-planet-killer).
const pairs = [['front-close', 'Deathcloud-03.png', 'Canon: structural centrepiece (A Call to Arms tactical scan)'],
  ['junction', 'Deathcloud-02.png', 'Canon: lattice junction with drill missiles'],
  ['control', 'Deathcloud-06.png', 'Canon: control junction short-range beams'],
  ['pods', 'Deathcloud-04.png', 'Canon: superstructure with missile rows']];
for (const [, file] of pairs) if (existsSync(join(refs, file))) copyFileSync(join(refs, file), join(dist, file));
const types = {'.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.css': 'text/css'};
const server = createServer((req, res) => {
  const file = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[extname(file)] ?? 'application/octet-stream'}); res.end(readFileSync(file));
});
await new Promise((r) => server.listen(port, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + port + '/';
const page = await launchEdge({name: 'spk-review', outDir: out, width: 960, height: 640});
const checks = createChecks();
try {
  await page.goto(base + 'index.html');
  checks.check('stage loaded', await page.waitFor('window.ready===true', 90000), page.errors[0]);
  const stats = await page.js('window.modelStats');
  writeFileSync(join(out, 'model-stats.json'), JSON.stringify(stats, null, 2) + '\n');
  console.log(JSON.stringify(stats));
  if (stats.badTextures.length) throw new Error('bad textures ' + stats.badTextures.join(', '));
  for (const view of ['front', 'front-close', 'three-quarter', 'side', 'rear', 'top', 'junction', 'control', 'pods', 'mouth', 'swarm', 'scale', 'scale-close']) {
    if (view === 'scale') {
      const s = stats, left = -s.dimensions[0] / 2 - 1700 - s.babylon5[2] / 2, right = s.dimensions[0] / 2, mid = (left + right) / 2, span = right - left;
      await page.js(`window.review('scale',{view:{pos:[${mid},${span * .18},${span * 1.0}],target:[${mid},0,0],fov:.75}})`);
    } else if (view === 'scale-close') {
      const K = planetKillerScale;
      await page.js(`window.review('scale-close',{view:{pos:[${-230 * K},${120 * K},${900 * K}],target:[${-260 * K},${-120 * K},${250 * K}],fov:.75}})`);
    } else {
      const ready = await page.js(`window.review(${JSON.stringify(view)})`);
      if (ready !== true) console.log(view, ready);
    }
    await page.shot(view);
  }
  for (const [view, file] of pairs) copyFileSync(join(out, view + '.png'), join(dist, 'render-' + view + '.png'));
  writeFileSync(join(dist, 'compare.html'), `<!doctype html><html><body style="margin:0;background:#000;color:#ccd;font:13px system-ui">
${pairs.map(([view, file, caption]) => `<div style="display:flex;gap:6px;margin-bottom:6px">
<figure style="margin:0"><img src="${file}" style="height:330px;width:500px;object-fit:contain;background:#111;display:block"><figcaption>${caption}</figcaption></figure>
<figure style="margin:0"><img src="render-${view}.png" style="height:330px;display:block"><figcaption>Model: ${view}</figcaption></figure></div>`).join('')}
</body></html>`);
  await page.setViewport(1010, 1460); await page.goto(base + 'compare.html'); await new Promise((r) => setTimeout(r, 900));
  await page.shot('side-by-side');
  // Model-only contact sheet (no canon frames), for the committed evidence folder.
  const sheet = ['three-quarter', 'front', 'side', 'rear', 'front-close', 'control', 'swarm', 'scale'];
  for (const view of sheet) copyFileSync(join(out, view + '.png'), join(dist, 'sheet-' + view + '.png'));
  writeFileSync(join(dist, 'sheet.html'), `<!doctype html><html><body style="margin:0;background:#000;color:#ccd;font:13px system-ui;display:grid;grid-template-columns:repeat(4,480px);gap:4px">
${sheet.map((view) => `<figure style="margin:0"><img src="sheet-${view}.png" style="width:480px;display:block"><figcaption>${view}</figcaption></figure>`).join('')}</body></html>`);
  await page.setViewport(1932, 700); await page.goto(base + 'sheet.html'); await new Promise((r) => setTimeout(r, 900));
  await page.shot('contact-sheet');
  checks.check('no page errors', page.errors.length === 0, page.errors[0]);
} finally {
  server.close();
}
await checks.finish(page, 'results.json');
