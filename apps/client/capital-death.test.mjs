import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {shipBlastProfile} from '../../packages/sim/ship-blast.mjs';
import {createImpactEffects} from './impact-effects.js';
import {MAX_FIRES,burnsLikeSteel,firesAlight,fireScale,sectionPower,shownDamage} from './capital-damage.mjs';
import {WRECK_LIFE,createWreckBudget,wreckPresence,wreckTumble} from './wreck-motion.mjs';

test('fires follow the published hull fraction and grow until the end',()=>{
  const at=share=>firesAlight(shownDamage({hull:share*400,maxHull:400}));
  assert.equal(at(1),0);assert.equal(at(.6),0);
  assert.ok(at(.4)>0&&at(.4)<at(.15)&&at(.15)<=at(.02));
  assert.equal(at(.02),MAX_FIRES);
  assert.ok(fireScale(.95)>fireScale(.6));
  assert.equal(shownDamage({hull:400,maxHull:400,disabled:true}),0,'a derelict with a whole hull does not burn');
  assert.ok(shownDamage({hull:400,maxHull:400,crippled:true,shownHull:.2})>.7);
  assert.equal(shownDamage({hull:40,maxHull:400,shrouded:true}),0);
  assert.equal(shownDamage({}),0);
});

test('grown ships never burn like steel',()=>{
  for(const id of ['shadow-vessel','shadow-planet-killer','vorlon-transport','vorlon-planet-killer','dark-ship',undefined])assert.equal(burnsLikeSteel(id),false,String(id));
  for(const id of ['omega','octurion','gquan','sharlin','nova'])assert.ok(burnsLikeSteel(id),id);
});

test('a failing section stutters briefly, then stays dark',()=>{
  assert.equal(sectionPower(-2.9,-1,3),1);
  for(let age=-1;age<0;age+=.05)assert.equal(sectionPower(age,-1,3),0);
});

test('wreckage thins out before the view reaches it and always ends',()=>{
  const seen={age:30,distance:900,reach:80};
  assert.equal(wreckPresence(seen),1);
  assert.equal(wreckPresence({...seen,distance:70}),0);
  assert.ok(wreckPresence({...seen,distance:120})<1);
  assert.equal(wreckPresence({...seen,age:WRECK_LIFE}),0);
  assert.equal(wreckPresence({...seen,distance:9000}),0);
  assert.equal(wreckPresence({...seen,retiredAt:20}),0);
  const rate=age=>(wreckTumble(age+.01)-wreckTumble(age))/.01;
  assert.ok(Math.abs(rate(3.98)-rate(4.02))<.02&&rate(40)<rate(1)/2);
});

test('the wreck budget retires settled wrecks first and never exceeds its cap',()=>{
  const budget=createWreckBudget(2),a=budget.admit(),b=budget.admit();
  assert.equal(budget.admit(),null,'two ships still breaking up leave no room');
  a.age=30;b.age=20;
  const c=budget.admit();
  assert.ok(c);assert.equal(a.retiredAt,30);assert.equal(b.retiredAt,Infinity);
  a.release();a.release();assert.equal(budget.size,2);
});

function stage(t,quality='high'){
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>{scene.dispose();engine.dispose();});
  engine.createCanvas=(width,height)=>{
    const ctx={clearRect(){},createRadialGradient:()=>({addColorStop(){}}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},
      beginPath(){},moveTo(){},lineTo(){},stroke(){},fillRect(){}};
    return {width,height,getContext:()=>ctx};
  };
  scene.metadata={celestialDetail:quality==='high',transitLighting:quality!=='low'};
  scene.activeCamera=new FreeCamera('chase',new Vector3(0,0,-900),scene);
  const roots=new Map(),plating=new StandardMaterial('plating',scene),windows=new StandardMaterial('windows',scene);
  windows.emissiveTexture=RawTexture.CreateRGBTexture(new Uint8Array([255,255,255]),1,1,scene,false);
  windows.emissiveTexture.isBlocking=false;// the null engine never finishes an upload
  const {radius,blastClass}=shipBlastProfile({hullId:'omega'});
  const add=(id,x=0,hullId='omega')=>{
    const root=new TransformNode(id,scene);root.position.x=x;roots.set(id,root);
    const hull=MeshBuilder.CreateBox('hull',{width:60,height:60,depth:radius*2},scene),lit=MeshBuilder.CreateBox('window row',{size:4},scene);
    hull.material=plating;lit.material=windows;lit.position.y=31;hull.parent=lit.parent=root;
    return {id,hullId,hull:40,maxHull:400,x,y:0,z:0};
  };
  const fx=createImpactEffects(scene,id=>roots.get(id),{});
  const hit=(row,id)=>({id,layer:'destruction',targetId:row.id,hullId:row.hullId,x:row.x,y:0,z:0,radius,blastClass,blastRadius:500,tick:30,detonateTick:120,detonated:false});
  // One published state and one drawn frame at `tick`, with the event in the snapshot as long as the server keeps it.
  const step=(tick,{traffic=[],hits=[],...more}={})=>{
    scene.getFrameId=()=>tick;// sections are cut one a drawn frame
    fx.sync({tick,systemId:'x',traffic,impacts:hits.filter(h=>tick<h.detonateTick+60).map(h=>({...h,detonated:tick>=h.detonateTick})),...more},tick/30);
    fx.frame(tick/30);
  };
  return {scene,fx,roots,add,hit,step,named:name=>scene.meshes.filter(m=>m.name===name&&m.isVisible&&m.isEnabled())};
}
const sections=scene=>scene.transformNodes.filter(n=>n.name==='capital hull section');

test('a burning warship draws from one bounded pool and stops when repaired',t=>{
  const f=stage(t),row=f.add('a');
  for(let i=0;i<30;i++)f.step(i,{traffic:[row]});
  const many=f.fx.shortBreakupStats().puffs;
  assert.ok(many.fire>0&&many.smoke>0);
  assert.equal(f.named('hull fire puffs').length,1);
  const fleet=Array.from({length:12},(_,i)=>f.add('s'+i,i*30));
  for(let i=30;i<200;i++)f.step(i,{traffic:[row,...fleet]});
  const {puffs}=f.fx.shortBreakupStats();
  assert.ok(puffs.fire<=520&&puffs.smoke<=220&&puffs.glow<=160);
  f.step(201,{traffic:[{...row,hull:400}]});
  assert.equal(f.named('hull fire puffs').length,0);
});

test('low quality and grown hulls show no fires',t=>{
  const low=stage(t,'low'),row=low.add('a');
  for(let i=0;i<20;i++)low.step(i,{traffic:[row]});
  assert.equal(low.fx.shortBreakupStats().puffs.fire,0);
  const f=stage(t),grown=f.add('v',0,'shadow-vessel');
  for(let i=0;i<20;i++)f.step(i,{traffic:[grown]});
  assert.equal(f.fx.shortBreakupStats().puffs,undefined);
});

test('a steel wreck goes dark, stays behind, thins near the view and is fully released',async t=>{
  const f=stage(t),row=f.add('a');
  f.step(0,{traffic:[row]});
  const meshes=f.scene.meshes.length,materials=f.scene.materials.length,hits=[f.hit(row,7)];
  // The live hull stays until every section can draw, and shaders load in the background.
  for(let tick=31;tick<118;tick+=2){f.step(tick,{hits});await new Promise(done=>setTimeout(done,5));}
  assert.equal(f.roots.get('a').isEnabled(false),false,'the sections stand in for the live hull');
  assert.ok(sections(f.scene).every(s=>s.isEnabled()));
  assert.equal(f.named('window row').length,0,'every window is dark before the blast');
  f.roots.get('a').dispose();f.roots.delete('a');
  for(let tick=120;tick<120+30*20;tick+=5)f.step(tick,{hits});
  assert.ok(sections(f.scene).length>=3);
  assert.ok(sections(f.scene).every(s=>s.isEnabled()));
  assert.equal(f.named('hull smoke').length,0);
  assert.ok(f.scene.meshes.every(m=>!m.name.includes('hull')||!m.isPickable));
  f.scene.activeCamera.position.copyFrom(sections(f.scene)[2].getAbsolutePosition());f.scene.activeCamera.computeWorldMatrix(true);
  f.step(740,{hits});
  assert.equal(sections(f.scene)[2].isEnabled(false),false,'gone before the pilot is inside it');
  f.step(120+30*(WRECK_LIFE+1),{hits});
  assert.equal(sections(f.scene).length,0);
  assert.ok(f.scene.meshes.length<meshes);assert.equal(f.scene.materials.length,materials);
  assert.equal(f.fx.shortBreakupStats().wrecks,0);
});

test('a dropped event gives the hull back; hyperspace and lower quality leave no wreck',async t=>{
  const f=stage(t),row=f.add('a'),hits=[f.hit(row,7)];
  for(let tick=31;tick<100;tick+=2){f.step(tick,{hits});await new Promise(done=>setTimeout(done,5));}
  assert.equal(f.roots.get('a').isEnabled(false),false);
  f.fx.reset();
  assert.ok(f.roots.get('a').isEnabled(false));
  assert.equal(f.fx.shortBreakupStats().wrecks,0);
  for(const [quality,more] of [['medium',{}],['high',{hyper:{}}]]){
    const g=stage(t,quality),ship=g.add('a'),blast=[g.hit(ship,7)];
    for(let tick=31;tick<120+30*9.2;tick+=3)g.step(tick,{hits:blast,...more});
    assert.equal(sections(g.scene).length,0,quality);
  }
});

test('lowering the quality in flight clears standing wreckage',t=>{
  const f=stage(t),hits=[f.hit(f.add('a'),7)];
  for(let tick=31;tick<120+30*20;tick+=5)f.step(tick,{hits});
  assert.ok(sections(f.scene).length);
  f.scene.metadata.celestialDetail=false;
  for(let tick=720;tick<720+30*4;tick+=5)f.step(tick,{hits});
  assert.equal(sections(f.scene).length,0);
});

test('six deaths at once stay inside the wreck budget',t=>{
  const f=stage(t),rows=Array.from({length:6},(_,i)=>f.add('s'+i,i*300-900)),hits=rows.map((row,i)=>f.hit(row,20+i));
  for(let tick=31;tick<120+30*15;tick+=5)f.step(tick,{hits});
  assert.equal(f.fx.shortBreakupStats().wrecks,3);
  assert.ok(sections(f.scene).length<=15);
});
