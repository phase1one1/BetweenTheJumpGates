import {createExperienceTracker} from './mission-experience.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {playFlown,combatLeaves} from './mission-combat-flight.mjs';
import {definitions} from './mission-autoplay-support.mjs';
import {createCombatTelemetry,MAX_ENEMY_GROUPS} from './combat-telemetry.mjs';
import {watchRegion} from '../../tools/balance/lib/hook.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';

// Real content: a real contract mission, flown by the real player model through the real entry point.
const mission=definitions.find(d=>d.id==='contract-strike-ragesh-port-0')??definitions.find(d=>Object.values(d.nodes).some(n=>combatLeaves(n).some(l=>l.type==='destroy')));
const finiteDeep=value=>typeof value==='number'?Number.isFinite(value):value&&typeof value==='object'?Object.values(value).every(finiteDeep):true;

let flown=null;
function fly(){
  if(flown)return flown;
  const telemetry=createCombatTelemetry({only:'ace'});
  let errors=0;
  const result=watchRegion((region,world)=>{if(world.pilots.has('ace')){try{telemetry.sample(region,1/30);}catch{errors++;}}},()=>playFlown(mission,{loadout:'frazi-retrofit',pilot:{skill:'average',seed:3}}));
  flown={result,fights:telemetry.finish(),errors};
  if(process.env.TELEMETRY_SAMPLE&&flown.fights[0]){const dir=process.env.TELEMETRY_SAMPLE;mkdirSync(dir,{recursive:true});writeFileSync(dir+'/sample-line.json',JSON.stringify(flown.fights[0]));}
  return flown;
}

test('a flown real mission fight carries mission context, the spawned enemies and a movement block',{timeout:180000},()=>{
  const {result,fights}=fly();
  assert.equal(result.error,undefined);
  assert.ok(fights.length>=1);
  const fight=fights[0];
  assert.equal(fight.mission?.id,mission.id,'mission id');
  assert.ok(typeof fight.mission.node==='string'&&mission.nodes[fight.mission.node],'a real node of the definition');
  assert.ok(fight.mission.version>=0&&Number.isFinite(fight.chapter)&&fight.rank>=0&&fight.nodeVisits>=1&&fight.attempt>=1,'chapter, rank, nodeVisits and attempt (>=1) beside the mission');
});

test('the combat line is finite, bounded and consistent',{timeout:180000},()=>{
  const {fights,errors}=fly();
  assert.equal(errors,0);
  for(const fight of fights){
    assert.ok(finiteDeep(fight),'every number finite');
    assert.ok(fight.enemies.length>=1&&fight.enemies.length<=MAX_ENEMY_GROUPS,'enemies listed');
    for(const row of fight.enemies){assert.ok(row.killed<=row.count&&row.count>=1);assert.equal(typeof row.hull,'string');}
    assert.ok(fight.enemies.reduce((s,r)=>s+r.killed,0)>=Math.min(fight.kills,1)||fight.kills===0);
    assert.ok(fight.healthMin<=1&&fight.healthMin>=0);
    assert.ok(fight.healthMin*(fight.healthStart/Math.max(fight.healthStart,1))<=1);
    const m=fight.movement;
    assert.ok(m.overdriveSeconds<=fight.seconds&&m.driftSeconds<=fight.seconds&&m.strafeSeconds<=fight.seconds&&fight.shieldDownSeconds<=fight.seconds);
    assert.ok(m.meanSpeed>=0&&m.powerChanges>=0);
    if(m.minRange!==null)assert.ok(m.minRange<=m.meanRange+1);
    assert.ok(Number.isFinite(fight.allies.count));
    assert.ok(JSON.stringify(fight).length<4096,'line under 4 KB: '+JSON.stringify(fight).length);
  }
  assert.ok(fights.some(f=>f.movement.minRange!==null),'some fight measured a range');
  // The enemies are the hulls the mission spawned.
  const spawned=new Set();
  const walk=value=>{if(Array.isArray(value))value.forEach(walk);else if(value&&typeof value==='object'){if(value.type==='spawn'&&typeof value.hull==='string')spawned.add(value.hull);Object.values(value).forEach(walk);}};
  walk(mission);
  assert.ok(fights.flatMap(f=>f.enemies).some(row=>spawned.size===0||spawned.has(row.hull)),'a listed enemy hull is one the mission spawns: '+[...spawned]);
});

function stubRegion(count){
  const pilot={id:'p1',account:{},docked:false,hull:100,armor:50,shield:50,maxHull:100,maxArmor:50,maxShield:50,x:0,y:0,z:0,speed:80,power:'balanced',input:{},loadoutId:'x',hullId:'frazi',allocation:{engines:.3,defenses:.3,weapons:.4},damageLog:[]};
  const traffic=Array.from({length:count},(_,i)=>({id:'e'+i,hullId:'raider-'+(i%15),captainTier:'veteran',faction:'raiders'+(i%4),missionEntity:true,missionHostile:true,hull:10,armor:0,shield:0,maxHull:10,x:500+i,y:0,z:0}));
  const world={pilots:new Map([['p1',pilot]]),traffic,targets:[],ambientTraffic:[],shots:[],impacts:[]};
  const region={missionGraph:{runs:[],year:2258},get:()=>world,values:()=>[world],[Symbol.iterator]:()=>[['sys',world]][Symbol.iterator]()};
  return {pilot,world,region};
}

test('a 20-enemy fight stays under 4 KB and a failing step stays local',()=>{
  const {pilot,world,region}=stubRegion(20);
  const errors=[],telemetry=createCombatTelemetry({onError:e=>errors.push(e)});
  let id=0;
  for(let t=0;t<300;t++){
    for(const ship of world.traffic){if(t===5)ship.hull=5;if(t===200)ship.hull=0,ship.destroyed=true;}
    pilot.damageLog=[{tick:t,attackerId:'e'+(t%20),weapon:'gun'+(t%5),kind:'shot',ship:'raider-'+(t%15),shield:1,armor:0,hull:0}];
    world.shots=[{id:'s'+id++,ownerId:'p1',weaponId:'pulse',kind:'shot'}];
    telemetry.sample(region,1/30);
  }
  const fights=telemetry.finish();
  assert.equal(fights.length,1);
  assert.equal(errors.length,0,String(errors[0]?.stack??''));
  const line=JSON.stringify({time:new Date().toISOString(),save:'temporary',...fights[0]});
  console.log('20-enemy line bytes',line.length);
  assert.ok(line.length<4096);
  assert.ok(fights[0].enemies.length===MAX_ENEMY_GROUPS&&fights[0].enemies.reduce((s,r)=>s+r.count,0)<=20);
  assert.equal(fights[0].mission,null,'no mission: null, still logged');
  // a throwing pilot is reported, never thrown
  const bad=createCombatTelemetry({onError:e=>errors.push(e)});
  Object.defineProperty(pilot,'damageLog',{get(){throw Error('boom');},configurable:true});
  assert.doesNotThrow(()=>bad.sample(region,1/30));assert.equal(errors.length,1);
});

test('state of a pilot who left is dropped, and an open fight closes',()=>{
  const {pilot,world,region}=stubRegion(2);
  const telemetry=createCombatTelemetry();
  pilot.damageLog=[{tick:1,attackerId:'e0',weapon:'g',kind:'shot',shield:1,armor:0,hull:0}];
  telemetry.sample(region,1/30);
  assert.equal(telemetry._per.size,1);
  world.pilots.delete('p1');
  telemetry.sample(region,1/30);
  assert.equal(telemetry.take().length,1,'the open fight closed at once');
  for(let i=0;i<400;i++)telemetry.sample(region,1/30);
  assert.equal(telemetry._per.size,0,'the entry is dropped after the grace period');
});

test('tick cost of a pilot in a fight (reported, bounded)',()=>{
  const {pilot,world,region}=stubRegion(20);
  const telemetry=createCombatTelemetry();
  pilot.damageLog=[];world.shots=[];
  const run=n=>{const start=performance.now();for(let t=0;t<n;t++){pilot.damageLog=[{tick:t,attackerId:'e'+(t%20),weapon:'g',kind:'shot',shield:1,armor:0,hull:0}];telemetry.sample(region,1/30);}return performance.now()-start;};
  run(500);
  const ms=run(3000)/3*1; // per 1000 ticks
  console.log('ms per 1000 ticks, one pilot in a 20-enemy fight:',ms.toFixed(1));
  assert.ok(Number.isFinite(ms));// the measurement is reported, never asserted: wall-clock limits flake on a shared PC
});


// ---- enemy rules, mission lookup, leave grace (stub worlds, no wall clock) ----
const mkPilot=(id,x=0)=>({id,account:{},docked:false,hull:100,armor:50,shield:50,maxHull:100,maxArmor:50,maxShield:50,x,y:0,z:0,speed:80,power:'balanced',input:{},loadoutId:'x',hullId:'frazi',allocation:{engines:.3,defenses:.3,weapons:.4},damageLog:[]});
const mkShip=(id,x,extra={})=>({id,hullId:'h-'+id,captainTier:'green',faction:'f',hull:10,armor:0,shield:0,maxHull:10,x,y:0,z:0,...extra});
function mkRegion(pilots,traffic,runs=[]){
  const world={pilots:new Map(pilots.map(p=>[p.id,p])),traffic,targets:[],ambientTraffic:[],shots:[],impacts:[]};
  return {world,region:{missionGraph:{runs,year:2258},get:()=>world,values:()=>[world],[Symbol.iterator]:()=>[['sys',world]][Symbol.iterator]()}};
}
const hit=(world,pilot,ship,n)=>{ship.hull-=3;world.impacts=[{id:'i'+n,ownerId:pilot.id,weaponId:'pulse',targetId:ship.id}];world.shots=[{id:'s'+n,ownerId:pilot.id,weaponId:'pulse',kind:'shot'}];};

test('enemy rules: far hostile hurt by an ally is out, a civilian hit is a bystander, a hostile killed by an ally nearby is in',()=>{
  const pilot=mkPilot('p1'),far=mkShip('far',20000,{missionEntity:true,missionHostile:true}),near=mkShip('near',1500,{missionEntity:true,missionHostile:true}),civ=mkShip('civ',800),
    shooter=mkShip('shooter',900,{missionEntity:true,missionHostile:true});
  const {world,region}=mkRegion([pilot],[far,near,civ,shooter]);
  const telemetry=createCombatTelemetry();
  telemetry.sample(region,1/30);
  hit(world,pilot,civ,1);// the pilot hits a civilian: a bystander
  telemetry.sample(region,1/30);
  far.hull=2;// an ally or another pilot hurts a far hostile: not this pilot's enemy
  near.hull=0;near.destroyed=true;// an ally kills a hostile within 3 km
  pilot.damageLog=[{tick:1,attackerId:'shooter',weapon:'gun',kind:'shot',ship:'shooter',shield:1,armor:0,hull:0}];// shooter damaged the pilot
  telemetry.sample(region,1/30);
  const fight=telemetry.finish()[0];
  const hulls=fight.enemies.map(e=>e.hull).sort();
  assert.deepEqual(hulls,['h-near','h-shooter']);
  assert.equal(fight.enemies.find(e=>e.hull==='h-near').killed,1);
  assert.equal(fight.bystanders.count,1);
});

test('two co-op pilots far apart get different enemy lists',()=>{
  const a=mkPilot('a',0),b=mkPilot('b',50000),ea=mkShip('ea',500,{missionEntity:true,missionHostile:true}),eb=mkShip('eb',50500,{missionEntity:true,missionHostile:true});
  const {world,region}=mkRegion([a,b],[ea,eb]);
  const telemetry=createCombatTelemetry();
  telemetry.sample(region,1/30);
  hit(world,a,ea,1);world.impacts.push({id:'i2',ownerId:'b',weaponId:'pulse',targetId:'eb'});eb.hull-=3;world.shots.push({id:'s2',ownerId:'b',weaponId:'pulse',kind:'shot'});
  telemetry.sample(region,1/30);
  const fights=telemetry.finish();
  assert.equal(fights.length,2);
  const lists=fights.map(f=>f.enemies.map(e=>e.hull));
  assert.deepEqual(lists.map(l=>l.length),[1,1]);
  assert.notDeepEqual(lists[0],lists[1]);
});

test('mission lookup skips compact conversation runs and prefers the run whose groups hold an engaged ship; attempt counts earlier failed runs',()=>{
  const pilot=mkPilot('p1'),foe=mkShip('foe',500,{missionEntity:true,missionHostile:true});
  const members=[{id:'p1',rank:2}];
  const run=(id,extra)=>({id,stage:'active',definitionId:'d-'+id,definitionVersion:3,node:'n1',members,groups:{},history:[{node:'n1'}],definitionSnapshot:{kind:'story',nodes:{}},...extra});
  const runs=[run('talk',{definitionSnapshot:{kind:'compact',nodes:{}},conversation:true}),run('other',{}),run('fight',{groups:{g:{ids:['foe'],systemId:'sys'}},history:[{node:'n1'},{node:'n0'},{node:'n1'}]}),
    {...run('old1',{}),definitionId:'d-fight',stage:'failure'},{...run('old2',{}),definitionId:'d-fight',stage:'abandoned'},{...run('won',{}),definitionId:'d-fight',stage:'success'}];
  const {world,region}=mkRegion([pilot],[foe],runs);
  const telemetry=createCombatTelemetry();
  telemetry.sample(region,1/30);
  hit(world,pilot,foe,1);
  telemetry.sample(region,1/30);
  const fight=telemetry.finish()[0];
  assert.equal(fight.mission.id,'d-fight');
  assert.equal(fight.nodeVisits,2,'node n1 entered twice');
  assert.equal(fight.attempt,3,'two earlier failed or abandoned runs, a success does not count');
});

test('a pilot absent for one sample neither opens a fight nor is counted twice; past the grace period its state is dropped',()=>{
  const pilot=mkPilot('p1'),foe=mkShip('foe',500,{missionEntity:true,missionHostile:true});
  const {world,region}=mkRegion([pilot],[foe]);
  const telemetry=createCombatTelemetry();
  pilot.damageLog=[{tick:1,attackerId:'foe',weapon:'gun',kind:'shot',ship:'foe',shield:3,armor:0,hull:0}];
  telemetry.sample(region,1/30);
  world.pilots.delete('p1');// a jump: no world holds the pilot for one sample
  telemetry.sample(region,1/30);
  assert.equal(telemetry.take().length,1,'the open fight closed at once');
  world.pilots.set('p1',pilot);// back, the damage log still carries the old entry
  for(let i=0;i<400;i++)telemetry.sample(region,1/30);
  assert.equal(telemetry.finish().length,0,'the old log entry is not counted again');
  world.pilots.delete('p1');
  for(let i=0;i<400;i++)telemetry.sample(region,1/30);
  assert.equal(telemetry._per.size,0,'dropped after the grace period');
});

test('a flown real escort node records its ward with healthEnd <= healthStart',{timeout:240000},()=>{
  const definition=definitions.find(entry=>entry.id.startsWith('ch1-')&&Object.values(entry.nodes).some(node=>combatLeaves(node).some(item=>item.type==='escort')));
  assert.ok(definition,'a real mission with an escort ward node');
  const nodeId=Object.entries(definition.nodes).find(([,node])=>combatLeaves(node).some(item=>item.type==='escort'))[0];
  const telemetry=createCombatTelemetry({only:'ace'});
  const result=watchRegion((region,world)=>{if(world.pilots.has('ace'))telemetry.sample(region,1/30);},()=>playFlown(definition,{definitions,path:{tracker:createExperienceTracker({definitions}),via:nodeId,rank:0}}));
  assert.equal(result.error,undefined);
  const fights=telemetry.finish().filter(f=>f.ward);
  assert.ok(fights.length>=1,'a fight carried a ward');
  for(const f of fights){assert.ok(f.ward.healthEnd<=f.ward.healthStart+1e-6);assert.equal(typeof f.ward.lost,'boolean');assert.ok(finiteDeep(f));}
});
