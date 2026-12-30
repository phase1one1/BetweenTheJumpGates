// Construction in slices: the same result as at once, within its share of a frame, out of sight until it is whole, and one failure stays its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '@babylonjs/core/Legacy/legacy.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {AHEAD,createBuildQueue,outOfSight,sceneBuilds,stepped} from './build-queue.js';
import {canvasTexture} from './hull-canvas.js';
import {blankCanvases} from './blank-canvas-support.mjs';
import {createGroundSites} from './ground-sites.js';
import {createHullTemplates} from './hull-templates.js';
import {createNpcAttachments} from './npc-attachments.js';
import {createStationPorts} from './station-ports.js';
import {buildPortDesign} from './station-archetypes.js';
import {createCitySite} from './city-site.js';
import {narnStyle} from './narn-site.js';
import {createPalaceCourt} from './palace-court.js';
import {portSites} from './arrival-preload.js';
import {greyAlbedos} from './grey-albedo.js';

function setup(t){
  const engine=new NullEngine(),scene=new B.Scene(engine);
  t.after(()=>engine.dispose());blankCanvases(t,engine);
  const material=name=>new B.StandardMaterial(name,scene);
  scene.activeCamera=new B.FreeCamera('eye',new B.Vector3(0,0,-1e6),scene);scene.activeCamera.computeWorldMatrix(true);
  return {engine,scene,material};
}
/** A queue on a clock of its own, on which every step takes `step` ms. */
function timed(step=1){
  let now=0;const errors=[];
  const queue=createBuildQueue({clock:()=>now,onError:(error,key)=>errors.push(key+': '+error.message)});
  function* work(count,result,log){for(let i=0;i<count;i++){now+=step;log?.push(result);yield;}now+=step;return result;}
  return {queue,errors,work,now:()=>now};
}
const settle=()=>new Promise(done=>setImmediate(done));
const picture=root=>{root.computeWorldMatrix(true);return root.getChildMeshes().map(mesh=>[mesh.name,mesh.material?.name,mesh.isEnabled(false),[...mesh.computeWorldMatrix(true).m],
  ...['position','normal','uv','color'].map(kind=>{const data=mesh.getVerticesData(kind);return data&&data.length+' '+data.reduce((sum,v,i)=>(sum*31+v*(i%97+1))%1e9,7);}),mesh.getTotalIndices()]);};

test('a frame takes its budget and no more, the most urgent build first; ahead of need only when allowed',async()=>{
  const {queue,work,now}=timed(),log=[],got=[];
  queue.add('ahead',work(3,'ahead',log),{rank:AHEAD,done:x=>got.push(x)});
  queue.frame();
  assert.equal(now(),0,'not allowed yet');
  queue.add('far',work(6,'far',log),{rank:5,done:x=>got.push(x)});queue.add('near',work(6,'near',log),{rank:0,done:x=>got.push(x)});
  queue.frame({ahead:true});
  assert.equal(now(),4);assert.deepEqual(log,Array(4).fill('near'));
  queue.spent(3);queue.frame();
  assert.equal(now(),5,'what the frame already spent on ships comes off');
  queue.want('far',{rank:-1,budget:10});queue.frame();
  assert.equal(now(),12,'a raised budget, for that build only');assert.equal(got[0],'far');
  for(let i=0;i<9;i++)queue.frame({ahead:true});
  assert.deepEqual(got,['far','near','ahead']);
  assert.deepEqual(queue.stats().jobs,[]);
});

test('a build that fails, in a step or on delivery, is reported once and the others go on',async()=>{
  const {queue,errors,work}=timed(),got=[];
  const bad=queue.add('bad',(function*(){yield;throw Error('no hull');})());
  const worse=queue.add('worse',work(1,'x'),{done(){throw Error('no room');}});
  const good=queue.add('good',work(3,'good'),{rank:1,done:x=>got.push(x)});
  for(let i=0;i<9;i++)queue.frame();
  assert.deepEqual(await Promise.all([bad,worse,good]),[false,false,true]);
  assert.deepEqual(got,['good']);assert.deepEqual(errors,['bad: no hull','worse: no room']);
  const gone=queue.add('gone',work(9,'gone'),{done:x=>got.push(x)});
  queue.frame();queue.cancel('gone');
  assert.equal(await gone,false);
  const left=queue.add('left',work(9,'left'));queue.dispose();
  assert.equal(await left,false);assert.deepEqual(got,['good']);
});

test('nothing shows until the build is whole; one that is stopped leaves nothing behind',t=>{
  const {scene}=setup(t),before=scene.meshes.length,nodes=scene.transformNodes.length;let painted=0;
  const build=stepped(function*(){
    const root=new B.TransformNode('ship',scene);
    for(let i=0;i<3;i++){const mesh=B.MeshBuilder.CreateBox('part',{},scene);mesh.parent=root;yield;}
    root.texture=canvasTexture(scene,'paint',8,8,function*(){yield;painted++;});
    return root;
  });
  let steps=outOfSight(scene,build.steps()),step;
  do{step=steps.next();if(!step.done)assert.ok(scene.meshes.every(mesh=>!mesh.isEnabled()));}while(!step.done);
  assert.equal(step.value.parent,null);assert.ok(step.value.isEnabled());assert.equal(painted,1);
  step.value.dispose();
  steps=outOfSight(scene,build.steps());steps.next();steps.next();steps.return();
  assert.equal(scene.meshes.length,before);assert.equal(scene.transformNodes.length,nodes);
});

test('a texture that is needed before its turn is painted on the spot, once',t=>{
  const {scene}=setup(t);let painted=0,texture;
  const steps=outOfSight(scene,(function*(){texture=canvasTexture(scene,'paint',8,8,function*(){yield;painted++;});yield;return new B.TransformNode('ship',scene);})());
  steps.next();
  assert.equal(painted,0);
  texture.isReady();
  assert.equal(painted,1);
  steps.return(); // the build is given up; its shared texture is whole
  texture.getContext();texture.isReady();
  assert.equal(painted,1);
});

test('stations and towns built in slices are the ones built at once',t=>{
  const {scene,material}=setup(t);
  const run=steps=>{let count=0,step;do{step=steps.next();count++;}while(!step.done);assert.ok(count>2);return step.value;},whole=steps=>{for(const _ of steps);};
  for(const id of ['centauri_prime','minbar','narn','zhabar']){
    const root=()=>new B.TransformNode('port',scene),once=root(),sliced=root();
    buildPortDesign(scene,once,material,id+'-port');
    run(outOfSight(scene,(function*(){yield* buildPortDesign.steps(scene,sliced,material,id+'-port');return sliced;})()));
    assert.ok(once.getChildMeshes().length,id);
    assert.deepEqual(picture(sliced),picture(once),id);
  }
  for(const [create,...rest] of [[createCitySite,narnStyle],[createPalaceCourt]]){
    const once=create(scene,material,...rest);whole(once.dress());
    const sliced=run(outOfSight(scene,create.steps(scene,material,...rest)));whole(sliced.dress());
    assert.ok(once.root.getChildMeshes().length);
    assert.deepEqual(picture(sliced.root),picture(once.root));
  }
});

const siteOf=system=>portSites(system).find(site=>!site.surface);
const groundOf=system=>portSites(system).find(site=>site.surface);

test('a station built on the way stands there on arrival; one that is not is built within a few frames, and never half shown',async t=>{
  const {scene,material}=setup(t),{queue}=timed(),ports=createStationPorts(scene,material,{queue});
  const narn=siteOf('narn'),minbar=siteOf('minbar');
  const early=ports.prepare(minbar);
  assert.ok(early.then);
  while(queue.stats().jobs.length)queue.frame({ahead:true});
  assert.equal(await early,true);
  assert.equal(ports.prepare(minbar),false,'there already');
  assert.ok(scene.meshes.every(mesh=>!mesh.isEnabled()));
  // A painted texture never counts as loaded in this engine, so only the plain materials tell.
  const effectOf=mesh=>mesh.subMeshes[0]._getDrawWrapper(scene.activeCamera.renderPassId)?.effect;
  const plain=scene.meshes.filter(mesh=>mesh.material&&mesh.getTotalVertices()&&!mesh.material.getActiveTextures().length);
  assert.ok(plain.length&&plain.every(effectOf),'its shaders are compiled with it');
  assert.equal(ports.sync(minbar),true,'in the frame of the arrival');
  assert.ok(ports.root().isEnabled()&&!ports.pending());
  // An unforeseen arrival.
  assert.equal(ports.sync(narn),false);
  assert.ok(ports.pending()&&!ports.root());
  assert.ok(scene.meshes.every(mesh=>!mesh.isEnabled()));
  for(let i=0;i<9999&&!ports.sync(narn);i++)queue.frame();
  assert.equal(ports.current(),narn.id);assert.ok(!ports.pending());
  // Behind a port screen nobody waits.
  assert.equal(ports.sync(minbar,true,{now:true}),true);
  // A trip that goes elsewhere gives up the station it began.
  ports.prepare(narn);queue.frame({ahead:true});const meshes=scene.meshes.length;
  ports.prepare(null);
  assert.deepEqual(queue.stats().jobs,[]);assert.ok(scene.meshes.length<=meshes);
  assert.equal(ports.current(),minbar.id);
  ports.sync(null);
  assert.ok(!ports.root()&&!ports.pending());
});

test('a station that cannot be built leaves an empty sky and is not tried again',async t=>{
  const {scene,material}=setup(t),{queue,errors}=timed();let tries=0;
  const ports=createStationPorts(scene,material,{queue,build(){tries++;throw Error('no station');}}),site=siteOf('narn');
  for(let i=0;i<5;i++){ports.sync(site);queue.frame();await settle();}
  assert.equal(tries,1);assert.equal(errors.length,1);
  assert.ok(!ports.root()&&!ports.pending());assert.equal(ports.prepare(site),false);
});

test('a town shows when it is whole, keeps its old look until the new one is, and is finished at once for a pilot on top of it',async t=>{
  const {scene,material}=setup(t),{queue}=timed(),made=[];
  const town={steps:function*(scene){
    const root=new B.TransformNode('town',scene);root.setEnabled(false);yield;yield;
    const town={root,look:undefined,placed:null,dressed:look=>town.look===(look??'whole'),*dress(look){yield;yield;town.look=look??'whole';},place(pose){town.placed=pose;},frame(){}};
    made.push(town);return town;
  }};
  const site=groundOf('narn'),sites=createGroundSites(scene,material,material,{queue,sites:{oldcity:town}}),kilo=sites.roots().length;
  const frames=(look,options)=>{sites.place(site,look,options);queue.frame();};
  sites.place(site);
  assert.equal(sites.roots().length,kilo,'nothing there yet');
  for(let i=0;i<9;i++)frames();
  assert.equal(sites.roots().length,kilo+1);assert.ok(made[0].placed);assert.equal(made[0].look,'whole');
  const burning={portId:site.id,look:'burning'};
  sites.place(site,burning);
  assert.ok(made[0].placed);assert.equal(made[0].look,'whole','the old look stays');
  for(let i=0;i<9;i++)frames(burning);
  assert.equal(made[0].look,'burning');assert.equal(made.length,1);
  sites.place(null);
  assert.equal(made[0].placed,null);
  scene.activeCamera.position.set(site.x,site.y+300,site.z);scene.activeCamera.computeWorldMatrix(true);
  sites.place(site,{portId:site.id,look:'ruined'});
  assert.equal(made[0].look,'ruined');
});

test('a moon is painted once and kept; one asked for ahead does not wait for the next trip when the pilot is already there',async t=>{
  const {scene}=setup(t),queue=sceneBuilds(scene);let reads=0,closed=0,arrive;
  const moons=greyAlbedos(scene,null,()=>{reads++;return new Promise(done=>{arrive=()=>done({close(){closed++;}});});});
  const painted=async()=>{arrive();for(let i=0;i<40;i++){await settle();queue.frame();}};
  const ahead=moons.make('Luna','basalt',{rank:AHEAD});
  const now=moons.make('Luna','basalt',{rank:3}); // the pilot arrives while the picture is still on its way
  await painted();await Promise.all([ahead,now]);
  assert.ok(moons.has('Luna'));assert.equal(reads,1);assert.equal(closed,1);
  const worn=moons.take('Luna');
  assert.equal(moons.take('Luna'),worn,'two moons of one name share it');
  assert.ok(moons.release(worn)&&moons.release(worn));assert.ok(moons.has('Luna'),'kept for the next visit');
  moons.take('Luna');
  for(let i=0;i<9;i++){const job=moons.make('moon '+i,'basalt',{rank:3});await painted();await job;}
  assert.equal(Array.from({length:9},(_,i)=>'moon '+i).filter(moons.has).length,3,'bounded');
  assert.ok(moons.has('Luna'),'never one that is in the sky');
  assert.equal(moons.release({}),false);
});

test('a hull no ship has yet is built nearest first, a ship that is watched does not wait, and a broken hull costs one report',async t=>{
  const {scene}=setup(t),{queue,errors,work}=timed(),order=[];
  const templates=createHullTemplates(scene,(_,id,name)=>{order.push(id);if(id==='dagkar')throw Error('no dagkar');return B.MeshBuilder.CreateBox(name,{},scene);},queue),traffic=new Map();
  const attachments=createNpcAttachments(scene,{queue,update(){},missing:t=>templates.missing(t.hullId),prepare:(id,want)=>templates.prepareFleetLater(id,want),
    build:(roots,ship)=>templates.fleetHull(ship.hullId,ship.id)});
  const ship=(hullId,z)=>({id:hullId,name:hullId,x:0,y:0,z,hullId}),ranks={pilot:{x:0,y:0,z:0},critical:new Set(),detonated:new Set(),focus:[]};
  const fleet=[ship('octurion',9000),ship('sharlin',900),ship('dagkar',500),ship('gquan',2000)];
  attachments.sync(traffic,fleet,ranks);
  assert.ok(attachments.nearPending(ranks.pilot));
  attachments.frame(ranks.pilot,'gquan');
  assert.deepEqual(order,['gquan'],'the target, at once');
  for(let i=0;i<12;i++){queue.frame();await settle();attachments.frame(ranks.pilot,'gquan');}
  assert.deepEqual(order,['gquan','dagkar','sharlin','octurion']);
  assert.deepEqual(errors,['hull dagkar: no dagkar']);
  assert.equal(attachments.stats().pending,1);assert.ok(!attachments.nearPending(ranks.pilot),'nothing to wait for');
  // A ship that cannot wait finishes what was begun.
  templates.prepareLater('slow',{steps:()=>work(5,B.MeshBuilder.CreateBox('slow',{},scene))},{rank:AHEAD});
  assert.equal(templates.prepare('slow',()=>assert.fail('built twice')),true);
  assert.ok(templates.has('slow'));
});
