// Getting the next system ready while the pilot travels: which trip, which hulls and terrains, one job at a time, and nothing left behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import * as B from '@babylonjs/core/Legacy/legacy.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {createArrivalPreload,likelyHulls,systemTerrain,tripOf} from './arrival-preload.js';
import {TERRAINS,createTerrainTextures,terrainFiles} from './terrain-textures.js';
import {createHullTemplates} from './hull-templates.js';
import {createRegion} from '../../packages/sim/regional.mjs';
import {systemNames,systemProfiles} from '../../packages/sim/galaxy-sortie.mjs';

const me=extra=>[{id:'me',...extra}];
const lane=(to,extra)=>({systemId:'epsilon',pilots:me(),hyper:{exit:{id:to},destinationId:to,...extra}});
const landed=(systemId,extra)=>({systemId,pilots:me(extra)});

test('the trip follows the exit of the lane, a one-jump gate, and nothing else',()=>{
  assert.deepEqual(tripOf(lane('minbar'),'me'),{system:'minbar',leg:'lane',fight:false,crossing:false});
  assert.equal(tripOf(lane('minbar',{exit:{id:'wayfarer'}}),'me').system,'wayfarer','dropping out early');
  assert.ok(tripOf(lane('minbar',{combat:{active:true}}),'me').fight);
  const gate={systemId:'epsilon',course:{destination:'new_harbor',next:{id:'new_harbor',hops:1}}};
  const staged={gateStage:{destination:'new_harbor'}};
  assert.equal(tripOf({...gate,pilots:me()},'me'),null,'a plotted course alone goes nowhere');
  assert.equal(tripOf({...gate,pilots:me(staged)},'me').system,'new_harbor');
  assert.equal(tripOf({...gate,pilots:me({jump:{phase:'charging'}})},'me').crossing,false);
  assert.ok(tripOf({...gate,pilots:me({jump:{phase:'crossing'}})},'me').crossing);
  assert.equal(tripOf({...gate,course:{next:{id:'new_harbor',hops:4}},pilots:me(staged)},'me'),null,'a long trip has a lane');
  assert.equal(tripOf({systemId:'epsilon',pilots:me({jump:{phase:'charging'}})},'me','new_harbor').system,'new_harbor','no course: the staged gate stands');
  for(const lost of [{docked:true},{disabled:true},{trainingRecoverySeconds:4},{jump:{phase:'arriving'}}])
    assert.equal(tripOf({...lane('minbar'),hyper:lost.jump?null:lane('minbar').hyper,pilots:me(lost)},'me'),null);
  // Two pilots of one wing: each client reads its own snapshot and its own seat.
  assert.equal(tripOf(lane('minbar'),'somebody else'),null);
});

test('the guess names the ships a new campaign really has on station, surest first',()=>{
  const region=createRegion();
  for(const id of ['epsilon','minbar','new_harbor','narn','centauri_prime','sol']){
    const guess=likelyHulls(id),standing=new Set(region.get(id).fleetWaves.filter(w=>w.standing).flatMap(w=>w.members.map(m=>m.hullId)));
    assert.ok(standing.size,id);
    assert.deepEqual(new Set(guess.slice(0,standing.size)),standing,id);
    for(const wave of region.get(id).fleetWaves)for(const craft of wave.members)assert.ok(guess.includes(craft.hullId),id+' '+craft.hullId);
    assert.equal(new Set(guess).size,guess.length);
  }
  assert.notDeepEqual(likelyHulls('narn',2260),likelyHulls('narn',2258),'an occupied system expects the occupier');
  assert.deepEqual(likelyHulls('nowhere'),[]);
  for(const id of Object.keys(systemNames))assert.ok(TERRAINS.includes(systemTerrain(id,systemProfiles[id].culture)));
});

function rig({hulls={minbar:['nial','sharlin','torotha'],narn:['frazi']},slow=false,prepareHull,...places}={}){
  const log=[],errors=[];let held=[],left=0,finish=null,now=0;
  const images={
    hold(terrains){if(String(terrains)!==String(held))log.push('hold '+terrains);left=terrains.filter(t=>!held.includes(t)).length*2;held=terrains;},
    loadNext(){if(!left)return false;left--;log.push('image');return slow?new Promise(done=>{finish=done;}):Promise.resolve();},
  };
  const queue=createArrivalPreload({images,hullsFor:id=>hulls[id]??[],skyTerrains:id=>id==='sol'?['basalt','desert']:[],
    prepareHull:prepareHull??(id=>{log.push(id);return Promise.resolve(true);}),onError:error=>errors.push(error),...places});
  return {log,errors,queue,held:()=>held,finish:()=>finish?.(),
    async run(state,ms,frameMs=16){for(const end=now+ms;now<end;){
      now+=frameMs;const before=log.filter(x=>!x.startsWith('hold')).length;
      this.ahead=queue.frame(state,'me',now,frameMs);
      assert.ok(log.filter(x=>!x.startsWith('hold')).length-before<=1,'one job a frame');
      await Promise.resolve();await Promise.resolve();await Promise.resolve();
    }}};
}

test('images first, then hulls, with clear frames between; done means done',async()=>{
  const r=rig();
  await r.run(lane('minbar'),500);
  assert.deepEqual(r.log,['hold ice'],'the lane settles first');
  await r.run(lane('minbar'),15000);
  assert.deepEqual(r.log,['hold ice','image','image','nial','sharlin','torotha']);
  await r.run(landed('minbar'),1000);
  assert.deepEqual(r.held(),['ice'],'the planet still has to take them over');
  await r.run(landed('minbar'),10000);
  assert.deepEqual(r.held(),[]);
  assert.equal(r.log.filter(x=>x==='nial').length,1);
  assert.deepEqual(r.errors,[]);
});

test('a one-jump trip gets its images during the crossing and its hulls before it',async()=>{
  const at=extra=>({systemId:'epsilon',course:{next:{id:'narn',hops:1}},pilots:me(extra)}),staged=at({gateStage:{destination:'narn'}});
  const calm=rig();
  await calm.run(staged,15000);
  assert.deepEqual(calm.log,['hold desert','image','image','frazi']);
  const rushed=rig();
  await rushed.run(at({jump:{phase:'crossing'}}),15000);
  assert.deepEqual(rushed.log,['hold desert','image','image']);
});

test('a changed exit, a lost ship and a fight each stop the old work',async()=>{
  const r=rig({slow:true});
  await r.run(lane('minbar'),4000);
  assert.deepEqual(r.log,['hold ice','image'],'waits for the image on its way');
  await r.run(lane('narn'),1000);
  assert.deepEqual(r.held(),['desert']);
  r.finish();
  await r.run(lane('narn'),2000);r.finish();await r.run(lane('narn'),2000);r.finish();
  await r.run(lane('narn',{combat:{active:true}}),6000);
  assert.ok(!r.log.includes('frazi'),'not in a fight');
  await r.run(lane('narn'),6000);
  assert.ok(r.log.includes('frazi') && !r.log.includes('nial'));
  await r.run({...lane('minbar'),pilots:me({disabled:true})},100);
  assert.deepEqual(r.held(),[]);
  const jobs=r.log.length;
  await r.run({...lane('minbar'),pilots:me({docked:true}),hyper:null},9000);
  assert.equal(r.log.length,jobs);
});

test('a hull that cannot be built is reported once and the rest go on; a disposed view does nothing',async()=>{
  const built=[],r=rig({prepareHull(id){if(id==='nial')throw Error('no nial');built.push(id);return Promise.resolve(true);}});
  await r.run(lane('minbar'),15000);
  await r.run(landed('minbar'),9000);
  await r.run(lane('minbar'),15000);
  assert.equal(r.errors.length,1);
  assert.deepEqual([...new Set(built)],['sharlin','torotha']);
  assert.deepEqual(r.queue.stats().failed,['nial']);
  r.queue.dispose();
  const count=built.length;
  await r.run(lane('narn'),15000);
  assert.equal(built.length,count);
  assert.deepEqual(r.held(),[]);
});

test('a trip builds a limited number of hulls, and a slow machine still gets them',async()=>{
  const many=Array.from({length:30},(_,i)=>'hull-'+i),r=rig({hulls:{minbar:many}});
  await r.run(lane('minbar'),120000,50);
  const built=r.log.filter(x=>x.startsWith('hull-'));
  assert.ok(built.length>1 && built.length<many.length);
  assert.deepEqual(built,many.slice(0,built.length));
  const none=rig({hulls:{minbar:many},prepareHull:()=>false});
  await none.run(lane('minbar'),15000);
  assert.deepEqual(none.queue.stats().built,[],'everything there already');
});

test('the moons and the station come before the ships, the town after them, and a trip that ends lets them go',async()=>{
  const place=name=>system=>{log.push(name+' '+system);return system==='minbar'&&Promise.resolve();};let gone=0;
  const r=rig({first:[place('moon'),place('station')],last:[place('town')],forget:()=>gone++}),{log}=r;
  await r.run(lane('minbar'),15000);
  assert.deepEqual(log,['hold ice','image','image','moon minbar','station minbar','nial','sharlin','torotha','town minbar']);
  assert.ok(r.ahead);
  await r.run(lane('minbar',{combat:{active:true}}),100);
  assert.equal(r.ahead,false,'nothing is built ahead in a fight, not even the rest of a started build');
  gone=0;
  await r.run(landed('minbar'),1000);
  assert.equal(gone,0,'arrived: the station is about to be used');
  assert.equal(r.ahead,false,'what is still missing is now asked for by the scene');
  await r.run({...lane('narn'),pilots:me({disabled:true})},100);
  assert.ok(gone);
});

test('a hull that fails in one of its later steps is not tried again',async()=>{
  const asked=[],r=rig({prepareHull:id=>{asked.push(id);return Promise.resolve(id!=='nial');}});
  await r.run(lane('minbar'),15000);await r.run(landed('minbar'),9000);await r.run(lane('minbar'),15000);
  assert.equal(asked.filter(id=>id==='nial').length,1);
  assert.deepEqual(r.queue.stats().failed,['nial']);
  assert.deepEqual([...r.queue.stats().built],['sharlin','torotha']);
});

test('a hull template is built once, ahead or on demand',t=>{
  const engine=new NullEngine(),scene=new B.Scene(engine);t.after(()=>engine.dispose());
  let builds=0;
  const templates=createHullTemplates(scene,(_,id,name)=>{builds++;return B.MeshBuilder.CreateBox(name,{},scene);});
  assert.equal(templates.prepareFleet('sharlin'),true);
  assert.equal(templates.prepareFleet('sharlin'),false);
  assert.ok(scene.meshes.every(mesh=>!mesh.isEnabled()),'nothing to see');
  assert.ok(templates.fleetHull('sharlin','first').isEnabled());
  assert.equal(builds,1);
  assert.equal(templates.prepareFleet('cargo'),false,'a hull with its own moving parts has no template');
  assert.equal(builds,1);
  scene.dispose();
  assert.equal(templates.size,0);
});

// NullEngine never frees a texture and never fails to load one; the real engine does both.
function space(t){
  const engine=new NullEngine(),scene=new B.Scene(engine),missing=new Set(),make=engine.createTexture.bind(engine);
  engine.getCaps().maxTextureSize=8192;
  engine._releaseTexture=image=>{const list=engine.getLoadedTexturesCache(),i=list.indexOf(image);if(i>=0)list.splice(i,1);};
  engine.createTexture=(url,...rest)=>{
    if(!missing.has(url))return make(url,...rest);
    const image=make('missing',...rest.slice(0,4),null);
    image.isReady=false;setTimeout(()=>rest[5]?.('missing'));
    return image;
  };
  t.after(()=>{scene.dispose();engine.dispose();});
  return {engine,scene,missing,images:()=>engine.getLoadedTexturesCache().map(image=>image.url).filter(url=>/webp|png|jpg/.test(url)).sort()};
}
const urls=Object.fromEntries(TERRAINS.flatMap(terrain=>terrainFiles(terrain,true)).flatMap(({names})=>names).map(name=>['./terrain/'+name,name]));
const settle=()=>new Promise(done=>setTimeout(done,25));

test('held images are shared with the planet, one at a time, and let go when the destination changes',async t=>{
  const {scene,images}=space(t),closed=[];
  const store=createTerrainTextures(scene,urls,async url=>({url,close:()=>closed.push(url)}));
  store.hold(['ice']);
  assert.equal(store.ready('ice'),null);
  let jobs=0;for(let job;(job=store.loadNext());jobs++)await job;
  assert.equal(jobs,terrainFiles('ice',true).length);
  assert.deepEqual(images(),['ice-ground.png','ice-orbit-4k.webp','ice-relief-2k.png']);
  assert.equal(closed.length,jobs,'decoded copies are not kept');
  const planet=store.ready('ice');
  assert.equal(images().length,jobs,'no second copy');
  store.hold(['ocean']);
  assert.equal(images().length,jobs,'the planet still uses them');
  planet.forEach(texture=>texture.dispose());
  assert.deepEqual(images(),[]);
  const late=store.loadNext();
  store.hold(['desert']);
  await late;
  assert.deepEqual(images(),[],'an image that comes too late is not kept');
  store.hold([]);
  assert.equal(store.loadNext(),false);
  assert.deepEqual(store.stats(),{terrains:[],images:0,bytes:0});
});

test('a planet that needs an image already on its way waits for it instead of loading it again',async t=>{
  const {scene}=space(t);let reads=0;
  const store=createTerrainTextures(scene,urls,async()=>{reads++;await settle();return {close(){}};});
  store.hold(['ice']);
  const job=store.loadNext(),texture=await store.load(terrainFiles('ice',true)[0]);
  await job;
  assert.equal(reads,1);
  assert.ok(texture.isReady());
});

test('an image that will not decode loads the old way, and a missing one falls back to the next file',async t=>{
  const {scene,missing,images}=space(t);
  const store=createTerrainTextures(scene,urls,async()=>{throw Error('no decoder');});
  missing.add('ice-orbit-4k.webp');
  store.hold(['ice']);
  for(let job;(job=store.loadNext());)await job;
  assert.deepEqual(images(),['ice-ground.png','ice-orbit-2k.webp','ice-relief-2k.png']);
  assert.ok(store.ready('ice'));
  for(const {names} of terrainFiles('basalt',true))for(const name of names)missing.add(name);
  store.hold(['basalt']);
  for(let job;(job=store.loadNext());)await job;
  assert.equal(store.ready('basalt'),null);
});

test('small-texture hardware never asks for the 4K image',()=>{
  assert.ok(terrainFiles('ice',true).some(({names})=>names.some(name=>/4k/.test(name))));
  assert.ok(!terrainFiles('ice',false).some(({names})=>names.some(name=>/4k/.test(name))));
});

test('scene disposal in the middle of a load leaves no texture behind',async t=>{
  const {scene,images}=space(t);let release;
  const store=createTerrainTextures(scene,urls,()=>new Promise(done=>{release=()=>done({close(){}});}));
  const queue=createArrivalPreload({images:store,prepareHull:()=>false});
  queue.frame(lane('minbar'),'me',0,16);queue.frame(lane('minbar'),'me',9000,16);
  await settle();
  assert.ok(release,'one is on its way');
  queue.dispose();scene.dispose();release();
  await settle();
  assert.deepEqual(images(),[]);
});

test('the planet of the last system never shows in the next one',async t=>{
  const hooks=registerHooks({load(url,context,next){
    const module=next(url,context);
    if(url.endsWith('/planet-body.js'))module.source=String(module.source).replace(/import\.meta\.glob\([^\n]*\)/,JSON.stringify(urls));
    return module;
  }});
  t.after(()=>hooks.deregister());
  const {createPlanetBody,sceneTerrains}=await import('./planet-body.js');
  const {engine,scene,missing}=space(t);
  const camera=new B.FreeCamera('eye',B.Vector3.Zero(),scene),key=new B.DirectionalLight('sun',B.Vector3.Down(),scene);
  const body=createPlanetBody(B,scene,{engine,camera,key,name:'planet',radius:10,position:{x:0,y:0,z:50},segments:4,terrain:'desert',atmosphere:{}});
  const shown=()=>body.meshes().every(mesh=>mesh.layerMask!==0),picture=()=>body.material.diffuseTexture?.name;
  assert.ok(shown());
  await settle();await settle();
  assert.match(picture(),/desert/);
  body.setSurface('ice',.3);
  assert.ok(!shown(),'hidden, not wrong');
  await settle();await settle();
  assert.ok(shown());assert.match(picture(),/ice/);
  const store=sceneTerrains(scene);
  store.hold(['ocean']);for(let job;(job=store.loadNext());)await job;
  body.setSurface('ocean',.6);
  assert.ok(shown());assert.match(picture(),/ocean/,'in the same frame');
  assert.equal(body.material.diffuseTexture.uOffset,.6);
  store.hold([]);
  assert.ok(body.material.diffuseTexture.isReady());
  for(const {names} of terrainFiles('basalt',true))for(const name of names)missing.add(name);
  body.setSurface('basalt',0);
  await settle();await settle();await settle();
  assert.ok(shown());assert.match(picture(),/ocean/,'as before when the new one cannot load');
  const count=scene.textures.length;
  body.dispose();
  assert.ok(scene.textures.length<count);
});
