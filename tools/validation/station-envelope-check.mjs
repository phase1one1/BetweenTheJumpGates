// Client mesh against sim collision boxes, for every redesigned orbital port (station models plan section 4, batch B2).
// Babylon cannot run in Node, so a stage page (headless Edge over CDP, Windows Node; the stage is built under WSL Linux Node)
// builds each port with the real createStationPorts (apps/client/station-ports.js: the same placement the game uses),
// samples the world positions of every vertex and hands them to Node, which measures each against stationBodies() from
// packages/sim (the real collision boxes, oriented to the site's departure) with the sim's own hullDistance.
//
//   node tools/validation/station-envelope-check.mjs [--port a,b] [--out dir] [--build] [--table] [--fit]
//   --fit prints HERO_BOXES rows (20 m voxel fit of the real vertices) for the given ports: paste them into station-envelopes.mjs
//   for a hero whose model no archetype template describes.
//
// Per port it reports: the share of vertices inside the boxes (0 m) and within 8 m, the worst vertex outside, how far the box
// union overshoots the model on each side, and whether the model bounds still match ENVELOPE_EXTENTS (a grown hero or a new
// hero builder makes the row stale: --table prints the fresh rows to paste into packages/sim/station-envelopes.mjs).
// Fails when a vertex sits more than MAX_OUT metres outside every box (p99), when a box side overshoots the model by more
// than MAX_OVER, or when the extents row is stale. Hosts: none; Edge and the stage server are closed in finally.
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, statSync, readdirSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge} from './lib/edge.mjs';
import {stationDesignIds, stationDesignFor, KIT_ARCHETYPES} from '../../packages/sim/station-designs.mjs';
import {stationBodies, stationOrigin} from '../../packages/sim/station-bodies.mjs';
import {ENVELOPE_EXTENTS,portShift} from '../../packages/sim/station-envelopes.mjs';
import {hullDistance} from '../../packages/sim/compound-sweep.mjs';

const MAX_OUT = 14, MAX_OVER = 90, STALE = 6;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name) => { const i = process.argv.indexOf('--' + name); return i >= 0 ? process.argv[i + 1] : undefined; };
const ids = (arg('port') ? arg('port').split(',') : stationDesignIds().filter((id) => KIT_ARCHETYPES.includes(stationDesignFor(id).archetype))).map((s) => s.trim());
const outDir = resolve(arg('out') ?? join(root, '.tmp', 'station-envelope-check'));
mkdirSync(outDir, {recursive: true});
const stage = join(root, '.tmp', 'station-envelope-check', 'stage'), dist = join(root, '.tmp', 'station-envelope-check', 'dist');
mkdirSync(stage, {recursive: true});
writeFileSync(join(stage, 'index.html'), '<!doctype html><body><canvas id="c" width="320" height="240"></canvas><script type="module" src="./check.js"></script>');
writeFileSync(join(stage, 'check.js'), `
import {Engine} from '@babylonjs/core/Engines/engine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer.js';
import {createStationPorts} from '../../../apps/client/station-ports.js';
import {sceneBuilds} from '../../../apps/client/build-queue.js';
import {createStationFinishes} from '../../../apps/client/surface-finishes.js';
const engine=new Engine(document.getElementById('c'),true,{preserveDrawingBuffer:true});
const scene=new Scene(engine);new FreeCamera('cam',Vector3.Zero(),scene);
const material=(name,diffuse,emissive='#000000',specular='#28323d')=>{const m=new StandardMaterial(name,scene);
  m.diffuseColor=Color3.FromHexString(diffuse);m.emissiveColor=Color3.FromHexString(emissive);m.specularColor=Color3.FromHexString(specular);return m;};
createStationFinishes(scene,material);
const ports=createStationPorts(scene,material,{queue:sceneBuilds(scene)});
window.measure=(site,cap)=>{
  ports.sync(site,true,{now:true});ports.animate(5);
  const root=scene.getTransformNodeByName('station '+site.id);root.computeWorldMatrix(true);
  const o=root.position,pts=[],min=[1e9,1e9,1e9],max=[-1e9,-1e9,-1e9];
  for(const m of root.getChildMeshes(false)){
    if(!m.isEnabled(true))continue;const pos=m.getVerticesData(VertexBuffer.PositionKind);if(!pos)continue;
    m.computeWorldMatrix(true);const w=m.getWorldMatrix(),n=pos.length/3,step=Math.max(1,Math.ceil(n/cap));
    for(let i=0;i<n;i+=step){const p=Vector3.TransformCoordinates(new Vector3(pos[i*3],pos[i*3+1],pos[i*3+2]),w);
      pts.push(Math.round((p.x-o.x)*10)/10,Math.round((p.y-o.y)*10)/10,Math.round((p.z-o.z)*10)/10);}
    for(let i=0;i<n;i++){const p=Vector3.TransformCoordinates(new Vector3(pos[i*3],pos[i*3+1],pos[i*3+2]),w);
      for(const [k,v] of [[0,p.x-o.x],[1,p.y-o.y],[2,p.z-o.z]]){min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v);}}
  }
  const meshes=root.getChildMeshes(false).filter(m=>m.getTotalVertices()>0).length;
  const out={pts,min,max,origin:[o.x,o.y,o.z],yaw:root.rotation.y,meshes};
  ports.dispose();return out;
};
window.ready=true;
`);

const newest = (dir, ext) => readdirSync(dir).filter((f) => f.endsWith(ext)).reduce((t, f) => Math.max(t, statSync(join(dir, f)).mtimeMs), 0);
const stamp = join(dist, 'index.html');
if (process.argv.includes('--build') || !existsSync(stamp)
  || Math.max(newest(join(root, 'apps/client'), '.js'), newest(join(root, 'packages/sim'), '.mjs'), statSync(join(stage, 'check.js')).mtimeMs) > statSync(stamp).mtimeMs) {
  const nvm = readFileSync(join(root, '.nvmrc'), 'utf8').trim();
  const wsl = (p) => resolve(p).replace(/^([A-Za-z]):/, (_, d) => '/mnt/' + d.toLowerCase()).replace(/\\/g, '/');
  console.log('Building stage ...');
  const code = await new Promise((done) => spawn('wsl.exe', ['--distribution', 'Ubuntu-24.04', '--cd', wsl(root), '--exec', `./.toolchain/node-v${nvm}-linux-x64/bin/node`,
    'node_modules/vite/bin/vite.js', 'build', wsl(stage), '--outDir', wsl(dist), '--emptyOutDir', '--logLevel', 'error'], {stdio: 'inherit'}).once('exit', done));
  if (code !== 0) throw new Error('Stage build failed: ' + code);
}
const types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp'};
const server = createServer((req, res) => {
  const file = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[extname(file)] ?? 'application/octet-stream'}); res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

let failed = false;
const rows = [], report = [], fits = [];
const CELL = 20, fitData = {};
// Greedy voxel fit: occupied cells merged into runs along z, then y, then x. Returns [x0,x1,y0,y1,z0,z1] boxes in the local frame.
function voxelFit(pts, shift = 0) { // shift: the port's current portShift, added back so the boxes are in the unshifted frame
  const cells = new Set();
  for (let i = 0; i < pts.length; i += 3) cells.add([-pts[i], pts[i + 1], -pts[i + 2] + shift].map((v) => Math.floor(v / CELL)).join(','));
  const list = [...cells].map((c) => c.split(',').map(Number));
  const key = (a) => a.join(',');
  let runs = [];
  const byXY = new Map();
  for (const [x, y, z] of list) { const k = x + ',' + y; if (!byXY.has(k)) byXY.set(k, []); byXY.get(k).push(z); }
  for (const [k, zs] of byXY) { const [x, y] = k.split(',').map(Number); zs.sort((a, b) => a - b); let a = zs[0], p = zs[0]; for (const z of zs.slice(1).concat([1e9])) { if (z !== p + 1) { runs.push([x, y, a, p]); a = z; } p = z; } }
  const merge = (items, axis) => { // merge boxes [x0,x1,y0,y1,z0,z1] adjacent on `axis` with identical other limits
    const groups = new Map();
    for (const b of items) { const k = b.filter((_, i) => (i >> 1) !== axis).join(','); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); }
    const out = [];
    for (const g of groups.values()) { g.sort((a, b) => a[axis * 2] - b[axis * 2]); let cur = g[0].slice(); for (const b of g.slice(1)) { if (b[axis * 2] === cur[axis * 2 + 1] + 1) cur[axis * 2 + 1] = b[axis * 2 + 1]; else { out.push(cur); cur = b.slice(); } } out.push(cur); }
    return out;
  };
  let boxes = runs.map(([x, y, a, b]) => [x, x, y, y, a, b]);
  boxes = merge(boxes, 1); boxes = merge(boxes, 0);
  void key;
  return boxes.map(([x0, x1, y0, y1, z0, z1]) => [x0 * CELL, (x1 + 1) * CELL, y0 * CELL, (y1 + 1) * CELL, z0 * CELL, (z1 + 1) * CELL]);
}
const page = await launchEdge({name: 'station-envelope-check', outDir: join(outDir, 'edge'), width: 640, height: 480});
try {
  await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
  if (!await page.waitFor('window.ready===true', 90000)) throw new Error('stage did not load: ' + page.errors.slice(0, 3).join(' | '));
  for (const id of ids) {
    const site = {id, name: id, kind: 'port', x: 0, y: 0, z: 540, radius: 80, departure: [0, 0, -1]};
    const m = await page.js(`window.measure(${JSON.stringify(site)},${process.argv.includes('--fit') ? 9000 : 2500})`);
    const world = {systemId: 'check', sites: [site]};
    const body = stationBodies(world)[0], origin = stationOrigin(site, false);
    const issues = [];
    if (!body) { console.log('FAIL ' + id + ': no sim body'); failed = true; continue; }
    if (Math.hypot(body.x - origin.x, body.z - origin.z) > 1e-6) issues.push('body origin differs from stationOrigin');
    const dists = [], worst = [];
    for (let i = 0; i < m.pts.length; i += 3) {
      const d = hullDistance({x: body.x, y: body.y, z: body.z, yaw: 0, pitch: 0, roll: 0}, {x: m.pts[i] + origin.x, y: m.pts[i + 1] + origin.y, z: m.pts[i + 2] + origin.z}, body.boxes);
      dists.push(d); if (d > 4) worst.push([d, m.pts[i], m.pts[i + 1], m.pts[i + 2]]);
    }
    dists.sort((a, b) => a - b);
    const q = (p) => dists[Math.min(dists.length - 1, Math.floor(p * dists.length))];
    worst.sort((a, b) => b[0] - a[0]);
    // The box union against the model: extent of the boxes (their rotated half sizes) minus the model extent, per side, in world axes
    // (world frame: x and z are flipped for a departure along -Z).
    const hi = [-1e9, -1e9, -1e9], lo = [1e9, 1e9, 1e9];
    for (const b of body.boxes) {
      const c = Math.cos(b.roll || 0), s = Math.abs(Math.sin(b.roll || 0)), cy = Math.abs(Math.cos(b.yaw || 0)), sy = Math.abs(Math.sin(b.yaw || 0));
      const ex = Math.abs(c) * b.hx + s * b.hy, ey = s * b.hx + Math.abs(c) * b.hy;
      const hx = cy * ex + sy * b.hz, hz = sy * ex + cy * b.hz;
      for (const [k, v, e] of [[0, b.x, hx], [1, b.y, ey], [2, b.z, hz]]) { hi[k] = Math.max(hi[k], v + e); lo[k] = Math.min(lo[k], v - e); }
    }
    const over = Math.max(...[0, 1, 2].flatMap((k) => [hi[k] - m.max[k], m.min[k] - lo[k]]));
    const row = ENVELOPE_EXTENTS[id], flip = (v) => v;
    // Local (pre-turn) bounds of the model: the departure -Z turn negates x and z.
    const local = [-m.max[0], -m.min[0], m.min[1], m.max[1], -m.max[2], -m.min[2]].map((v) => Math.round(v));
    local[4] += portShift(id); local[5] += portShift(id);
    const rounded = [Math.floor(local[0]), Math.ceil(local[1]), Math.floor(local[2]), Math.ceil(local[3]), Math.floor(local[4]), Math.ceil(local[5])];
    void flip;
    fitData[id] = {row: rounded, boxes: process.argv.includes('--fit') ? voxelFit(m.pts, portShift(id)) : null};
    if (process.argv.includes('--fit')) fits.push("'" + id + "':" + JSON.stringify(voxelFit(m.pts, portShift(id))));
    if (!row) { if (stationDesignFor(id).archetype !== 'spindle' || stationDesignFor(id).hero) issues.push('no ENVELOPE_EXTENTS row'); }
    else if (row.some((v, i) => Math.abs(v - rounded[i]) > STALE)) issues.push('ENVELOPE_EXTENTS row is stale (model ' + JSON.stringify(rounded) + ')');
    if (q(.99) > MAX_OUT) issues.push('p99 vertex ' + q(.99).toFixed(1) + ' m outside the boxes');
    if (over > MAX_OVER) issues.push('boxes overshoot the model by ' + over.toFixed(0) + ' m');
    const line = {id, meshes: m.meshes, boxes: body.boxes.length, inside: +(dists.filter((d) => d === 0).length / dists.length).toFixed(3), within8: +(dists.filter((d) => d <= 8).length / dists.length).toFixed(3),
      p99: +q(.99).toFixed(1), max: +dists[dists.length - 1].toFixed(1), overshoot: +over.toFixed(0), local: rounded, worst: worst.slice(0, 3).map((w) => w.map((v) => Math.round(v))), issues};
    report.push(line); rows.push("'" + id + "':" + JSON.stringify(rounded));
    console.log((issues.length ? 'FAIL ' : 'ok   ') + id + ' boxes ' + line.boxes + ' inside ' + line.inside + ' within8 ' + line.within8 + ' p99 ' + line.p99 + ' max ' + line.max + ' over ' + line.overshoot + (issues.length ? '  <- ' + issues.join('; ') : '') + (issues.length && worst.length ? ' worst ' + JSON.stringify(line.worst) : ''));
    if (issues.length) failed = true;
  }
  if (fits.length) console.log(fits.join(',\n'));
  if (process.argv.includes('--table')) console.log(rows.join(','));
  writeFileSync(join(outDir, 'fit.json'), JSON.stringify(fitData));
  writeFileSync(join(outDir, 'envelope-check.json'), JSON.stringify(report, null, 1));
  if (page.errors.length) { console.log('page errors: ' + page.errors.slice(0, 5).join(' | ')); failed = true; }
} catch (error) {
  console.error(error.message); failed = true;
} finally {
  server.closeAllConnections?.(); server.close();
  await page.close();
}
process.exit(failed ? 1 : 0);
