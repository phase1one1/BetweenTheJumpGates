// Station-model render harness (headless Edge over CDP, Windows Node), the station counterpart of ship-model-render.mjs.
// Builds a tiny stage page that imports the REAL client station builders and composes each port model exactly as
// scene.js does (Babylon 5; the regional orbital port per culture with its industrial spine; New Harbor's freight drums
// and crane; Vega Drillworks' ore head; the Kilo surface station used by every planet landing site), then renders
// labelled 1280x720 cards: orthographic side/top/front/3q on neutral grey (model review) and a perspective "approach"
// frame on black space with the flight scene's light directions (what a pilot sees on arrival).
//
//   node tools/validation/station-model-render.mjs --out docs/reviews/evidence/station-models-20261205 \
//        [--model babylon5,neutral,earth,centauri,narn,drazi,minbari,league,frontier,new_harbor,meridian_spur,kilo]
//        [--views 3q,side,top,front,approach] [--bodies] [--build]
//
//   --model   comma list (default: all). Culture ids build the regional port for that culture (scene.js regionalDesign.show).
//   --design  comma list of station-kit designs instead of --model (apps/client/station-archetypes.js KIT_DESIGNS),
//             e.g. spindle:earthforce,spindle:drazi,hero:centauri_prime. Adds the 'detail' view (perspective close-up
//             on the design's docking bay) and reports static and rotating draw calls separately.
//   --refs    with --design: reference folder; every image in <refs>/<design id with ':' as '-'>/ gets a side-by-side
//             card (reference left, approach render right), written as <id>-compare-NN.png.
//   --port    comma list of port ids (packages/sim/station-designs.mjs), built from their station design.
//   --all-ports  every archetype port that is not a hero or a surface port (add --with-heroes for every hero too).
//   --contact with --port/--all-ports: also write contact-sheet.png, one labelled 3q thumbnail per port (views default
//             to 3q only).
//   --bodies  overlay the sim collision boxes (station-bodies.mjs stationBodies) as yellow wireframes.
//   --build   force a stage rebuild (otherwise rebuilt when older than apps/client/*.js or packages/sim/*.mjs).
// Output: <model>-<view>.png and <model>-sheet.png; the console prints size, meshes (about one draw call each),
// materials, vertices and triangles per model, so station budgets can be compared with the ship render performance plan.
// Builds under WSL Linux Node; the stage is served on an OS-chosen loopback port, no game host is started; Edge is
// closed in finally.
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge} from './lib/edge.mjs';
import {archetypePortIds, stationDesignFor, stationDesignIds, KIT_ARCHETYPES} from '../../packages/sim/station-designs.mjs';
// --with-heroes: every port the kit builds, heroes with their own builders included (Babylon 5 and Kilo keep theirs).
const kitPortIds = () => stationDesignIds().filter((id) => KIT_ARCHETYPES.includes(stationDesignFor(id).archetype));

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name) => { const i = process.argv.indexOf('--' + name); return i >= 0 ? process.argv[i + 1] : undefined; };
const ALL = ['babylon5', 'neutral', 'earth', 'centauri', 'narn', 'drazi', 'minbari', 'league', 'frontier', 'new_harbor', 'meridian_spur', 'kilo'];
const portList = process.argv.includes('--all-ports') ? (process.argv.includes('--with-heroes') ? kitPortIds() : archetypePortIds()) : arg('port') ? arg('port').split(',').map((s) => s.trim()).filter(Boolean) : null;
for (const p of portList ?? []) if (!stationDesignFor(p)) { console.error('Unknown port ' + p); process.exit(2); }
const contact = process.argv.includes('--contact');
const designs = portList ? portList.map((p) => 'port:' + p) : arg('design') ? arg('design').split(',').map((s) => s.trim()).filter(Boolean) : null;
const models = designs ?? (arg('model') ?? ALL.join(',')).split(',').map((s) => s.trim()).filter(Boolean);
const VIEWS = ['3q', 'side', 'top', 'front', 'approach', 'detail'];
const views = (arg('views') ?? (contact ? ['3q'] : designs ? VIEWS : VIEWS.slice(0, 5)).join(',')).split(',').map((s) => s.trim()).filter(Boolean);
const refsDir = arg('refs') && resolve(arg('refs'));
const fileId = (id) => id.replace(/^port:/, '').replace(/:/g, '-');
const outDir = arg('out') && resolve(arg('out'));
if (!outDir) { console.error('Usage: node tools/validation/station-model-render.mjs --out <dir> [--model a,b] [--views 3q,side,top,front,approach] [--bodies] [--build]'); process.exit(2); }
if (!designs) for (const m of models) if (!ALL.includes(m)) { console.error('Unknown model ' + m + '; use ' + ALL.join(',')); process.exit(2); }
for (const v of views) if (!VIEWS.includes(v)) { console.error('Unknown view ' + v); process.exit(2); }
mkdirSync(outDir, {recursive: true});

const stage = join(root, '.tmp', 'station-model-render', 'stage'), dist = join(root, '.tmp', 'station-model-render', 'dist');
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
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {buildBabylonStation} from '../../../apps/client/station.js';
import {createKiloStation} from '../../../apps/client/kilo-station.js';
import {createRegionalArchitecture} from '../../../apps/client/regional-architecture.js';
import {createHarborOperations} from '../../../apps/client/harbor-operations.js';
import {createStationFinishes} from '../../../apps/client/surface-finishes.js';
import {buildKitDesign,buildPortDesign} from '../../../apps/client/station-archetypes.js';
import {stationBodies,orbitalPortScale,babylonScale} from '../../../packages/sim/station-bodies.mjs';

const W=1280,H=720;
const canvas=document.getElementById('c');
const engine=new Engine(canvas,true,{preserveDrawingBuffer:true,adaptToDeviceRatio:false});
engine.setSize(W,H);
const scene=new Scene(engine);
const camera=new FreeCamera('station camera',Vector3.Zero(),scene);
const bounce=new HemisphericLight('bounce',new Vector3(.1,1,.5),scene);
bounce.intensity=1.03;bounce.groundColor=new Color3(.32,.32,.32);
const key=new DirectionalLight('key',new Vector3(-.45,-.72,-.3),scene);key.intensity=1.42;key.diffuse=new Color3(1,.92,.81);
const rim=new DirectionalLight('rim',new Vector3(.65,-.14,.65),scene);rim.intensity=.54;rim.diffuse=new Color3(.8,.8,.8);
const material=(name,diffuse,emissive='#000000',specular='#28323d')=>{const m=new StandardMaterial(name,scene);
  m.diffuseColor=Color3.FromHexString(diffuse);m.emissiveColor=Color3.FromHexString(emissive);m.specularColor=Color3.FromHexString(specular);return m;};
// The same shared materials scene.js makes once per flight scene.
const steel=material('station blue steel','#526574'),pale=material('station light panels','#91a5ac');
const orange=material('warm lights','#bd7634','#e99843'),blue=material('ion lights','#49aacf','#2888bc'),cyan=material('signal cyan','#53cfe3','#38bbd8');
const stationFinish=createStationFinishes(scene,material);
const stationHull=stationFinish('industrial exterior plating','#75828d'),stationTrim=stationFinish('industrial machinery plates','#485462');
const cylinder=(name,diameter,height,mat,parent,z=0)=>{const m=MeshBuilder.CreateCylinder(name,{diameter,height,tessellation:24},scene);m.rotation.x=Math.PI/2;m.position.z=z;m.material=mat;m.parent=parent;return m;};
const box=(name,size,position,mat,parent)=>{const m=MeshBuilder.CreateBox(name,{width:size[0],height:size[1],depth:size[2]},scene);m.position.set(...position);m.material=mat;m.parent=parent;return m;};
const ring=(name,diameter,thickness,mat,parent,z=0)=>{const m=MeshBuilder.CreateTorus(name,{diameter,thickness,tessellation:48},scene);m.rotation.x=Math.PI/2;m.position.z=z;m.material=mat;m.parent=parent;return m;};

// Regional orbital port, composed as scene.js does (lines "Original regional port and gates" and the per-system show()).
function regionalPort(system,culture){
  const port=new TransformNode('regional port '+system,scene);port.scaling.setAll(orbitalPortScale);
  const design=createRegionalArchitecture(scene,port,{steel:stationHull,dark:stationTrim,pale,orange,cyan,blue,stationFinish});
  const ops=createHarborOperations(scene,port,{steel:stationHull,dark:stationTrim,orange,cyan});
  const core=new TransformNode('industrial service spine',scene);core.parent=port;
  box('port core',[35,24,75],[0,0,0],stationHull,core);
  box('port spine',[12,42,95],[0,0,0],stationTrim,core);
  for(const z of [-30,30]){ring('port ring',70,3,pale,core,z);box('port crossbeam',[74,4,4],[0,0,z],stationHull,core);}
  for(const x of [-24,24])box('port light',[3,3,12],[x,0,0],orange,core);
  for(const side of [-1,1])for(const z of [-22,0,22]){
    box('cargo transfer shutter',[.8,9,13],[side*17.7,-3,z],stationTrim,core);
    for(let row=0;row<5;row++)box('shutter rib',[.4,.38,12],[side*18.15,row*1.5-6,z],stationHull,core);
    box('berth clearance lamp',[.45,.65,9],[side*18.1,2.2,z],cyan,core);
  }
  core.setEnabled(culture!=='minbari');
  if(system==='new_harbor'){
    const tex=new Texture(new URL('../../../apps/client/fleet-materials/cargo.jpg',import.meta.url).href,scene);tex.uScale=3;tex.vScale=2;
    const cargo=material('freight pier cladding','#d1bbb1');cargo.diffuseTexture=tex;
    const drums=new TransformNode('freight drum berths',scene);drums.parent=port;
    for(const side of [-1,1]){
      cylinder('bonded pressure drum',34,76,cargo,drums).position.x=side*39;
      for(const end of [-1,1]){const z=end*38.5;
        cylinder('inset freight airlock',23,1.6,stationTrim,drums,z).position.x=side*39;
        ring('airlock seat',24,1.2,stationHull,drums,z+end*.8).position.x=side*39;
        for(let row=-3;row<=3;row++)box('freight door leaf',[19-Math.abs(row)*1.7,1.7,.45],[side*39,row*2.35,z+end],cargo,drums);
        for(const dx of [-13,13])box('airlock guide',[1,5,.65],[side*39+dx,0,z+end],cyan,drums);}
      for(const z of [-30,-10,10,30])ring('pressure band',35,1.8,orange,drums,z).position.x=side*39;
      for(const z of [-25,0,25])box('gantry crane',[24,3,4],[side*52,18,z],pale,drums);
    }
  }
  if(system==='meridian_spur'){
    const ore=new TransformNode('ore loading frame',scene);ore.parent=port;
    const rock=MeshBuilder.CreatePolyhedron('excavated asteroid',{type:1,size:51},scene);
    rock.scaling.set(1.05,.76,.91);rock.rotation.set(.42,.2,.3);rock.position.set(-40,-35,-25);rock.material=material('iron ore','#5c443e');rock.parent=ore;
    for(const y of [-14,0,14])box('conveyor gallery',[75,3.4,6],[-30,y,-15],stationHull,ore);
  }
  design.show(culture,!['new_harbor','meridian_spur'].includes(system));
  ops.frame(system,20);
  return {root:port,bodyScale:1,body:{system,culture}};
}
function makeModel(id){
  if(id.includes(':')){
    const r=new TransformNode('station design '+id,scene);
    const d=id.startsWith('port:')?buildPortDesign(scene,r,material,id.slice(5)):buildKitDesign(scene,r,material,id);d.animate(5);
    return {root:r,rotating:d.rotating,detail:d.detail,animate:d.animate};
  }
  if(id==='babylon5'){
    const r=new TransformNode('Babylon 5',scene);
    buildBabylonStation(scene,r,material,stationFinish);r.scaling.setAll(babylonScale);
    return {root:r,body:{system:'epsilon'}};
  }
  if(id==='kilo'){
    const kilo=createKiloStation(scene,material,stationFinish);
    kilo.place({id:'surface',name:'Epsilon III',x:0,y:0,z:0,surface:true});kilo.frame(30);
    const r=scene.getTransformNodeByName('Weather Station Kilo');r.position.set(0,0,0);r.rotation.set(0,0,0);
    return {root:r};
  }
  if(id==='new_harbor')return regionalPort('new_harbor','neutral');
  if(id==='meridian_spur')return regionalPort('meridian_spur','earth');
  return regionalPort('demo_'+id,id);
}
let current=null;
const cards={};
const visibleMeshes=()=>current.root.getChildMeshes(false).filter(m=>m.isEnabled(true)&&m.getTotalVertices()>0&&m.name!=='sim body');
window.load=id=>{
  window.unload();
  const t0=performance.now();
  current=makeModel(id);current.buildMs=performance.now()-t0;
  if(window.showBodies&&current.body){
    const wire=new StandardMaterial('sim body wire',scene);wire.wireframe=true;wire.disableLighting=true;wire.emissiveColor=new Color3(1,.9,.1);
    const site={id:current.body.system==='epsilon'?'station':'p',kind:'port',x:0,y:0,z:0,departure:[0,0,-1]};
    const world={systemId:current.body.system,profile:{culture:current.body.culture},sites:[site]};
    const body=stationBodies(world)[0];
    const holder=new TransformNode('bodies',scene);holder.parent=current.root;
    const s=current.root.scaling.x,origin={x:body.x,y:body.y,z:body.z};
    for(const b of body.boxes){const m=MeshBuilder.CreateBox('sim body',{width:2*b.hx/s,height:2*b.hy/s,depth:2*b.hz/s},scene);
      m.position.set(b.x/s,b.y/s,b.z/s);m.rotation.set(-(b.pitch||0),b.yaw||0,-(b.roll||0));m.material=wire;m.parent=holder;}
    void origin;
  }
  current.root.computeWorldMatrix(true);
  const meshes=visibleMeshes();
  let min=new Vector3(1e9,1e9,1e9),max=new Vector3(-1e9,-1e9,-1e9),tris=0,verts=0;const mats=new Set();
  for(const m of meshes){m.computeWorldMatrix(true);m.refreshBoundingInfo();
    for(const c of m.getBoundingInfo().boundingBox.vectorsWorld){min=Vector3.Minimize(min,c);max=Vector3.Maximize(max,c);}
    tris+=m.getTotalIndices()/3;verts+=m.getTotalVertices();if(m.material)mats.add(m.material);}
  current.min=min;current.max=max;
  const size=max.subtract(min);
  const rot=new Set(current.rotating||[]),rotating=meshes.filter(m=>rot.has(m.parent));
  const rotTris=rotating.reduce((t,m)=>t+m.getTotalIndices()/3,0);
  return {staticCalls:meshes.length-rotating.length,rotatingCalls:rotating.length,rotatingTriangles:Math.round(rotTris),
    min:[min.x,min.y,min.z].map(v=>Math.round(v)),max:[max.x,max.y,max.z].map(v=>Math.round(v)),length:size.z,width:size.x,height:size.y,meshes:meshes.length,materials:mats.size,vertices:verts,triangles:Math.round(tris),buildMs:current.buildMs};
};
// Shared materials and textures (as in scene.js) survive between models: dispose meshes only, or the next model hangs on disposed effects.
window.unload=()=>{if(current){current.root.dispose(false,false);}current=null;for(const k of Object.keys(cards))delete cards[k];};
const DIRS={'3q':[new Vector3(1.05,.61,1.4),Vector3.Up()],side:[new Vector3(1,0,0),Vector3.Up()],top:[new Vector3(0,1,0),new Vector3(-1,0,0)],front:[new Vector3(0,0,1),Vector3.Up()],
  approach:[new Vector3(.55,.22,1),Vector3.Up()],detail:[new Vector3(.42,.18,1),Vector3.Up()]};
async function renderView(view){
  const [d0,upHint]=DIRS[view],dir=d0.normalize(),f=dir.scale(-1);
  const {min,max}=current,centre=min.add(max).scale(.5),radius=max.subtract(min).length()/2;
  if(view==='detail'&&current.detail){
    const {target,dir:dd,dist}=current.detail,t=new Vector3(...target),eye=t.add(new Vector3(...dd).normalize().scale(dist));
    scene.clearColor=new Color4(.01,.012,.02,1);bounce.intensity=.35;bounce.groundColor=new Color3(.05,.05,.07);
    camera.mode=Camera.PERSPECTIVE_CAMERA;camera.fov=.75;camera.minZ=.5;camera.maxZ=dist+radius*4;camera.position.copyFrom(eye);
    camera.rotationQuaternion=Quaternion.FromRotationMatrix(Matrix.LookAtLH(eye,t,Vector3.Up()).invert().getRotationMatrix());
    await scene.whenReadyAsync();scene.render();scene.render();
    scene.clearColor=new Color4(.42,.44,.46,1);bounce.intensity=1.03;bounce.groundColor=new Color3(.32,.32,.32);
    return {pxPerMetre:H/(2*dist*Math.tan(camera.fov/2))};
  }
  if(view==='approach'||view==='detail'){
    // Perspective arrival frame: black space, flight-scene style light (no grey hangar bounce).
    scene.clearColor=new Color4(.01,.012,.02,1);bounce.intensity=.35;bounce.groundColor=new Color3(.05,.05,.07);
    camera.mode=Camera.PERSPECTIVE_CAMERA;camera.fov=.75;const d=radius*2.1,eye=centre.add(dir.scale(d));
    camera.minZ=1;camera.maxZ=d+radius*4;camera.position.copyFrom(eye);
    camera.rotationQuaternion=Quaternion.FromRotationMatrix(Matrix.LookAtLH(eye,centre,upHint).invert().getRotationMatrix());
    await scene.whenReadyAsync();scene.render();scene.render();
    scene.clearColor=new Color4(.42,.44,.46,1);bounce.intensity=1.03;bounce.groundColor=new Color3(.32,.32,.32);
    return {pxPerMetre:H/(2*d*Math.tan(camera.fov/2))};
  }
  scene.clearColor=new Color4(.42,.44,.46,1);
  camera.mode=Camera.ORTHOGRAPHIC_CAMERA;
  const right=Vector3.Cross(upHint,f).normalize(),up=Vector3.Cross(f,right).normalize();
  let rMin=1e9,rMax=-1e9,uMin=1e9,uMax=-1e9;
  for(const m of visibleMeshes())for(const c of m.getBoundingInfo().boundingBox.vectorsWorld){
    const r=Vector3.Dot(c,right),u=Vector3.Dot(c,up);rMin=Math.min(rMin,r);rMax=Math.max(rMax,r);uMin=Math.min(uMin,u);uMax=Math.max(uMax,u);}
  const halfH=Math.max((uMax-uMin)/2*1.3,(rMax-rMin)/2*1.1/(W/H)),halfW=halfH*W/H;
  const cr=(rMin+rMax)/2,cu=(uMin+uMax)/2-halfH*.06,dist=radius*4+50;
  const eye=right.scale(cr).add(up.scale(cu)).add(dir.scale(Vector3.Dot(centre,dir)+dist));
  camera.position.copyFrom(eye);camera.minZ=.1;camera.maxZ=dist*2+radius*2;
  camera.rotationQuaternion=Quaternion.FromRotationMatrix(Matrix.LookAtLH(eye,eye.add(f),upHint).invert().getRotationMatrix());
  camera.orthoTop=halfH;camera.orthoBottom=-halfH;camera.orthoLeft=-halfW;camera.orthoRight=halfW;
  await scene.whenReadyAsync();scene.render();scene.render();
  return {pxPerMetre:H/(2*halfH)};
}
const fmt=n=>n>=100?n.toFixed(0):n>=10?n.toFixed(1):n.toFixed(2);
window.card=async(id,view,dims)=>{
  const {pxPerMetre}=await renderView(view);
  const c=document.createElement('canvas');c.width=W;c.height=H;const ctx=c.getContext('2d');ctx.drawImage(canvas,0,0);
  ctx.fillStyle='rgba(20,22,24,.78)';ctx.fillRect(0,0,W,40);ctx.fillStyle='#fff';ctx.font='bold 22px sans-serif';ctx.textBaseline='middle';
  ctx.fillText(id+'  |  '+view+'  |  '+(dims.rotatingCalls!=null&&current.rotating?dims.staticCalls+'+'+dims.rotatingCalls+' draws, ':dims.meshes+' meshes, ')+dims.triangles+' tris',14,21);
  ctx.font='20px sans-serif';ctx.textAlign='right';ctx.fillText('L '+fmt(dims.length)+' x W '+fmt(dims.width)+' x H '+fmt(dims.height)+' m',W-14,21);ctx.textAlign='left';
  let metres=Math.pow(10,Math.floor(Math.log10(80/pxPerMetre)));for(const k of [1,2,5,10]){if(metres*k*pxPerMetre>=80){metres*=k;break;}}
  const len=metres*pxPerMetre,y=H-26;ctx.fillRect(14,y,len,4);ctx.font='16px sans-serif';ctx.fillText(fmt(metres)+' m',14,y-16);
  cards[view]=c;return c.toDataURL('image/png');
};
window.sheet=()=>{const order=Object.keys(cards);if(!order.length)return null;const cols=2,rows=Math.ceil(order.length/cols);
  const c=document.createElement('canvas');c.width=W;c.height=H/2*rows;const ctx=c.getContext('2d');ctx.fillStyle='#2a2c2e';ctx.fillRect(0,0,c.width,c.height);
  order.forEach((v,i)=>ctx.drawImage(cards[v],(i%cols)*W/2,Math.floor(i/cols)*H/2,W/2,H/2));return c.toDataURL('image/png');};
window.compare=async(id,view,dims,refUrl,name)=>{
  const img=new Image();await new Promise((ok,bad)=>{img.onload=ok;img.onerror=()=>bad(new Error('image load'));img.src=refUrl;});
  await window.card(id,view,dims);const own=cards[view];
  const c=document.createElement('canvas');c.width=W;c.height=H;const ctx=c.getContext('2d');ctx.fillStyle='#111';ctx.fillRect(0,0,W,H);
  const k=Math.min((W/2)/img.width,(H-40)/img.height),iw=img.width*k,ih=img.height*k;ctx.drawImage(img,(W/2-iw)/2,40+(H-40-ih)/2,iw,ih);
  ctx.drawImage(own,0,40,W,H-40,W/2,40+(H-40)/4,W/2,(H-40)/2);
  ctx.fillStyle='rgba(20,22,24,.9)';ctx.fillRect(0,0,W,40);ctx.fillStyle='#fff';ctx.font='bold 20px sans-serif';ctx.textBaseline='middle';
  ctx.fillText('reference: '+name,14,21);ctx.textAlign='right';ctx.fillText(id+' | '+view,W-14,21);
  return c.toDataURL('image/png');
};
const thumbs=[];
window.thumb=(id,dims)=>{const c=cards['3q'];if(!c)return;const t=document.createElement('canvas');t.width=400;t.height=225;const x=t.getContext('2d');
  x.drawImage(c,0,40,W,H-40,0,0,400,225);x.fillStyle='rgba(20,22,24,.8)';x.fillRect(0,0,400,22);x.fillStyle='#fff';x.font='bold 13px sans-serif';x.textBaseline='middle';
  x.fillText(id.replace('port:',''),6,11);x.textAlign='right';x.font='12px sans-serif';x.fillText(dims.staticCalls+'+'+dims.rotatingCalls+' dc, '+Math.round(dims.triangles/1000)+'k tris',394,11);thumbs.push(t);};
window.contact=(cols=5)=>{const rows=Math.ceil(thumbs.length/cols),c=document.createElement('canvas');c.width=400*cols;c.height=225*rows;const x=c.getContext('2d');
  x.fillStyle='#2a2c2e';x.fillRect(0,0,c.width,c.height);thumbs.forEach((t,i)=>x.drawImage(t,(i%cols)*400,Math.floor(i/cols)*225));return c.toDataURL('image/png');};
window.ready=true;
`);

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

const types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp'};
const server = createServer((req, res) => {
  const file = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[extname(file)] ?? 'application/octet-stream'}); res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const dataUrl = (url) => Buffer.from(url.split(',')[1], 'base64');

let failed = false;
const page = await launchEdge({name: 'station-model-render', outDir: join(root, '.tmp', 'station-model-render', 'edge'), width: 1280, height: 720});
try {
  await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
  if (process.argv.includes('--bodies')) await page.js('window.showBodies=true');
  if (!await page.waitFor('window.ready===true', 90000)) throw new Error('stage did not load: ' + page.errors.slice(0, 3).join(' | '));
  const summary = [];
  for (const id of models) {
    const dims = await page.js(`window.load(${JSON.stringify(id)})`);
    console.log(id + ': L ' + dims.length.toFixed(0) + ' x W ' + dims.width.toFixed(0) + ' x H ' + dims.height.toFixed(0) + ' m, ' + dims.meshes + ' meshes, ' + dims.materials + ' materials, ' + dims.vertices + ' vertices, ' + dims.triangles + ' triangles, built in ' + dims.buildMs.toFixed(0) + ' ms');
    summary.push({id, ...dims});
    for (const view of views) writeFileSync(join(outDir, fileId(id) + '-' + view + '.png'), dataUrl(await page.js(`window.card(${JSON.stringify(id)},${JSON.stringify(view)},${JSON.stringify(dims)})`)));
    if (contact) await page.js(`window.thumb(${JSON.stringify(id)},${JSON.stringify(dims)})`);
    const sheet = views.length > 1 ? await page.js('window.sheet()') : null;
    if (sheet) writeFileSync(join(outDir, fileId(id) + '-sheet.png'), dataUrl(sheet));
    if (dims.staticCalls != null && designs) console.log('  draw calls ' + dims.staticCalls + ' static + ' + dims.rotatingCalls + ' rotating (' + dims.rotatingTriangles + ' rotating triangles), bounds ' + JSON.stringify(dims.min) + ' .. ' + JSON.stringify(dims.max));
    const refFolder = refsDir && join(refsDir, fileId(id));
    if (designs && refFolder && existsSync(refFolder)) {
      let n = 0;
      for (const f of readdirSync(refFolder).sort()) {
        if (!/\.(png|jpe?g|webp|gif)$/i.test(f)) continue;
        const mime = /\.png$/i.test(f) ? 'image/png' : /\.webp$/i.test(f) ? 'image/webp' : /\.gif$/i.test(f) ? 'image/gif' : 'image/jpeg';
        const url = await page.js(`window.compare(${JSON.stringify(id)},'approach',${JSON.stringify(dims)},${JSON.stringify('data:' + mime + ';base64,' + readFileSync(join(refFolder, f)).toString('base64'))},${JSON.stringify(f)})`);
        writeFileSync(join(outDir, fileId(id) + '-compare-' + String(++n).padStart(2, '0') + '.png'), dataUrl(url));
      }
    }
  }
  if (contact) writeFileSync(join(outDir, 'contact-sheet.png'), dataUrl(await page.js('window.contact(5)')));
  writeFileSync(join(outDir, 'station-model-stats.json'), JSON.stringify(summary, null, 2));
  if (page.errors.length) { console.log('page errors: ' + page.errors.slice(0, 5).join(' | ')); failed = true; }
} catch (error) {
  console.error(error.message); failed = true;
} finally {
  server.closeAllConnections?.(); server.close();
  await page.close();
}
process.exit(failed ? 1 : 0);
