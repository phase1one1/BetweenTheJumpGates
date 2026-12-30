import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import * as Babylon from '@babylonjs/core';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import {createBodyStrikeView} from './body-strike-view.js';
import {sceneBuilds} from './build-queue.js';
import {BREAK} from './shatter-plan.mjs';
import {CELLS,SIZE,bakeGrain,grainCode} from './shatter-grain.js';
import {SHATTER_SECONDS} from '../../packages/sim/body-strike.mjs';

class TestTexture extends Babylon.RawTexture {
  constructor(name,size,scene){super(new Uint8Array(4),1,1,Babylon.Engine.TEXTUREFORMAT_RGBA,scene);}
  getContext(){return {createRadialGradient:()=>({addColorStop(){}}),fillRect(){},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};}
  update(){}
}
// Only the classes the game itself passes in (scene.js): anything else is undefined there.
const given=readFileSync(new URL('./scene.js',import.meta.url),'utf8').match(/^const B = \{([^}]+)\}/m)[1].split(',').map(name=>name.trim());
const B={...Object.fromEntries(given.map(name=>[name,Babylon[name]])),DynamicTexture:TestTexture};
const wound=[.05,.423,-.905],R=3800,CHARGE=10;
function stage(t){
  const engine=new Babylon.NullEngine(),scene=new Babylon.Scene(engine);t.after(()=>{scene.dispose();engine.dispose();});
  scene.activeCamera=new Babylon.FreeCamera('eye',new Babylon.Vector3(3500,740,-9000),scene);
  const planet=Babylon.MeshBuilder.CreateSphere('planet',{diameter:2*R,segments:24},scene),atmosphere=new Babylon.Mesh('atmosphere',scene);
  planet.material=new Babylon.StandardMaterial('ground',scene);
  const shakes=[],view=createBodyStrikeView(B,scene,{planet,atmosphere,body:{x:0,y:0,z:0,radius:R},sunDirection:()=>new Babylon.Vector3(1,0,0),onShake:v=>shakes.push(v)});
  const from=wound.map(v=>Math.round(v*9200)),shown=()=>scene.meshes.filter(mesh=>mesh.isEnabled()&&mesh.isVisible&&mesh.getTotalVertices()>0).map(mesh=>mesh.name);
  const at=(age,seconds=age)=>view.sync({bodyStrikes:[{id:'a',kind:'shatter',charge:CHARGE,name:'Ventari',age,from}],bodyShattered:{name:'Ventari',wound}},seconds);
  return {scene,view,planet,atmosphere,shakes,shown,at,build(){sceneBuilds(scene).finish('breaking planet');},meshes:()=>scene.meshes.length};
}

test('no declaration in the shaders carries a comment that Babylon would cut in two',()=>{
  for(const file of ['shatter-shaders.js','shatter-blast-view.js'])for(const line of readFileSync(new URL('./'+file,import.meta.url),'utf8').split('\n')){
    if(!/^\s*(attribute|uniform|varying)\s/.test(line))continue;
    assert.ok(!(line.split('//')[1]??'').includes(';'),file+': '+line.trim());
    if(/^\s*attribute/.test(line))assert.ok(!line.includes('//'),file+': '+line.trim());
  }
});
test('the baked noise repeats without a seam, spreads like the noise it stands for, and comes in short steps',()=>{
  const steps=bakeGrain();let made,count=0;while(!(made=steps.next()).done)count++;
  const data=made.value,at=(x,y,z,c)=>data[4*(z*SIZE*SIZE+y*SIZE+x)+c];assert.equal(data.length,4*SIZE**3);assert.ok(count>SIZE/3);
  // The smooth noise: a step over the border is no greater than one inside.
  let inside=0,border=0;for(let a=0;a<SIZE;a++)for(let b=0;b<SIZE;b++){
    for(const [p,q] of [[[31,a,b],[32,a,b]],[[a,31,b],[a,32,b]],[[a,b,31],[a,b,32]]])inside=Math.max(inside,Math.abs(at(...p,2)-at(...q,2)));
    for(const [p,q] of [[[SIZE-1,a,b],[0,a,b]],[[a,SIZE-1,b],[a,0,b]],[[a,b,SIZE-1],[a,b,0]]])border=Math.max(border,Math.abs(at(...p,2)-at(...q,2)));
  }
  assert.ok(border<=inside*1.25&&border<255/(SIZE/CELLS)*2,border+' '+inside);
  for(let c=0;c<4;c++){let sum=0,square=0;for(let i=c;i<data.length;i+=4){sum+=data[i];square+=data[i]**2;}const n=SIZE**3,mean=sum/n,spread=Math.sqrt(square/n-mean*mean)/255;assert.ok(Math.abs(mean/255-.5)<.03&&spread>.08&&spread<.2,c+': '+mean+' '+spread);}
  assert.ok(grainCode(true).includes('sampler3D')&&!grainCode(false).includes('sampler3D'));
});
test('every part that is drawn has bounds to be sorted by, at every quality: without them Babylon stops the frame',t=>{
  for(const quality of ['high','medium','low']){
    const s=stage(t);s.scene.metadata={quality};s.view.sync({bodyStrikeAhead:wound},0);s.build();let fewer=0;
    for(const age of [CHARGE+2,CHARGE+BREAK+.05,CHARGE+BREAK+1,CHARGE+BREAK+5]){
      s.at(age);
      for(const mesh of s.scene.meshes)if(mesh.isEnabled()&&mesh.getTotalVertices())for(const part of mesh.subMeshes){assert.ok(part.getBoundingInfo()?.boundingSphere,quality+' '+age+' '+mesh.name);if(!part.IsGlobal)fewer++;}
    }
    assert.ok(fewer>0);
  }
});
test('the walls are drawn from the nearest piece to the furthest, and every part of them once',t=>{
  const s=stage(t);s.view.sync({bodyStrikeAhead:wound},0);s.build();s.at(CHARGE+BREAK+8);
  const walls=s.scene.getMeshByName('broken crust'),first=walls.subMeshes[0].indexStart;assert.equal(walls.subMeshes.length,16);
  assert.equal(walls.subMeshes.reduce((n,part)=>n+part.indexCount,0),walls.getTotalIndices());
  s.scene.activeCamera.position.scaleInPlace(-1);s.scene.activeCamera.computeWorldMatrix(true);s.at(CHARGE+BREAK+8.1);
  assert.notEqual(walls.subMeshes[0].indexStart,first);assert.equal(new Set(walls.subMeshes.map(part=>part.indexStart)).size,16);
});
test('the scene is built ahead, out of sight, and the strike itself builds nothing but the small stones',t=>{
  const s=stage(t);
  s.view.sync({bodyStrikeAhead:wound},0);s.build();
  assert.ok(s.view.state().built);assert.deepEqual(s.shown(),['planet']);
  s.at(1);const before=s.meshes();
  for(const age of [5,CHARGE+.1,CHARGE+3,CHARGE+BREAK-.1])s.at(age);
  for(const age of [CHARGE+BREAK+.1,CHARGE+BREAK+3.2])s.at(age); // the small stones come with the break
  const stones=s.scene.meshes.filter(mesh=>/asteroid/i.test(mesh.name)).length;assert.equal(s.meshes(),before+stones);assert.deepEqual(sceneBuilds(s.scene).stats().jobs,[]);
});
test('every stage shows what belongs to it, at whatever age a pilot joins',t=>{
  const s=stage(t);s.view.sync({bodyStrikeAhead:wound},0);s.build();
  const stages={charge:[4,['planet'],['planet-killing beam','molten core']],beam:[CHARGE+1.5,['planet','planet-killing beam','breaking surface'],['molten core']],
    bulge:[CHARGE+6,['planet piece 0','molten core','broken crust','planet-killing beam'],['planet']],instant:[CHARGE+BREAK+.2,['light of the cracks','glowing stones','fire of the break','torn crust','strike flare burst'],['planet','dust of the front']],
    pieces:[CHARGE+12,['breaking surface','molten core','broken crust','torn crust'],['planet','planet piece 0','planet-killing beam','strike flare burst']]};
  let clock=0;
  for(const order of [['charge','beam','bulge','instant','pieces'],['pieces','charge','instant','bulge','beam']])for(const name of order){
    const [age,yes,no]=stages[name];s.at(age,clock+=50);const shown=s.shown();
    for(const mesh of yes)assert.ok(shown.includes(mesh),name+' shows '+mesh);
    for(const mesh of no)assert.ok(!shown.includes(mesh),name+' hides '+mesh);
  }
});
test('the pieces lie exactly where the globe was: same corners, same place on the map',t=>{
  const s=stage(t);s.view.sync({bodyStrikeAhead:wound},0);s.build();s.at(CHARGE+3.61);
  const globe=Babylon.MeshBuilder.CreateSphere('globe',{diameter:2,segments:48},s.scene),p=globe.getVerticesData('position'),uv=globe.getVerticesData('uv');
  const byPlace=[];for(let i=0;i<p.length/3;i++)if(Math.abs(p[3*i+1])<.95&&uv[2*i]>.01&&uv[2*i]<.99)byPlace.push([p[3*i],p[3*i+1],p[3*i+2],uv[2*i],uv[2*i+1]]);
  let checked=0;
  for(let k=0;k<16;k+=5){
    const piece=s.scene.getMeshByName('planet piece '+k),q=piece.getVerticesData('position'),w=piece.getVerticesData('uv');
    for(let i=0;i<q.length/3;i+=60){
      const near=byPlace.reduce((best,v)=>{const d=Math.hypot(v[0]-q[3*i],v[1]-q[3*i+1],v[2]-q[3*i+2]);return d<best.d?{d,v}:best;},{d:9});
      if(near.d>.03||w[2*i]<.02||w[2*i]>.98)continue;
      assert.ok(Math.abs(near.v[3]-w[2*i])<.03&&Math.abs(near.v[4]-w[2*i+1])<.03,'map place '+[near.v[3],w[2*i],near.v[4],w[2*i+1]]);checked++;
    }
    const corner=Babylon.Vector3.TransformCoordinates(Babylon.Vector3.FromArray(q),piece.computeWorldMatrix(true));
    assert.ok(Math.abs(corner.length()-R)<2);
  }
  assert.ok(checked>10);
});
test('pieces, walls and surface move together while the field turns',t=>{
  const s=stage(t);s.view.sync({bodyStrikeAhead:wound},0);s.build();
  for(let age=CHARGE+BREAK;age<CHARGE+SHATTER_SECONDS;age+=.5)s.at(age);
  const surface=s.scene.getMeshByName('breaking surface'),material=surface.material,data=surface.getVerticesData('data'),p=surface.getVerticesData('position');
  const {turns,places}={turns:material._vectors4Arrays.turns,places:material._vectors4Arrays.places},piece=s.scene.getMeshByName('planet piece 3');
  const i=[...Array(data.length/2).keys()].find(n=>data[2*n]===3&&data[2*n+1]===0),v=new Babylon.Vector3(p[3*i],p[3*i+1],p[3*i+2]);
  const q=new Babylon.Quaternion(...turns.slice(12,16)),local=v.applyRotationQuaternion(q).add(new Babylon.Vector3(...places.slice(12,15)));
  const joined=Babylon.Vector3.TransformCoordinates(local,surface.computeWorldMatrix(true)),own=Babylon.Vector3.TransformCoordinates(v,piece.computeWorldMatrix(true));
  assert.ok(Babylon.Vector3.Distance(joined,own)<1,joined+' '+own);
});
test('the strike ends as the field that a pilot who comes back finds, and the shock shakes a pilot once',t=>{
  const s=stage(t);s.view.sync({bodyStrikeAhead:wound},0);s.build();
  for(let age=0;age<=CHARGE+SHATTER_SECONDS;age+=.1)s.at(age);
  assert.equal(s.shakes.length,1);
  const last=s.shown(),place=s.scene.getMeshByName('planet piece 2').position.clone();
  s.view.sync({bodyShattered:{name:'Ventari',wound}},CHARGE+SHATTER_SECONDS+.1);
  assert.ok(Babylon.Vector3.Distance(place,s.scene.getMeshByName('planet piece 2').position)<40,'no jump');
  assert.deepEqual(s.shown().filter(name=>!/asteroid|thrown|flare/.test(name)),last.filter(name=>!/asteroid|thrown|flare/.test(name)));
  assert.equal(s.shakes.length,1);
});
test('the parts are let go once no strike is planned, and kept while one is',t=>{
  const s=stage(t);s.view.sync({bodyStrikeAhead:wound},0);s.build();
  s.view.sync({bodyStrikeAhead:wound},500);assert.ok(s.view.state().built);
  s.view.sync({},501);s.view.sync({},520);assert.ok(s.view.state().built,'a short gap keeps them');
  s.view.sync({},540);assert.ok(!s.view.state().built);assert.equal(s.scene.getMeshByName('planet piece 0'),null);
});
test('a pilot who joins after the front has passed feels nothing, and everything is disposed',t=>{
  const s=stage(t),before=s.scene.meshes.length+s.scene.materials.length;
  s.at(CHARGE+BREAK+14);s.build();s.at(CHARGE+BREAK+14.1);
  assert.equal(s.shakes.length,0);assert.ok(s.shown().includes('molten core'));
  s.view.dispose();assert.equal(s.scene.meshes.length+s.scene.materials.length,before);assert.ok(s.planet.isVisible);
});
