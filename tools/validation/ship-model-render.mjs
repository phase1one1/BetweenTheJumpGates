// Shared ship-model render harness (headless Edge over CDP, Windows Node). Every modeller and reviewer uses this
// so renders are consistent. Builds a tiny stage page that imports the REAL client hull factories, renders each
// hull with orthographic cameras on a neutral grey background under three fixed lights (hemispheric bounce, warm
// overhead key, neutral rim), and labels every card with hull id, view and game size (length x width x height, metres).
//
//   node tools/validation/ship-model-render.mjs --ship omega,starfury --out .tmp/ship-renders \
//        [--views 3q,side,top,front,rear] [--refs docs/reviews/evidence/ship-refs] [--build]
//
//   --ship   comma list of hull ids (required). Ids with no client factory yet are skipped with a message.
//   --out    output folder (required, created).
//   --views  default 3q,side,top,front,rear (3qbow, 3qbow2 on request: perspective bow beauty frames, also compared with 3q refs). Camera looks from +X (side, nose right), +Y (top, nose right), +Z (front), -Z (rear).
//   --refs   reference base folder; images for a hull live in <refs>/<id>/ named <id>-<view>-NN.<ext>
//            (view: 3q|side|top|front|rear; "beauty" or an unknown word counts as 3q). A missing/empty folder is fine.
//   --station babylon5  render the Babylon 5 station (apps/client/station.js) built as title-scene.js builds it, in station
//            units (x12 = metres); add --bodies to overlay the sim collision boxes (station-bodies.mjs) as yellow wireframes.
//   --ship a+b+c  one line-up: the named hulls side by side at true scale, in one picture (file <a_b_c>-<view>.png).
//   --bodies with a ship id overlays that hull's sim collision boxes (ship-boxes.mjs) as yellow wireframes.
//   --space  the flight scene's sun and fill light, hull finish and lit drive plumes on black (scene.js, hull-finish.js),
//            instead of the grey hangar. Files end -space.
//   --views 2km  what a pilot sees from 2 km with the flight camera, the middle of the screen enlarged eight times.
//   --ref-filter <regex>  only pair references whose file name matches (e.g. the owner-approved set).
//   --build  force a stage rebuild. Otherwise the stage (.tmp/ship-model-render/dist) is rebuilt only when it is
//            missing or older than apps/client/*.js or packages/sim/*.mjs, so edited models are never stale.
//
// Output (in --out):  <id>-<view>.png          one labelled 1280x720 card per view
//                     <id>-sheet.png           all rendered views of the hull on one image
//                     <id>-compare-<view>.png  reference (left) beside our render of that view (right); extra
//                                              references for the same view get -02, -03 ... suffixes.
// Dispatch mirrors scene.js: fleet hulls (createFleetHull), starfury/aurora, faction fighters, civil ships, and the
// shuttle factory (meridian, kestrel, raider, frontier, white-star, caravan). A new hull id renders as soon as one of
// those factories (or fleet-hulls.js designs) knows it; to add a new dedicated module, add a branch in makeHull() below.
// Builds under WSL Linux Node (like render-hull-art-edge.mjs); the page and Edge are closed in finally.
// Ports: the stage is served on an OS-chosen loopback port, no game host is started.
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge} from './lib/edge.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name) => { const i = process.argv.indexOf('--' + name); return i >= 0 ? process.argv[i + 1] : undefined; };
const station = arg('station');
const ships = station ? [station] : (arg('ship') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const outDir = arg('out') && resolve(arg('out'));
// Opt-in perspective beauty frames (40 degree vertical FOV, aimed at the bow): 3qbow is 45 degrees off the nose to
// starboard and 7 below; 3qbow2 is 18 degrees off the nose to starboard and 15 below. 3qhigh (Hyperion 3q-01) frames the
// whole ship from 32 degrees off the nose to starboard and 36 above, 30 degree FOV. Each is compared with every 3q ref.
const DEFAULT_VIEWS = ['3q', 'side', 'top', 'front', 'rear'], BEAUTY = ['3qbow', '3qbow2', '3qhigh', '3qflank', '3qfront', '3qb5', '3qb5wide', '3qbay', '3qpylon', '3qbowfar', '3qnova', '3qolympus', '3qfury', '3qface', '3qastern', '3qaft', '2km'], ALL_VIEWS = [...DEFAULT_VIEWS, ...BEAUTY];
const views = (arg('views') ?? DEFAULT_VIEWS.join(',')).split(',').map((s) => s.trim()).filter(Boolean);
const refsDir = arg('refs') && resolve(arg('refs'));
// --spin 0,30,60,90: render every view once per angle of the rotating section (files end -spin<deg>).
const spins = arg('spin') ? arg('spin').split(',').map(Number).filter(Number.isFinite) : [null];
if (!ships.length || !outDir) { console.error('Usage: node tools/validation/ship-model-render.mjs --ship <id>[,<id>...] --out <dir> [--views 3q,side,top,front,rear] [--refs <dir>] [--spin <deg>,<deg>...] [--build]'); process.exit(2); }
const space = process.argv.includes('--space');
const fileName = (id) => id.replaceAll('+', '_');
for (const v of views) if (!ALL_VIEWS.includes(v)) { console.error('Unknown view ' + v + '; use ' + ALL_VIEWS.join(',')); process.exit(2); }
mkdirSync(outDir, {recursive: true});

const stage = join(root, '.tmp', 'ship-model-render', 'stage'), dist = join(root, '.tmp', 'ship-model-render', 'dist');
mkdirSync(stage, {recursive: true});
writeFileSync(join(stage, 'index.html'), '<!doctype html><body style="margin:0;background:#222"><canvas id="c" width="1280" height="720" style="display:block"></canvas><script type="module" src="./render.js"></script>');
writeFileSync(join(stage, 'render.js'), `
import {Engine} from '@babylonjs/core/Engines/engine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Camera} from '@babylonjs/core/Cameras/camera.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3,Matrix,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {createFleetHull,isFleetHull} from '../../../apps/client/fleet-hulls.js';
import {createFactionFighter} from '../../../apps/client/faction-fighters.js';
import {createStarfury} from '../../../apps/client/starfury.js';
import {createThunderbolt} from '../../../apps/client/thunderbolt.js';
import {createShadowFighter} from '../../../apps/client/shadow-fighter.js';
import {createShroudLook} from '../../../apps/client/shroud-look.js';
import {civilExterior} from '../../../apps/client/civil-ships.js';
import {createShuttleFactory} from '../../../apps/client/shuttle.js';
import {buildBabylonStation} from '../../../apps/client/station.js';
import {createStationFinishes} from '../../../apps/client/surface-finishes.js';
import {stationBodies} from '../../../packages/sim/station-bodies.mjs';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {applyHullFinish} from '../../../apps/client/hull-finish.js';
import {createDrivePlume,drivePalette} from '../../../apps/client/propulsion-material.js';
import {flameLength,flameWidth} from '../../../apps/client/drive-look.mjs';
import {shipBoxes} from '../../../packages/sim/ship-boxes.mjs';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';

const W=1280,H=720;
const canvas=document.getElementById('c');
const engine=new Engine(canvas,true,{preserveDrawingBuffer:true,adaptToDeviceRatio:false});
engine.setSize(W,H);
const scene=new Scene(engine);
scene.clearColor=new Color4(.42,.44,.46,1);
const camera=new FreeCamera('ship camera',Vector3.Zero(),scene);
camera.mode=Camera.ORTHOGRAPHIC_CAMERA;camera.minZ=.1;
const bounce=new HemisphericLight('hangar bounce',new Vector3(.1,1,.5),scene);
// Neutral grey ground bounce and rim (2026-12-04): the old blue-tinted pair cast blue over rear and under faces.
bounce.intensity=1.03;bounce.groundColor=new Color3(.32,.32,.32);
const key=new DirectionalLight('overhead',new Vector3(-.45,-.72,-.3),scene);
key.intensity=1.42;key.diffuse=new Color3(1,.92,.81);
const rim=new DirectionalLight('rim',new Vector3(.65,-.14,.65),scene);
rim.intensity=.54;rim.diffuse=new Color3(.8,.8,.8);
// --space: the flight scene's light (scene.js: sun, space fill) on a black sky.
function flightLight(){
  scene.clearColor=new Color4(.004,.008,.025,1);rim.intensity=0;
  key.direction.set(-.5,-.7,.35);key.intensity=2.1;key.diffuse=Color3.FromHexString('#ffead0');
  bounce.direction.set(0,1,0);bounce.intensity=.65;bounce.groundColor=Color3.FromHexString('#17243c');
}
let exhaust;
function lightDrives(root,id){
  exhaust??=createDrivePlume(scene);
  for(const [x,y,z,d] of root.metadata?.driveSockets??[]){
    const plume=exhaust(root,'plume',x,y,z-.05,x+y,drivePalette(id,false));
    plume.rotation.y=Math.PI;plume.scaling.set(flameWidth(d,1,0,.4),flameWidth(d,1,0,.4),flameLength(d,1,0,false,.4));
    Object.assign(plume.metadata,{intensity:.9,ignition:.4,detail:2});plume.setEnabled(true);
  }
}
const wireOf=()=>{const wire=new StandardMaterial('sim body wire',scene);wire.wireframe=true;wire.disableLighting=true;wire.emissiveColor=new Color3(1,.9,.1);return wire;};
function addBoxes(root,boxes,k,wire=wireOf()){
  for(const b of boxes){const m=MeshBuilder.CreateBox('sim body',{width:2*b.hx/k,height:2*b.hy/k,depth:2*b.hz/k},scene);
    m.position.set(b.x/k,b.y/k,b.z/k);m.rotation.set(-(b.pitch||0),b.yaw||0,-(b.roll||0));m.material=wire;m.parent=root;}
}
const shuttle=createShuttleFactory(scene);
const SHUTTLE=['meridian','kestrel','raider','frontier','white-star','caravan'];
const FIGHTERS=['frazi','sentri','nial','sky_serpent','flyer'];
const CIVIL=['swift','gantry','lantern'];
// One branch per client factory; returns null when the id has none (the harness then skips the hull).
// --station babylon5: the station as title-scene.js builds it (same material() helper and station finishes).
function makeStation(){
  const material=(name,diffuse,emissive='#000000',specular='#222b35')=>{const m=new StandardMaterial(name,scene);
    m.diffuseColor=Color3.FromHexString(diffuse);m.emissiveColor=Color3.FromHexString(emissive);m.specularColor=Color3.FromHexString(specular);return m;};
  const root=new TransformNode('Babylon 5',scene);
  const t0=performance.now();
  buildBabylonStation(scene,root,material,createStationFinishes(scene,material));
  root.metadata={ownedMaterials:true,buildMs:performance.now()-t0};
  if(window.showBodies){
    addBoxes(root,stationBodies({systemId:'epsilon',sites:[{id:'station',kind:'port',x:0,y:0,z:0}]})[0].boxes,12);
  }
  return root;
}
// Line-up: hulls side by side on a common axis, bows level, a gap between them.
function lineUp(ids){
  const root=new TransformNode('line-up',scene);let edge=0;
  for(const id of ids){
    const ship=makeHull(id);if(!ship)throw new Error('no client factory for '+id);
    const {min,max}=ship.getHierarchyBoundingVectors(true),wide=max.x-min.x;
    if(window.space)lightDrives(ship,id);
    ship.parent=root;ship.position.set(edge-min.x,0,-max.z);edge+=wide+Math.max(5,wide*.12);
  }
  return root;
}
function makeHull(id){
  if(id.includes('+'))return lineUp(id.split('+'));
  if(id==='babylon5')return makeStation();
  if(isFleetHull(id))return createFleetHull(scene,id,id);
  if(id==='starfury'||id==='aurora')return createStarfury(scene,id);
  if(id==='psi-starfury')return createStarfury(scene,id,{livery:'psi'});
  if(id==='thunderbolt')return createThunderbolt(scene,id);
  if(id==='shadow-fighter')return createShadowFighter(scene,id);
  if(FIGHTERS.includes(id))return createFactionFighter(scene,id,id);
  if(CIVIL.includes(id))return civilExterior(scene,id,id);
  if(id==='raider')return shuttle(id,'kestrel','raider');
  if(SHUTTLE.includes(id))return shuttle(id,id);
  return null;
}
// Direction from the ship at azimuth (degrees off the nose, + to starboard) and elevation (+ above).
const azel=(az,el)=>{const a=az*Math.PI/180,e=el*Math.PI/180;return new Vector3(Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e));};
// Perspective beauty frames: vertical FOV, eye distance and aim point (back from the bow) in ship lengths.
const BOW={fov:40,dist:.5,back:.14};
const VIEWS={ // direction from the ship to the camera, the screen-up hint, and perspective settings for beauty frames
  '3q':[new Vector3(1.05,.61,1.4),Vector3.Up()],
  '3qbow':[azel(45,-7),Vector3.Up(),BOW],
  '3qbow2':[azel(18,-15),Vector3.Up(),BOW],
  // 3qbowfar (2026-12-04): a bow three-quarter for flat, wide hulls where the close 3qbow camera lands inside the
  // ship (Thentus blades, Maximus bow block): 40 degrees off the nose to starboard and 20 above, from 1.1 lengths out.
  '3qbowfar':[azel(40,20),Vector3.Up(),{fov:40,dist:1.1,back:.35}],
  '3qhigh':[azel(32,36),Vector3.Up(),{fov:30,dist:1.55,back:.5}],
  // 3qflank (Tinashi 3q-01): the whole ship from 115 degrees off the nose to port and 25 below, 30 degree FOV, about 8 % margin.
  '3qflank':[azel(-115,-25),Vector3.Up(),{fov:30,dist:1.7,back:.5}],
  // 3qfront (T'Loth 3q-01, re-shot 2026-12-04): 50 degrees off the nose to port and 30 above, rolled so the hull axis climbs about 35 degrees from the lower-left bow to the upper-right stern, close and wide (40 degree FOV).
  '3qfront':[azel(-50,30),new Vector3(.216,.840,-.497),{fov:40,dist:1.2,back:.52}],
  // 3qb5 (Babylon 5 3q-01): close and wide off the bay end, 34 degrees off the nose to starboard and 16 above, rolled about 18 degrees, 48 degree FOV, the drum filling the frame.
  '3qb5':[azel(34,16),new Vector3(.32,1,0),{fov:48,dist:.45,back:.21}],
  // 3qb5wide: the same side of the station from far off, whole station in frame.
  '3qb5wide':[azel(40,24),new Vector3(.32,1,0),{fov:34,dist:.95,back:.42}],
  // 3qbay (Babylon 5 approved-bay-01): close on the bay face, 30 degrees off the nose to starboard and 22 above.
  '3qbay':[azel(30,22),Vector3.Up(),{fov:40,dist:.2,back:.05}],
  // 3qpylon: side-low under the docking arm, showing the dark pylon above the neck.
  '3qpylon':[azel(75,-18),Vector3.Up(),{fov:40,dist:.28,back:.12}],
  // 3qnova (Nova 3q-01): off the starboard bow, level with it and close, so the bow looms and the hull recedes aft:
  // 52 degrees off the nose and 4 above, aimed 0.4 of the length back from the bow, 44 degree FOV.
  '3qnova':[azel(52,4),Vector3.Up(),{fov:44,dist:.78,back:.4}],
  // 3qolympus (Olympus 3q-02, the CGI box art): off the port bow and above, the bow to the left and the stern receding
  // to the right: 62 degrees off the nose to port and 28 above, aimed half the length back, 36 degree FOV.
  '3qolympus':[azel(-62,28),Vector3.Up(),{fov:36,dist:1.35,back:.5}],
  // 3qfury (owner Starfury livery frames): from ahead and well above the starboard bow, the upper wing plates facing the
  // camera and the nose to the lower right: 28 degrees off the nose to starboard and 34 above, 34 degree FOV.
  '3qfury':[azel(28,34),Vector3.Up(),{fov:34,dist:3.4,back:.5}],
  // Earthforce One: 3qface from ahead on the port bow (Survivors, opening frame), 3qastern level from behind the port
  // quarter (Survivors, arrival frame), 3qaft from behind and above the port quarter (turnaround).
  '3qface':[azel(-33,9),Vector3.Up(),{fov:28,dist:2.6,back:.42}],
  '3qastern':[azel(-118,3),Vector3.Up(),{fov:28,dist:2.6,back:.45}],
  '3qaft':[azel(-140,22),Vector3.Up(),{fov:28,dist:2.7,back:.5}],
  '2km':[azel(48,10),Vector3.Up(),{fov:.88*180/Math.PI,metres:2000,back:.5,crop:8}],
  side:[new Vector3(1,0,0),Vector3.Up()],
  top:[new Vector3(0,1,0),new Vector3(-1,0,0)], // nose points right, like the side view (fills the wide card)
  front:[new Vector3(0,0,1),Vector3.Up()],
  rear:[new Vector3(0,0,-1),Vector3.Up()],
};
let current=null;
const cards={};
function bounds(){
  current.computeWorldMatrix(true);
  const meshes=current.getChildMeshes(false).filter(m=>m.isEnabled(true)&&m.getTotalVertices()>0&&m.name!=='plume');
  for(const m of meshes){m.computeWorldMatrix(true);m.refreshBoundingInfo();}
  return meshes;
}
window.loadShip=id=>{
  window.unload();
  let root;
  // An id ending in ~shroud renders that hull with the shroud look on (apps/client/shroud-look.js).
  const shrouded=id.endsWith('~shroud');if(shrouded)id=id.slice(0,-7);
  try{root=makeHull(id);}catch(e){return {skip:'factory threw: '+e.message};}
  if(!root)return {skip:'no client factory for this hull id'};
  if(shrouded)createShroudLook(scene).apply(root,true);
  current=root;
  // --spin: hold any rotating section ('habitat axle' node) at window.spinDeg; added after the hull's own spinner.
  const spinObs=scene.onBeforeRenderObservable.add(()=>{if(window.spinDeg==null)return;
    for(const n of root.getChildTransformNodes(false))if(n.name==='habitat axle')n.rotation.z=window.spinDeg*Math.PI/180;});
  root.onDisposeObservable.addOnce(()=>scene.onBeforeRenderObservable.remove(spinObs));
  if(window.showBodies&&id!=='babylon5'&&!id.includes('+'))addBoxes(root,shipBoxes({hullId:id}),1);
  const meshes=bounds();
  if(!meshes.length)return {skip:'factory produced no visible meshes'};
  let min=new Vector3(1e9,1e9,1e9),max=new Vector3(-1e9,-1e9,-1e9);
  for(const m of meshes)for(const c of m.getBoundingInfo().boundingBox.vectorsWorld){min=Vector3.Minimize(min,c);max=Vector3.Maximize(max,c);}
  const size=max.subtract(min);
  current.metadata={...current.metadata,harness:{min,max}};
  const real=meshes.filter(m=>m.name!=='sim body');
  if(window.space){flightLight();for(const m of real)applyHullFinish(m.material);if(!id.includes('+'))lightDrives(root,id);}
  return {dims:{length:size.z,width:size.x,height:size.y,meshes:real.length,triangles:real.reduce((n,m)=>n+m.getTotalIndices()/3,0),vertices:real.reduce((n,m)=>n+m.getTotalVertices(),0),buildMs:root.metadata?.buildMs}};
};
window.unload=()=>{
  if(current){const mats=new Set(current.getChildMeshes().map(m=>m.material).filter(Boolean));const own=current.metadata?.ownedMaterials;current.dispose();if(own)for(const mm of mats)mm.dispose();}
  current=null;for(const k of Object.keys(cards))delete cards[k];
};
const fmt=n=>n>=100?n.toFixed(0):n>=10?n.toFixed(1):n.toFixed(2);
async function renderView(view){
  const [dir0,upHint,persp]=VIEWS[view];
  const dir=dir0.normalize(),f=dir.scale(-1);
  if(persp){
    // Perspective camera aimed at a point persp.back ship lengths behind the bow, persp.dist lengths away.
    const {min,max}=current.metadata.harness,len=max.z-min.z,d=persp.metres??persp.dist*len;
    const target=new Vector3((min.x+max.x)/2,(min.y+max.y)/2,max.z-persp.back*len),eye=target.add(dir.scale(d));
    camera.mode=Camera.PERSPECTIVE_CAMERA;camera.fov=persp.fov*Math.PI/180;camera.minZ=.5;camera.maxZ=d+len*2;
    camera.position.copyFrom(eye);
    camera.rotationQuaternion=Quaternion.FromRotationMatrix(Matrix.LookAtLH(eye,target,upHint).invert().getRotationMatrix());
    await scene.whenReadyAsync();
    scene.render();scene.render();
    return {pxPerMetre:H/(2*d*Math.tan(camera.fov/2))};
  }
  camera.mode=Camera.ORTHOGRAPHIC_CAMERA;camera.minZ=.1;
  const right=Vector3.Cross(upHint,f).normalize(),up=Vector3.Cross(f,right).normalize();
  const meshes=bounds();
  let rMin=1e9,rMax=-1e9,uMin=1e9,uMax=-1e9,all=[];
  for(const m of meshes)for(const c of m.getBoundingInfo().boundingBox.vectorsWorld){
    const r=Vector3.Dot(c,right),u=Vector3.Dot(c,up);
    rMin=Math.min(rMin,r);rMax=Math.max(rMax,r);uMin=Math.min(uMin,u);uMax=Math.max(uMax,u);all.push(c);
  }
  const aspect=W/H,header=1.0; // card header strip is drawn on top of the picture; keep the ship out of it
  const halfU=Math.max((uMax-uMin)/2*1.14/(1-.14),(rMax-rMin)/2*1.1/aspect);
  const halfH=halfU, halfW=halfU*aspect;
  const cr=(rMin+rMax)/2,cu=(uMin+uMax)/2-halfH*.06; // nudge down for the header
  const radius=all.reduce((a,c)=>Math.max(a,c.length()),1)+1;
  const dist=radius*3+10;
  const eye=right.scale(cr).add(up.scale(cu)).add(dir.scale(dist));
  camera.position.copyFrom(eye);
  const inv=Matrix.LookAtLH(eye,eye.add(f),upHint).invert();
  camera.rotationQuaternion=Quaternion.FromRotationMatrix(inv.getRotationMatrix());
  camera.maxZ=dist+radius*3;
  camera.orthoTop=halfH;camera.orthoBottom=-halfH;camera.orthoLeft=-halfW;camera.orthoRight=halfW;
  await scene.whenReadyAsync();
  scene.render();scene.render();
  return {pxPerMetre:H/(2*halfH)};
}
function label(ctx,id,view,dims,pxPerMetre,width){
  ctx.fillStyle='rgba(20,22,24,.78)';ctx.fillRect(0,0,width,40);
  ctx.fillStyle='#fff';ctx.font='bold 22px sans-serif';ctx.textBaseline='middle';
  ctx.fillText(id+'  |  '+view,14,21);
  ctx.font='20px sans-serif';ctx.textAlign='right';
  ctx.fillText('L '+fmt(dims.length)+' x W '+fmt(dims.width)+' x H '+fmt(dims.height)+' m',width-14,21);ctx.textAlign='left';
  // scale bar: 1, 2, 5 x 10^n metres, between 80 and 260 px
  let metres=Math.pow(10,Math.floor(Math.log10(80/pxPerMetre)));
  for(const m of [1,2,5,10]){if(metres*m*pxPerMetre>=80){metres*=m;break;}}
  const len=metres*pxPerMetre,y=H-26;
  ctx.fillStyle='#fff';ctx.fillRect(14,y,len,4);ctx.fillRect(14,y-5,2,14);ctx.fillRect(14+len-2,y-5,2,14);
  ctx.font='16px sans-serif';ctx.fillText(fmt(metres)+' m',14,y-16);
}
window.card=async(id,view,dims,tag)=>{
  const key=tag?view+' '+tag:view;
  const crop=VIEWS[view][2]?.crop??1,{pxPerMetre}=await renderView(view);
  const c=document.createElement('canvas');c.width=W;c.height=H;
  const ctx=c.getContext('2d');ctx.imageSmoothingEnabled=crop===1;ctx.drawImage(canvas,(W-W/crop)/2,(H-H/crop)/2,W/crop,H/crop,0,0,W,H);
  label(ctx,id,key,dims,pxPerMetre*crop,W);
  cards[key]=c;
  return c.toDataURL('image/png');
};
const loadImage=url=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('image failed to load'));i.src=url;});
window.sheet=()=>{
  const order=Object.keys(cards);if(!order.length)return null;
  const cols=order.length===1?1:2,rows=Math.ceil(order.length/cols),cw=cols===1?W:W/2,ch=cols===1?H:H/2;
  const c=document.createElement('canvas');c.width=cw*cols;c.height=ch*rows;
  const ctx=c.getContext('2d');ctx.fillStyle='#2a2c2e';ctx.fillRect(0,0,c.width,c.height);
  order.forEach((v,i)=>ctx.drawImage(cards[v],(i%cols)*cw,Math.floor(i/cols)*ch,cw,ch));
  return c.toDataURL('image/png');
};
window.compare=async(id,view,dims,refUrl,refName)=>{
  if(!cards[view])await window.card(id,view,dims);
  const ref=await loadImage(refUrl),ours=cards[view];
  const pw=960,ph=720,c=document.createElement('canvas');c.width=pw*2;c.height=ph+36;
  const ctx=c.getContext('2d');ctx.fillStyle='#2a2c2e';ctx.fillRect(0,0,c.width,c.height);
  const fit=(img,x)=>{const s=Math.min(pw/img.width,ph/img.height),w=img.width*s,h=img.height*s;ctx.drawImage(img,x+(pw-w)/2,36+(ph-h)/2,w,h);};
  fit(ref,0);fit(ours,pw);
  ctx.fillStyle='#fff';ctx.font='bold 20px sans-serif';ctx.textBaseline='middle';
  ctx.fillText('REFERENCE  '+refName+'  ('+ref.width+'x'+ref.height+')',12,18);ctx.fillText('OURS  '+id+'  '+view,pw+12,18);
  return c.toDataURL('image/png');
};
window.ready=true;
`);

// Rebuild the stage when forced, missing or older than the client/sim sources.
const newest = (dir, ext) => readdirSync(dir).filter((f) => f.endsWith(ext)).reduce((t, f) => Math.max(t, statSync(join(dir, f)).mtimeMs), 0);
const stamp = join(dist, 'index.html');
const stale = process.argv.includes('--build') || !existsSync(stamp)
  || Math.max(newest(join(root, 'apps/client'), '.js'), newest(join(root, 'packages/sim'), '.mjs'), statSync(join(stage, 'render.js')).mtimeMs) > statSync(stamp).mtimeMs;
if (stale) {
  const nvm = readFileSync(join(root, '.nvmrc'), 'utf8').trim();
  const wsl = (p) => resolve(p).replace(/^([A-Za-z]):/, (_, d) => '/mnt/' + d.toLowerCase()).replace(/\\/g, '/');
  console.log('Building stage ...');
  const code = await new Promise((done) => spawn('wsl.exe', ['--distribution', 'Ubuntu-24.04', '--cd', wsl(root), '--exec', `./.toolchain/node-v${nvm}-linux-x64/bin/node`,
    'node_modules/vite/bin/vite.js', 'build', wsl(stage), '--outDir', wsl(dist), '--emptyOutDir', '--logLevel', 'error'], {stdio: 'inherit'}).once('exit', done));
  if (code !== 0) throw new Error('Stage build failed: ' + code);
}

const types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp'};
const server = createServer((req, res) => {
  const file = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[extname(file)] ?? 'application/octet-stream'}); res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

const IMAGE = /\.(png|jpe?g|webp|gif|bmp)$/i, MIME = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp'};
function referencesFor(id) {
  if (!refsDir || !existsSync(refsDir)) return [];
  const filter = arg('ref-filter') && new RegExp(arg('ref-filter'));
  const sub = join(refsDir, id), folder = existsSync(sub) && statSync(sub).isDirectory() ? sub : refsDir;
  const found = [];
  for (const f of readdirSync(folder).sort()) {
    if (!IMAGE.test(f) || !f.startsWith(id + '-') || (filter && !filter.test(f))) continue;
    const word = f.slice(id.length + 1).split(/[-.]/)[0].toLowerCase();
    found.push({file: join(folder, f), name: f, view: ALL_VIEWS.includes(word) ? word : '3q'});
  }
  return found;
}
const dataUrl = (url) => Buffer.from(url.split(',')[1], 'base64');

let failed = false;
const page = await launchEdge({name: 'ship-model-render', outDir: join(root, '.tmp', 'ship-model-render', 'edge'), width: 1280, height: 720});
try {
  await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
  if (!await page.waitFor('window.ready===true', 90000)) throw new Error('stage did not load: ' + page.errors.slice(0, 3).join(' | '));
  if (process.argv.includes('--bodies')) await page.js('window.showBodies=true');
  if (space) await page.js('window.space=true');
  for (const id of ships) {
    const loaded = await page.js(`window.loadShip(${JSON.stringify(id)})`);
    if (loaded.skip) { console.log('SKIP ' + id + ': ' + loaded.skip); continue; }
    const dims = loaded.dims;
    console.log(id + ': L ' + dims.length.toFixed(1) + ' x W ' + dims.width.toFixed(1) + ' x H ' + dims.height.toFixed(1) + ' m, ' + dims.meshes + ' meshes, ' + dims.triangles + ' triangles, ' + dims.vertices + ' vertices' + (dims.buildMs != null ? ', built in ' + dims.buildMs.toFixed(0) + ' ms' : ''));
    for (const spin of spins) {
      if (spin != null) await page.js(`window.spinDeg=${spin}`);
      for (const view of views) {
        const tag = spin == null ? '' : 'spin ' + spin;
        const url = await page.js(`window.card(${JSON.stringify(id)},${JSON.stringify(view)},${JSON.stringify(dims)},${JSON.stringify(tag)})`);
        writeFileSync(join(outDir, fileName(id) + '-' + view + (space ? '-space' : '') + (spin == null ? '' : '-spin' + spin) + '.png'), dataUrl(url));
      }
    }
    if (spins[0] != null) await page.js('window.spinDeg=null');
    const sheet = await page.js('window.sheet()');
    if (sheet) { const name = fileName(id) + '-sheet' + (space ? '-space' : '') + '.png'; writeFileSync(join(outDir, name), dataUrl(sheet)); console.log('wrote ' + name); }
    const seen = {};
    const targets = referencesFor(id).flatMap((ref) => ref.view === '3q' ? [ref, ...BEAUTY.filter((v) => views.includes(v)).map((view) => ({...ref, view}))] : [ref]);
    for (const ref of targets) {
      const n = (seen[ref.view] = (seen[ref.view] ?? 0) + 1);
      const mime = MIME[extname(ref.file).toLowerCase()];
      const refUrl = 'data:' + mime + ';base64,' + readFileSync(ref.file).toString('base64');
      try {
        const url = await page.js(`window.compare(${JSON.stringify(id)},${JSON.stringify(ref.view)},${JSON.stringify(dims)},${JSON.stringify(refUrl)},${JSON.stringify(ref.name)})`);
        const name = id + '-compare-' + ref.view + (n > 1 ? '-' + String(n).padStart(2, '0') : '') + '.png';
        writeFileSync(join(outDir, name), dataUrl(url)); console.log('wrote ' + name);
      } catch (error) { console.log('SKIP reference ' + ref.name + ': ' + error.message); }
    }
  }
  if (page.errors.length) { console.log('page errors: ' + page.errors.slice(0, 5).join(' | ')); failed = true; }
} catch (error) {
  console.error(error.message); failed = true;
} finally {
  server.closeAllConnections?.(); server.close();
  await page.close();
}
process.exit(failed ? 1 : 0);
