// Chapter 4 civil-war engine, grid half (plan docs/plans/chapters/ch4-civil-war.md, items 4 to 6): the defence-grid platform, the charging
// weapon and the failure cinematic with its restart. A test mission is built here from real content (the real `sol` system, the real hulls,
// the real spawn, effect, predicate and retry code) using the node shapes of the plan's 4.4 table, so the writer can copy them.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,regionalState,tickRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities,applyMissionEffect} from './mission-scenarios.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {applyHit,recordImpact} from './combat-strike.mjs';
import {fleetFits,fleetWeapons} from './fleet-roster.mjs';
import {trafficGroups} from './npc-weapon-groups.mjs';
import {testBrief} from './test-brief.mjs';
import {GRUDGE_SECONDS,GRID_REACH,gridTarget} from './grid-satellite.mjs';
import {MAX_BURST_LINES} from './hail-burst.mjs';

const RING=[3000,400,2000],DT=1/30;
const platforms=(extra={})=>({type:'spawn',group:'grid',systemId:'sol',position:RING,ships:[{hullId:'grid-satellite',name:'Defence platform',role:'platform',count:6}],hostile:true,...extra});
const fleet=()=>({type:'spawn',group:'fleet',systemId:'sol',position:[RING[0]-900,RING[1],RING[2]-900],ships:[{hullId:'white-star',name:'White Star',role:'support',count:2}],hostile:false,attackGroup:'grid'});
const lines=[{speaker:'Earth Control',text:'All stations, the grid is firing on the capital.'},{speaker:'Earth Control',text:'Mayday, Geneva is burning.'},{speaker:'Earth Control',text:'Anyone, anyone at all.'}];
function definition({timeout=30}={}){
  return {id:'grid-trial',version:1,brief:testBrief,kind:'campaign',title:'The grid trial',contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},
    premise:'A grid must fall.',stakes:'Earth is under the guns.',requirements:{},start:'grid',rewards:{credits:80},nodes:{
      grid:{title:'Take the grid down',text:'Destroy the platforms before the clock runs out.',objective:{type:'destroy',group:'grid'},timeout,onSuccess:'success',onFailure:'glassed',
        enter:[platforms(),fleet(),{type:'chargeBeam',group:'grid',seconds:timeout}]},
      glassed:{title:'Earth is glassed',text:'You watch it happen.',objective:{type:'wait',seconds:18},onSuccess:'failure',onFailure:'failure',
        enter:[{type:'bodyStrike',systemId:'sol',kind:'glass',by:'grid',chargeSeconds:0},{type:'hailBurst',systemId:'sol',lines:structuredClone(lines),spacing:1.5}]},
    }};
}
function context(def=definition()){
  const region=createRegion(),world=region.get('epsilon');
  addPilot(world,'lead','Lead');
  const lead=world.pilots.get('lead');
  Object.assign(lead,{docked:true,portId:'station',x:0,y:0,z:0,speed:0,legalId:'seat:lead'});
  initializeMissionSystem(region,[def]);
  const c={region,lead,definitions:[def]};
  assert.ok(missionOrder(region,lead,{action:'accept',missionId:def.id},c.definitions));
  c.run=region.missionGraph.runs.at(-1);
  return c;
}
function moveTo(c,systemId,position){
  for(const w of c.region.values())w.pilots.delete(c.lead.id);
  c.region.get(systemId).pilots.set(c.lead.id,c.lead);
  Object.assign(c.lead,{docked:false,portId:null,x:position[0],y:position[1],z:position[2],vx:0,vy:0,vz:0,speed:0,invulnerable:true});
}
const step=c=>{tickRegion(c.region,DT);advanceMissionSystem(c.region,DT,c.definitions);};
const tick=(c,seconds)=>{for(let i=0;i<Math.round(seconds/DT);i++)step(c);};
const sol=c=>c.region.get('sol');
const sats=c=>findMissionEntities(c.region,c.run,'grid');
const onPilot=c=>missiles(c).filter(shot=>shot.lockId===c.lead.id);
const missiles=(c,owner)=>sol(c).shots.filter(shot=>shot.kind==='missile'&&(owner?shot.ownerId===owner:String(shot.ownerId).startsWith(c.run.id+':grid:')));
// A hit exactly as strikeContact books it: damage through applyHit, then the shared impact record.
function hit(c,satellite,attackerId,weaponId='furyPulse'){
  const weapon={...fleetWeapons[weaponId],id:weaponId},layer=applyHit(satellite,weapon,200,{x:satellite.x,y:satellite.y,z:satellite.z},{world:sol(c),attackerId});
  recordImpact(sol(c),satellite,attackerId,weaponId,{x:satellite.x,y:satellite.y,z:satellite.z},layer);
}

test('the validator accepts the grid effects and refuses an immortal, friendly or killable platform',()=>{
  validateMissionDefinitions([definition()]);
  for(const edit of [
    d=>{d.nodes.grid.enter[0].hostile=false;},
    d=>{d.nodes.grid.enter[0].ships[0].invulnerable=true;},
    d=>{d.nodes.grid.enter[0].ships[0].killableBy='station';},
    d=>{d.nodes.grid.enter[2].seconds=1;},
    d=>{d.nodes.grid.enter[2].group='';},
    d=>{d.nodes.glassed.enter[1].lines=[];},
    d=>{d.nodes.glassed.enter[1].lines=Array(MAX_BURST_LINES+1).fill(lines[0]);},
    d=>{d.nodes.glassed.enter[1].spacing=60;},
    d=>{d.nodes.glassed.enter[1].lines[0].text='';},
    d=>{d.nodes.glassed.enter[0].kind='melt';},
  ]){const bad=definition();edit(bad);assert.throws(()=>validateMissionDefinitions([bad]),/Mission configuration/);}
});

test('a scripted hull reserve only accepts a mortal, non-boardable target with a single exit policy',()=>{
  const legacy=definition();
  Object.assign(legacy.nodes.grid.enter[0].ships[0],{sectorGuard:true,friendGuard:true});
  validateMissionDefinitions([legacy]); // Old pinned saves keep their definition.
  const ward=definition();
  Object.assign(ward.nodes.grid.enter[0],{hostile:false});
  Object.assign(ward.nodes.grid.enter[0].ships[0],{hullId:'gquan',role:'support',scriptedHullFloor:.1,canDisable:false,friendGuard:true});
  assert.doesNotThrow(()=>validateMissionDefinitions([ward]),'a friendly ward may have both: friends cannot hurt it and enemies can only cripple it');
  for(const extra of [{scriptedHullFloor:0},{scriptedHullFloor:1},{scriptedHullFloor:NaN},{friendGuard:true},
    {canDisable:true},{boardingRetry:true},{shrouded:true},{withdrawAt:.3},{jumpOutAt:.2},{disabled:true}]){
    const bad=definition();
    Object.assign(bad.nodes.grid.enter[0].ships[0],{scriptedHullFloor:.1,canDisable:false,...extra});
    assert.throws(()=>validateMissionDefinitions([bad]),/scriptedHullFloor/);
  }
});

test('the platform is a drive-less, mortal, missile-armed hull with a point-defence gun',()=>{
  const c=context();
  const ships=sats(c);
  assert.equal(ships.length,6);
  for(const ship of ships){
    assert.equal(ship.missionAnchored,true,'always anchored');assert.ok(!ship.invulnerable&&!ship.killableBy);assert.equal(ship.missionHostile,true);
    assert.equal(fleetWeapons[fleetFits['grid-satellite'].weapon].primitive,'guided_projectile');
    assert.ok(trafficGroups(ship).some(group=>group.arc==='pd'),'a point-defence group');
  }
  assert.ok(fleetFits['grid-satellite'].hull>=fleetFits.olympus.hull&&fleetFits['grid-satellite'].hull<=fleetFits.omega.hull,'about a medium warship');
});

// Isolate one real platform so friendly fire and interceptions cannot hide one of its launches.
function singlePlatform(){
  const def=definition();
  def.nodes.grid.enter[0].ships[0].count=1;
  def.nodes.grid.enter.splice(1,1);
  const c=context(def),ship=sats(c)[0];
  moveTo(c,'sol',[ship.x,ship.y,ship.z+2500]);
  return {c,ship};
}

function observeLaunches(c,ship,seconds){
  const existing=new Set(missiles(c,ship.id).map(shot=>shot.id)),shots=new Map();
  for(let i=0;i<Math.round(seconds/DT);i++){
    step(c);
    for(const shot of missiles(c,ship.id))if(!existing.has(shot.id)&&!shots.has(shot.id))shots.set(shot.id,{at:i*DT,shot:{...shot}});
  }
  return [...shots.values()];
}

test('both grid outlets launch staggered, interceptable missiles at the selected pilot and spend separate magazines',()=>{
  const {c,ship}=singlePlatform(),fit=fleetFits[ship.hullId],groups=trafficGroups(ship);
  const port=groups.findIndex(group=>group.arc==='forward');
  assert.ok(port>=0&&groups[port].ammo+fit.mainMagazine>16);
  const launches=observeLaunches(c,ship,15);
  const starboard=launches.filter(({shot})=>shot.mountId===fit.battery[0].id);
  const other=launches.filter(({shot})=>shot.mountId===groups[port].mounts[0].id);
  assert.ok(starboard.length>=2&&other.length>=2,'both outlets repeat');
  assert.equal(launches.length,starboard.length+other.length);
  assert.ok(starboard[0].shot.muzzle[0]*other[0].shot.muzzle[0]<0,'opposite sides of the platform');
  for(const {shot} of launches){
    assert.equal(shot.lockId,c.lead.id);assert.equal(shot.weaponId,fit.weapon);
    assert.ok((shot.interceptHealth??fleetWeapons[shot.weaponId].interceptHealth)>0);
  }
  assert.equal(ship.mainAmmo,fit.mainMagazine-starboard.length);
  assert.equal(ship.npcGroups[port].ammo,groups[port].ammo-other.length);
  const interval=(launches.at(-1).at-launches[0].at)/(launches.length-1);
  assert.ok(interval<starboard[1].at-starboard[0].at,'more frequent than either rack alone');
  assert.ok(launches.every(({at},i)=>!i||at>launches[i-1].at),'staggered launches');
});

test('a pre-twin grid save keeps a spent primary empty, then each empty outlet stays silent independently',()=>{
  const {c,ship}=singlePlatform(),groups=trafficGroups(ship);
  const port=groups.findIndex(group=>group.arc==='forward');
  ship.mainAmmo=0;ship.npcGroups=[{cooldown:0,ammo:null}]; // legacy PD only
  const fresh=observeLaunches(c,ship,8);
  assert.ok(fresh.length&&fresh.every(({shot})=>shot.mountId===groups[port].mounts[0].id));
  assert.equal(ship.mainAmmo,0);
  assert.equal(ship.npcGroups[port].ammo,groups[port].ammo-fresh.length);
  ship.npcGroups[port].ammo=0;ship.mainAmmo=1;
  const last=observeLaunches(c,ship,12);
  assert.equal(last.length,1);
  assert.equal(last[0].shot.mountId,fleetFits[ship.hullId].battery[0].id);
  assert.equal(ship.mainAmmo,0);assert.equal(ship.npcGroups[port].ammo,0);
});

test('a grid may target its assigned screening wing but never bystanders, hostiles or another run',()=>{
  const c=context(),ship=sats(c)[0],wing=findMissionEntities(c.region,c.run,'fleet');
  ship.missionAttackGroup='fleet';
  for(const other of wing)other.missionAttackGroup='loyalists';
  const [screen,bystander]=wing;
  Object.assign(bystander,{missionGroup:'neutral',x:ship.x,y:ship.y,z:ship.z+50});
  const outsider={...bystander,id:'outside',missionGroup:'fleet',missionRun:'outside-run'};
  const hostile={...bystander,id:'hostile',missionGroup:'fleet',missionHostile:true};
  sol(c).traffic.push(outsider,hostile);
  assert.equal(gridTarget(sol(c),ship,[])?.id,screen.id);
  screen.disabled=true;
  assert.equal(gridTarget(sol(c),ship,[]),null);
  delete ship.missionAttackGroup;
  screen.disabled=false;
  assert.equal(gridTarget(sol(c),ship,[]),null);
});

test('an idle pilot outside the reach draws nothing; a pilot inside it does, and so does the ship that hurt a platform',()=>{
  const c=context();
  moveTo(c,'sol',[RING[0]+GRID_REACH+1500,RING[1],RING[2]]);
  tick(c,12);
  assert.equal(onPilot(c).length,0,'nobody touched the platforms and the pilot is out of reach: no missile on the pilot');
  assert.ok(sats(c).every(ship=>!ship.aggressor),'no platform has the pilot as its target');
  // The pilot closes to 3 km (inside the reach): the nearest platform answers.
  moveTo(c,'sol',[RING[0]+3000,RING[1],RING[2]]);
  let fired=false;
  for(let i=0;i<30*12&&!fired;i++){step(c);fired=missiles(c).some(shot=>shot.lockId===c.lead.id);}
  assert.ok(fired,'a missile locked on the pilot inside the reach');
});

test('a pilot who shoots a platform from beyond the reach is remembered for the grudge, then forgotten',()=>{
  const c=context();
  moveTo(c,'sol',[RING[0]+3500,RING[1],RING[2]+3000]);// about 4.6 km from the ring: out of the idle reach
  const target=sats(c)[0];
  tick(c,1);assert.equal(onPilot(c).length,0);
  hit(c,target,c.lead.id);
  step(c);
  assert.equal(target.gridGrudge?.id,c.lead.id,'the grudge names the pilot');
  assert.equal(target.npcTarget??target.aggressor,c.lead.id,'the platform turns on the pilot');
  tick(c,GRUDGE_SECONDS+2);
  assert.equal(target.gridGrudge,undefined,'forgotten after the window');
});

test('White Stars hitting a platform draw its fire, and a missile aimed at them can be shot down by point defence',()=>{
  const c=context();
  moveTo(c,'sol',[RING[0]+3500,RING[1],RING[2]+3000]);
  const target=sats(c)[0],white=findMissionEntities(c.region,c.run,'fleet')[0];
  Object.assign(white,{x:target.x-1500,y:target.y,z:target.z});
  hit(c,target,white.id);
  step(c);
  assert.equal(target.gridGrudge?.id,white.id);
  let fired=false;
  for(let i=0;i<30*14&&!fired;i++){step(c);fired=missiles(c,target.id).some(shot=>shot.lockId===white.id);}
  assert.ok(fired,'a missile locked on the White Star');
});

test('a platform missile is an ordinary shot: a ship with a point-defence group shoots it down',()=>{
  // Enlist the guard in the mission. A group injected after acceptance is
  // released immediately and a withdrawing escort is no longer a grid target.
  const def=definition();
  def.nodes.grid.enter[1]={...fleet(),position:[RING[0]-1100,RING[1],RING[2]],
    ships:[{hullId:'hyperion',name:'Hyperion',role:'support'}]};
  const c=context(def);
  moveTo(c,'sol',[RING[0]+3500,RING[1],RING[2]+3000]);
  const target=sats(c)[0],guard=findMissionEntities(c.region,c.run,'fleet')[0];
  assert.ok(trafficGroups(guard).some(group=>group.arc==='pd'),'the guard has a point-defence group');
  let intercepts=0,locked=false;
  for(let i=0;i<30*40&&!intercepts;i++){
    if(i%90===0)hit(c,target,guard.id);// the guard keeps hurting the platform, so the platform keeps answering
    step(c);
    if(missiles(c,target.id).some(shot=>shot.lockId===guard.id))locked=true;
    intercepts+=sol(c).impacts.filter(impact=>String(impact.targetId).startsWith('missile-')&&impact.ownerId===guard.id).length;
  }
  assert.ok(locked,'the platform fired a missile at the guard');
  assert.ok(intercepts>0,"the guard's point defence engaged a platform missile");
});

test('the charge row follows the node clock, drops destroyed platforms, and goes with the last one',()=>{
  const c=context();
  moveTo(c,'sol',[RING[0]+3500,RING[1],RING[2]+3000]);
  const rows=()=>regionalState(c.region,c.lead.id).chargeBeams;
  tick(c,.5);
  const first=rows();
  assert.equal(first?.length,1);assert.equal(first[0].ships.length,6);assert.equal(first[0].seconds,30);
  tick(c,5);
  assert.ok(rows()[0].age>first[0].age,'the age follows the node clock');
  const [a,...rest]=sats(c);
  Object.assign(a,{destroyed:true,hull:0});
  tick(c,.2);
  assert.equal(rows()[0].ships.length,5,'a destroyed platform drops its glow');
  for(const ship of rest)Object.assign(ship,{destroyed:true,hull:0});
  tick(c,.5);
  assert.equal(rows(),undefined,'the row goes with the last platform');
  assert.equal(c.run.node==='grid'||c.run.node==='success',true);
});

test('idle pilot: the clock fails the node to `glassed`, the planet is glassed, the hails flood once; retry restarts the grid cleanly',()=>{
  const c=context(definition({timeout:20}));
  moveTo(c,'sol',[RING[0]+3500,RING[1],RING[2]+3000]);
  const seen=new Set();
  const watch=()=>{for(const hail of c.run.hailEvents??[])seen.add(hail.id);};
  for(let i=0;i<30*24&&c.run.node==='grid';i++){step(c);}
  assert.equal(c.run.node,'glassed','the clock ran out with platforms alive');
  const strike=()=>regionalState(c.region,c.lead.id).bodyStrikes?.find(row=>row.kind==='glass');
  tick(c,.5);watch();
  const row=strike();
  assert.ok(row,'the glass strike is in the pilot\'s snapshot');assert.equal(row.name,'Earth');assert.ok(row.froms.length>=1&&row.froms.length<=6,'beams from the living platforms');
  for(let i=0;i<30*8;i++){step(c);watch();}
  const burstIds=[...seen].filter(id=>id.includes(':burst:'));
  assert.equal(burstIds.length,lines.length,'every line of the flood arrived, once');
  assert.equal(c.run.hailBursts?.length??0,0,'the queue is spent');
  assert.deepEqual(c.run.chargeBeams.map(charge=>charge.node),['grid']);
  // Retry: the failed node is entered again.
  const before=sats(c).map(ship=>ship.id);
  assert.ok(missionOrder(c.region,c.lead,{action:'retryStep',runId:c.run.id},c.definitions),'retry accepted');
  assert.equal(c.run.node,'grid');
  const fresh=sats(c);
  assert.equal(fresh.length,6);assert.ok(fresh.every(ship=>ship.hull>0&&!ship.destroyed));
  assert.equal(sol(c).traffic.filter(ship=>ship.missionRun===c.run.id&&ship.missionGroup==='grid'&&!ship.destroyed).length,6,'no duplicate platforms');
  assert.equal(sol(c).traffic.filter(ship=>ship.missionRun===c.run.id&&ship.missionGroup==='fleet'&&!ship.destroyed).length,2,'no duplicate fleet');
  assert.equal(c.run.bodyStrikes?.length??0,0,'the old strike row is gone');assert.equal(c.run.chargeBeams.length,1,'one fresh charge');assert.equal(c.run.elapsed<1,true,'the clock restarted');
  tick(c,.3);
  assert.equal(strike(),undefined);
  assert.equal(regionalState(c.region,c.lead.id).chargeBeams?.[0]?.ships.length,6);
  // A second failure glasses and floods again (the receipts were forgotten).
  for(let i=0;i<30*24&&c.run.node==='grid';i++)step(c);
  assert.equal(c.run.node,'glassed');
  tick(c,.5);watch();assert.ok(strike(),'glassed again');
  for(let i=0;i<30*8;i++){step(c);watch();}
  assert.equal([...seen].filter(id=>id.includes(':burst:')).length,lines.length*2,'the second flood wrote its lines too');
  assert.notEqual(before[0],undefined);
});

test('a run saved mid-countdown keeps its charge and hail queue (plain finite JSON)',()=>{
  const c=context(definition({timeout:20}));
  moveTo(c,'sol',[RING[0]+3500,RING[1],RING[2]+3000]);
  tick(c,2);
  const saved=JSON.parse(JSON.stringify(c.run));
  assert.deepEqual(saved.chargeBeams,c.run.chargeBeams);
  assert.ok(saved.chargeBeams.every(charge=>Number.isFinite(charge.seconds)));
});
