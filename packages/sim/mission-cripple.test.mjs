// Chapter 4.3 engine item 3 (plan docs/plans/chapters/ch4-civil-war.md): the scripted cripple and the covered ward. The mission is built from real
// content (real Sol, real hulls, the real spawn, tick, effect and run machinery, seeded worlds); the 4.3 content is written later, so the `cover`
// node below has the shape the plan's table gives the writer: an invulnerable crippled flagship, hybrid destroyers bound to it, a `ward` field.
import test from 'node:test';
import assert from 'node:assert/strict';
import {regionalState} from './regional.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {applyHit} from './combat-strike.mjs';
import {trafficWeapon} from './flight-traffic.mjs';
import {fleetWeapons} from './fleet-roster.mjs';
import {BEAM_SECONDS,MAX_STRAIN,wardStrained} from './mission-cripple.mjs';
import {at,spawn,definition,rig,ships,hover} from './fleet-battle-fixture.mjs';

const STRAIN=4000;
const flagshipSpawn=()=>spawn('flagship',at(0,0,0),[{hullId:'white-star',name:'Ivanova White Star',invulnerable:true}],{hostile:false,attackGroup:'hybrids'});
const hybridSpawn=()=>spawn('hybrids',at(0,0,2200),[{hullId:'omega-hybrid',name:'Earthforce destroyer',count:2}],{hostile:true,attackGroup:'flagship',awake:true});
const coverNode=(extra={})=>({title:'Cover',text:'Cover the flagship.',enter:[flagshipSpawn(),hybridSpawn(),{type:'cripple',group:'flagship',by:'hybrids'}],
  ward:{group:'flagship',strain:STRAIN},failWhen:{wardStrained:'flagship'},objective:{type:'destroy',group:'hybrids'},timeout:600,onSuccess:'success',onFailure:'failure',...extra});
const coverDefinition=(extra)=>definition(coverNode(extra));
const run600=(rigged,command)=>{for(let i=0;i<30*600&&rigged.run.stage==='active';i++)rigged.driver.step([[rigged.p,command(rigged)]]);};

test('the cover node shape validates; a bad cripple, ward or predicate is refused',()=>{
  assert.ok(validateMissionDefinitions([coverDefinition()]));
  const bad=(extra,text)=>assert.throws(()=>validateMissionDefinitions([coverDefinition(extra)]),text);
  bad({enter:[flagshipSpawn(),hybridSpawn(),{type:'cripple',group:'nobody'}]},/unknown group/);
  bad({enter:[flagshipSpawn(),hybridSpawn(),{type:'cripple',group:'flagship',by:'flagship'}]},/another spawned group/);
  bad({enter:[flagshipSpawn(),hybridSpawn(),{type:'cripple',group:'flagship',hullShown:0}]},/hullShown/);
  bad({enter:[flagshipSpawn(),hybridSpawn(),{type:'cripple',group:'flagship',underway:true,fatal:true}]},/underway/);
  bad({ward:{group:'flagship',strain:0}},/strain/);
  bad({ward:{group:'nobody',strain:10}},/unknown group/);
  bad({ward:undefined},/needs a ward field/);
  bad({failWhen:{wardStrained:{group:'flagship',fraction:2}}},/fraction/);
  assert.ok(validateMissionDefinitions([coverDefinition({failWhen:{wardStrained:{group:'flagship',fraction:.5}}})]));
});

test('the cripple stages an invulnerable flagship: a heavy beam from the nearest hybrid, no fire, a slowing drift, hull untouched',()=>{
  const rigged=rig(1,coverDefinition()),{region,run,driver,p}=rigged;
  driver.step([[p,{}]]);
  const [flagship]=ships(region,run,'flagship'),hybrids=ships(region,run,'hybrids');
  assert.ok(flagship.crippled&&flagship.invulnerable&&!flagship.disabled);
  assert.equal(trafficWeapon(flagship),null,'a crippled ship has no gun');
  const beam=run.crippleBeams?.[0];
  assert.ok(beam&&hybrids.some(ship=>ship.id===beam.from)&&beam.to===flagship.id,'the beam runs from a hybrid to the flagship');
  const row=regionalState(region,p.id);
  assert.equal(row.crippleBeams?.length,1);
  assert.ok(row.traffic.find(ship=>ship.id===flagship.id)?.crippled);
  assert.ok(row.ward&&row.ward.group==='flagship'&&row.ward.strain>=0&&row.ward.strain<=1);
  flagship.vx=40;flagship.vz=30;
  const x0=flagship.x;
  for(let i=0;i<30*4;i++){driver.step([[p,{}]]);assert.equal(flagship.npcTarget,null);assert.equal(flagship.aggressor,null);}
  assert.ok(flagship.x>x0&&flagship.speed<50&&flagship.speed>0,'it drifts on its vector, slowing');
  assert.ok(!run.crippleBeams,'the beam is over after '+BEAM_SECONDS+' s');
  assert.equal(regionalState(region,p.id).crippleBeams,undefined);
});

test('a mortal ship is crippled into a disabled, boardable derelict at the shown hull',()=>{
  const node=coverNode({enter:[flagshipSpawn(),spawn('hybrids',at(0,0,2200),[{hullId:'omega-hybrid',name:'Earthforce destroyer',count:2}],{hostile:true,attackGroup:'flagship',awake:true}),
    {type:'cripple',group:'hybrids',hullShown:.2}],ward:undefined,failWhen:undefined,objective:{type:'disable',group:'hybrids'}});
  const {region,run,driver,p}=rig(2,definition(node));
  driver.step([[p,{}]]);
  for(const ship of ships(region,run,'hybrids')){
    assert.ok(ship.crippled&&ship.disabled&&ship.boardable&&ship.boardingState==='disabled');
    assert.ok(Math.abs(ship.hull/ship.maxHull-.2)<.01);
    assert.equal(trafficWeapon(ship),null);
  }
});

test('a wound under way with a shown hull lowers a mortal ship to that share, never raises her, and she flies and fights on',()=>{
  const node=coverNode({enter:[flagshipSpawn(),spawn('hybrids',at(0,0,2200),[{hullId:'omega-hybrid',name:'Earthforce destroyer',count:2}],{hostile:true,attackGroup:'flagship',awake:true}),
    {type:'cripple',group:'hybrids',underway:true,hullShown:.6},{type:'cripple',group:'hybrids',underway:true,hullShown:.9},{type:'cripple',group:'flagship',underway:true,hullShown:.5}],ward:undefined,failWhen:undefined,objective:{type:'disable',group:'hybrids'}});
  const {region,run,driver,p}=rig(2,definition(node));
  driver.step([[p,{}]]);
  for(const ship of ships(region,run,'hybrids'))assert.ok(Math.abs(ship.hull/ship.maxHull-.6)<.01&&!ship.crippled&&!ship.disabled&&trafficWeapon(ship),'hull '+ship.hull/ship.maxHull);
  const [flagship]=ships(region,run,'flagship');assert.equal(flagship.hull,flagship.maxHull,'an invulnerable ship loses nothing');
});

test('strain comes only from hostile mission fire on an invulnerable crippled ship, never from the pilot, the wing or a healthy ship; hull never falls; the tally is finite and capped',()=>{
  const {region,run,driver,p,sol}=rig(3,coverDefinition());
  driver.step([[p,{}]]);
  const [flagship]=ships(region,run,'flagship'),[hybrid]=ships(region,run,'hybrids');
  const weapon={...fleetWeapons.hybridSpinal??Object.values(fleetWeapons)[0]};
  const hull=flagship.hull,source=attackerId=>({world:sol,attackerId});
  applyHit(flagship,weapon,500,null,source(p.id));
  assert.ok(!(flagship.wardStrain>0),'the pilot\'s shot does not strain the ward');
  applyHit(flagship,weapon,500,null,source('station:x:y'));
  assert.ok(!(flagship.wardStrain>0),'a stranger\'s shot does not strain the ward');
  const wingman=ships(region,run,'hybrids')[1];wingman.missionHostile=false;
  applyHit(flagship,weapon,500,null,source(wingman.id));
  assert.ok(!(flagship.wardStrain>0),'a friendly mission ship does not strain the ward');
  wingman.missionHostile=true;
  applyHit(flagship,weapon,500,null,source(hybrid.id));
  const one=flagship.wardStrain;
  assert.ok(one>0,'a hostile mission hit strains it');
  applyHit(flagship,weapon,500,null,source(hybrid.id));
  assert.ok(flagship.wardStrain>one,'strain is additive');
  assert.equal(flagship.hull,hull,'an invulnerable ship loses no hull');
  const healthy={...flagship,crippled:false,wardCovered:false,wardStrain:0};applyHit(healthy,weapon,500,null,source(hybrid.id));
  assert.equal(healthy.wardStrain,0,'a ship that is not crippled is not tallied');
  flagship.wardStrain=MAX_STRAIN-1;for(let i=0;i<5;i++)applyHit(flagship,weapon,500,null,source(hybrid.id));
  assert.equal(flagship.wardStrain,MAX_STRAIN);
  driver.step([[p,{}]]);
  assert.ok(Number.isFinite(run.wardStrain.flagship)&&run.wardStrain.flagship<=MAX_STRAIN);
});

test('an idle pilot loses the covered ward on most seeds; the flagship never loses hull; a covering pilot wins',()=>{
  let lost=0,won=0;const seeds=[1,2,3];
  for(const seed of seeds){
    const idle=rig(seed,coverDefinition()),[flag]=ships(idle.region,idle.run,'flagship');
    idle.driver.step([[idle.p,{}]]);const maxHull=flag.hull;
    run600(idle,()=>({}));
    assert.equal(flag.hull,maxHull,'the flagship loses no hull');
    if(idle.run.stage==='failure'&&wardStrained(idle.run,'flagship'))lost++;
  }
  assert.ok(lost>=2,'the idle pilot loses the ward on '+lost+' of '+seeds.length+' seeds');
  for(const seed of seeds){
    const rigged=rig(seed,coverDefinition());
    run600(rigged,({region,run,p})=>{
      const mark=ships(region,run,'hybrids').filter(ship=>!ship.destroyed&&ship.hull>0).sort((a,b)=>a.id.localeCompare(b.id))[0];
      if(!mark)return {};
      hover(p,mark);return {pdTarget:'traffic:'+mark.id,fire:true};
    });
    if(rigged.run.stage==='success')won++;
  }
  assert.ok(won>=2,'the covering pilot wins on '+won+' of '+seeds.length+' seeds');
});

test('a run saved mid-cover and reloaded keeps the cripple and the strain',()=>{
  const rigged=rig(4,coverDefinition()),{region,sol,p,driver}=rigged;
  let {run}=rigged;
  for(let i=0;i<30*40&&run.stage==='active';i++)driver.step([[p,{}]]);
  const [flagship]=ships(region,run,'flagship');
  assert.ok(run.stage==='active'&&run.wardStrain?.flagship>0&&flagship.crippled,'the strain has begun');
  // The save is one JSON text: the run in the mission graph and the mission ships in the world's traffic.
  const savedRun=JSON.parse(JSON.stringify(run)),savedTraffic=JSON.parse(JSON.stringify(sol.traffic));
  assert.ok(Number.isFinite(savedRun.wardStrain.flagship));
  const index=region.missionGraph.runs.indexOf(run);
  region.missionGraph.runs[index]=savedRun;sol.traffic=savedTraffic;run=savedRun;
  const reloaded=ships(region,run,'flagship')[0];
  assert.ok(reloaded.crippled&&reloaded.invulnerable&&reloaded.wardStrain===flagship.wardStrain);
  const before=run.wardStrain.flagship;
  for(let i=0;i<30*20&&run.stage==='active';i++)driver.step([[p,{}]]);
  assert.ok(reloaded.crippled&&trafficWeapon(reloaded)===null);
  assert.ok(run.wardStrain.flagship>=before,'the tally carries on from the saved value');
});
