// Are ships, stations, towns and moons built in slices (apps/client/build-queue.js) the same as when they are built at once, and how long
// is the longest step? Real canvases and the real graphics card, no game host. Windows Node; run nothing else heavy meanwhile.
//   node tools/validation/build-slices-edge.mjs [name-filter] [--times]
// Each build is made in slices in a fresh scene, then at once in another. Compared: every mesh (place in the tree, vertices, material) and
// every painted texture, pixel by pixel; for that the canvas is painted by the processor, because a graphics card does not repeat itself to the
// last bit. --times leaves painting to the card, as in the game, and prints each step over 8 ms: read its times, not its comparison.
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {copyFileSync,mkdirSync,readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs';
import {extname,join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge} from './lib/edge.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),work=join(root,'.tmp','build-slices'),stage=join(work,'stage'),dist=join(work,'dist');
const terrain=join(root,'apps/client/terrain/basalt-orbit-4k.webp');
const times=process.argv.includes('--times'),filter=process.argv.slice(2).find(arg=>!arg.startsWith('--'))??'';
mkdirSync(stage,{recursive:true});
writeFileSync(join(stage,'index.html'),'<!doctype html><canvas id="c" width="640" height="360"></canvas><script type="module" src="./page.js"></script>');
writeFileSync(join(stage,'page.js'),`
import * as B from '@babylonjs/core/Legacy/legacy.js';
import {finish,outOfSight,stepsOf} from '../../../apps/client/build-queue.js';
import {createHullTemplates} from '../../../apps/client/hull-templates.js';
import {createFleetHull} from '../../../apps/client/fleet-hulls.js';
import {createStarfury} from '../../../apps/client/starfury.js';
import {createFactionFighter} from '../../../apps/client/faction-fighters.js';
import {createNial} from '../../../apps/client/nial.js';
import {createSunHawk} from '../../../apps/client/sun-hawk.js';
import {createTinashi} from '../../../apps/client/tinashi.js';
import {createTLoth} from '../../../apps/client/tloth.js';
import {createTorotha} from '../../../apps/client/torotha.js';
import {buildPortDesign} from '../../../apps/client/station-archetypes.js';
import {createPalaceCourt} from '../../../apps/client/palace-court.js';
import {createCitySite} from '../../../apps/client/city-site.js';
import {narnStyle} from '../../../apps/client/narn-site.js';
import {minbarStyle} from '../../../apps/client/minbar-site.js';
import {refugeStyle} from '../../../apps/client/refuge-site.js';
import {farmStyle,seaStyle,surveyStyle} from '../../../apps/client/colony-site.js';
import {paintGrey} from '../../../apps/client/grey-albedo.js';
const engine=new B.Engine(document.getElementById('c'),true),plain=build=>({at:build,steps:scene=>stepsOf(scene2=>build(scene2),scene)});
const materialOf=scene=>(name,diffuse,emissive='#000000',specular='#222b35')=>{const m=new B.StandardMaterial(name,scene);m.diffuseColor=B.Color3.FromHexString(diffuse);m.emissiveColor=B.Color3.FromHexString(emissive);m.specularColor=B.Color3.FromHexString(specular);return m;};
const builds={};
for(const id of ['sharlin','gquan','thunderbolt','dagkar','octurion','hyperion','nova','olympus','artemis','thentus','maximus','vorchan','shadow-vessel','shadow-fighter','shadow-scout','dark-ship','technomage','vorlon-transport','vorlon-fighter'])
  builds[id]=plain(scene=>createFleetHull(scene,id,id));
for(const [id,create] of Object.entries({nial:createNial,'sun-hawk':createSunHawk,tinashi:createTinashi,tloth:createTLoth,torotha:createTorotha}))builds[id]={at:scene=>create(scene,id),steps:scene=>create.steps(scene,id)};
builds.starfury=plain(scene=>createStarfury(scene,'s'));builds.psi=plain(scene=>createStarfury(scene,'p',{livery:'psi'}));
for(const id of ['frazi','sentri','flyer','sky_serpent'])builds[id]=plain(scene=>createFactionFighter(scene,id,id));
for(const id of ['centauri_prime','minbar','narn','sol','zhabar','brakir','vorlon_homeworld','vorlon_approach','zhadum','proxima','arcturus','ragesh','wayfarer','gorash','silaris_foundry','kar_desh_belt']) {
  const args=scene=>[scene,new B.TransformNode('port',scene),materialOf(scene),id+'-port'];
  builds['port '+id]={at:scene=>{const a=args(scene);buildPortDesign(...a);return a[1];},*steps(scene){const a=args(scene);yield* buildPortDesign.steps(...a);return a[1];}};
}
const town=(create,look,...rest)=>{const steps=function*(scene){const site=yield* create.steps(scene,materialOf(scene),...rest);yield* site.dress(look);return site.root;};return {at:scene=>finish(steps(scene)),steps};};
builds['town palace']=town(createPalaceCourt);builds['town palace burning']=town(createPalaceCourt,'burning');
for(const [id,style] of Object.entries({narn:narnStyle,minbar:minbarStyle,refuge:refugeStyle,farm:farmStyle,sea:seaStyle,survey:surveyStyle}))builds['town '+id]=town(createCitySite,undefined,style);
let terrain;
builds.moon={at:scene=>finish(builds.moon.steps(scene)),*steps(scene){yield* paintGrey(scene,'moon',terrain);return new B.TransformNode('moon',scene);}};
function digest(data){let h=2166136261;const words=data instanceof Uint8ClampedArray?new Uint32Array(data.buffer):Uint32Array.from(new Uint32Array(new Float32Array(data).buffer));for(let i=0;i<words.length;i++)h=Math.imul(h^words[i],16777619);return data.length+':'+(h>>>0).toString(16);}
function picture(scene,root){
  const label=node=>node.name.replace(/\\s+template/,''),up=node=>node&&node!==root?up(node.parent)+'/'+label(node):'';
  root.computeWorldMatrix(true);
  const meshes=root.getChildMeshes().map(mesh=>[up(mesh),mesh.material?.name,mesh.isEnabled(false),mesh.alphaIndex,digest(mesh.computeWorldMatrix(true).m),...['position','normal','uv','color'].map(kind=>{const data=mesh.getVerticesData(kind);return data?digest(data):'-';}),digest(mesh.getIndices()??[])].join(' '));
  const textures=scene.textures.filter(t=>t.getClassName()==='DynamicTexture').map(t=>{const {width,height}=t.getSize();return t.name+' '+t.wrapU+' '+t.hasAlpha+' '+digest(t.getContext().getImageData(0,0,width,height).data);}).sort();
  return {meshes,textures,loose:scene.rootNodes.filter(n=>n!==root).map(n=>n.name)};
}
window.names=()=>Object.keys(builds);
window.compare=name=>{
  const {at,steps}=builds[name],sliced=new B.Scene(engine),whole=new B.Scene(engine),took=[],long=[];
  const job=outOfSight(sliced,steps(sliced));let step,shown=0;
  do{const t=performance.now();step=job.next();const ms=performance.now()-t;took.push(ms);if(ms>8)long.push([took.length-1,Math.round(ms)]);
    if(!step.done)shown+=sliced.meshes.filter(m=>m.isEnabled()).length;}while(!step.done);
  const a=picture(sliced,step.value),t=performance.now(),root=at(whole),once=performance.now()-t,b=picture(whole,root);
  const differ=['meshes','textures','loose'].flatMap(kind=>a[kind].length!==b[kind].length?[kind+' '+a[kind].length+' instead of '+b[kind].length]:a[kind].filter((row,i)=>row!==b[kind][i]).map(row=>row+' instead of '+b[kind][a[kind].indexOf(row)]));
  sliced.dispose();whole.dispose();
  return {name,same:!differ.length&&!shown,shown,differ:differ.slice(0,3),steps:took.length,longest:+Math.max(...took).toFixed(1),total:Math.round(took.reduce((x,y)=>x+y,0)),once:Math.round(once),meshes:b.meshes.length,textures:b.textures.length,long};
};
fetch('./terrain.webp').then(file=>file.blob()).then(createImageBitmap).then(image=>{terrain=image;window.ready=true;});
`);
const wsl=path=>'/mnt/'+path[0].toLowerCase()+path.slice(2).replaceAll('\\','/'),node=readdirSync(join(root,'.toolchain')).find(name=>/^node-v.*linux-x64$/.test(name));
const code=await new Promise(done=>spawn('wsl.exe',['--distribution','Ubuntu-24.04','--cd',wsl(root),'--exec',`./.toolchain/${node}/bin/node`,'node_modules/vite/bin/vite.js','build',wsl(stage),'--outDir',wsl(dist),'--emptyOutDir','--minify','false','--logLevel','error'],{stdio:'inherit'}).once('exit',done));
if(code!==0)throw new Error('stage build failed: '+code);
copyFileSync(terrain,join(dist,'terrain.webp'));
const types={'.webp':'image/webp','.html':'text/html','.js':'text/javascript','.json':'application/json'};
const server=createServer((request,response)=>{const path=join(dist,decodeURIComponent(new URL(request.url,'http://x').pathname).replace(/\/$/,'/index.html'));
  if(!path.startsWith(dist)||!existsSync(path)){response.writeHead(404).end();return;}response.writeHead(200,{'content-type':types[extname(path)]??'application/octet-stream'}).end(readFileSync(path));});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
let page,failed=0;
try{
  page=await launchEdge({name:'build-slices',outDir:work,width:800,height:600,extraArgs:['--use-angle=d3d11','--ignore-gpu-blocklist','--force_high_performance_gpu',...(times?[]:['--disable-accelerated-2d-canvas'])]});
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitFor('window.ready===true');
  for(const name of await page.js('window.names()')){
    if(!name.includes(filter))continue;
    const row=await page.js(`(()=>{try{return window.compare(${JSON.stringify(name)});}catch(error){return {name:${JSON.stringify(name)},same:false,differ:[String(error.stack).slice(0,300)]};}})()`);
    if(!row.same)failed++;
    console.log(row.same?'same  ':'DIFFER',row.name.padEnd(24),`at once ${row.once} ms, ${row.steps} steps, longest ${row.longest} ms, all ${row.total} ms, ${row.meshes} meshes, ${row.textures} textures`,row.same?'':JSON.stringify([row.shown,row.differ]),times?JSON.stringify(row.long):'');
  }
}finally{await page?.close();server.close();}
console.log(failed?failed+' differ':'all the same');
process.exitCode=failed?1:0;
