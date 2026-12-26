import assert from 'node:assert/strict';
import test from 'node:test';
import {opposingFactions,stampWorldWar} from './faction-war.mjs';
import {advanceClashes,ensureStandingPatrols,requestRouteClash} from './fleet-ops.mjs';
import {fleetTrafficAdmission} from './fleet-traffic-budget.mjs';
import {member,npcShipCount,waveDuration} from './fleet-roster.mjs';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {clearanceFactor,hullRadius} from './formations.mjs';
import {isCommittedRouteFleet,routeClashScale,routeFleetHeadroom} from './route-battle-fleet.mjs';
import {localRouteLanes} from './route-clashes.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {shipBudgetFor} from './traffic-profile.mjs';
import {worldRegions} from './world-region.mjs';

const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const wings=world=>world.fleetWaves.filter(wave=>wave.clashId===world.clash.count);
const contacts=world=>wings(world).flatMap(wave=>wave.members);
const scale=world=>routeClashScale(world,world.clash);
const count=world=>npcShipCount(world,{includeIncoming:true});
const budget=world=>shipBudgetFor(world.systemId,world.warLevel);
const advance=(world,seconds)=>advanceClashes(world,seconds,{});

function visit(seed,{systemId='ragesh',year=2259,previous='convoy-interception',flags={},patrols=false}={}){
  const world=seedSimRandom(createWorld(systemId),seed),region=new Map([[systemId,world]]);
  region.missionGraph={year,flags,resolved:[]};
  worldRegions.set(world,region);
  stampWorldWar(world,year,flags,false);
  addPilot(world,'first','First');
  const pilot=world.pilots.get('first');
  Object.assign(pilot,gatePoint(world.gate,0,170,-1850),{docked:false,portId:undefined,yaw:gateYaw(world.gate,Math.PI)});
  world.frontierClock=-500;
  if(patrols)ensureStandingPatrols(world);
  advance(world,0);
  world.clash.row=previous;
  assert.ok(requestRouteClash(world,localRouteLanes(world)[0],pilot),systemId+' seed '+seed);
  return {world,pilot};
}

test('a Narn patrol closes on a reported Centauri Maximus after the encounter scouts are lost',t=>{
  const flight=visit(1,{systemId:'gthar_approach',year:2258,previous:'border-reprisal',patrols:true});
  contact(flight);
  const {world,pilot}=flight;
  assert.equal(world.clash.row,'border-probe');
  const [scouts,guard]=wings(world);
  const picket=guard.members.find(ship=>ship.hullId==='maximus');
  assert.ok(picket);
  const local=world.fleetWaves.filter(wave=>wave.standing&&wave.clashId===undefined&&wave.faction==='narn').flatMap(wave=>wave.members);
  const patrol=local.reduce((best,ship)=>range(ship,picket)<range(best,picket)?ship:best);
  const distance=range(patrol,picket);
  assert.ok(distance>4000,'generated patrol starts beyond its own sensor range');
  Object.assign(pilot,world.clash.center);
  for(const craft of scouts.members)Object.assign(craft,{destroyed:true,hull:0});
  for(const craft of guard.members)if(craft!==picket)Object.assign(craft,{destroyed:true,hull:0});
  for(let i=0;i<90;i++)tick(world,1/30);
  assert.equal(world.clash.winner,'centauri','the original battle still records the lost scouts');
  assert.equal(patrol.npcTarget,picket.id);
  assert.ok(range(patrol,picket)<distance-30,'the patrol physically closes on the reported ship');
  assert.ok(!world.shots.some(shot=>local.some(ship=>ship.id===shot.ownerId)),'patrol does not fire from outside its sensors');
  assert.ok(!patrol.aggressor,'the passing pilot is not the patrol target');
  t.diagnostic('Quadrant 14 patrol closed '+distance.toFixed(0)+' m to '+range(patrol,picket).toFixed(0)+' m in 3 s');
});

test('the surviving picket and responding navy target each other outside protected space',()=>{
  const flight=visit(1,{systemId:'gthar_approach',year:2258,previous:'border-reprisal',patrols:true});
  contact(flight);
  const {world,pilot}=flight,[scouts,guard]=wings(world);
  const [picket]=guard.members;
  assert.equal(picket.hullId,'maximus');
  Object.assign(pilot,world.clash.center);
  const traffic=(id,hullId,faction,position,options={})=>{
    const craft=Object.assign(member(id,hullId,id),position,{faction,fleetFaction:faction},options);
    world.traffic.push(craft);
    return craft;
  };
  const near={x:picket.x,y:picket.y,z:picket.z+1000};
  const reinforcement=traffic('local-frazi','frazi','narn',near);
  const merchant=traffic('merchant','frazi','narn',{...near,x:near.x+180},{kind:'freighter',legalRole:'civilian'});
  const bystander=traffic('visiting-nial','nial','minbari',{...near,x:near.x-180});
  const gate=world.sites.find(site=>site.kind==='gate');
  const sheltered=traffic('sheltered-frazi','frazi','narn',{x:gate.x,y:gate.y,z:gate.z});
  tick(world,1/30);
  assert.ok(scouts.members.some(ship=>ship.id===picket.npcTarget),'picket engages its own opponents at visual contact');
  assert.ok(!reinforcement.npcTarget,'seeing an intact local skirmish does not itself call for reinforcements');
  for(const craft of scouts.members)Object.assign(craft,{disabled:true});
  for(const craft of guard.members.slice(1))Object.assign(craft,{destroyed:true,hull:0});
  tick(world,1/30);
  assert.equal(reinforcement.npcTarget,picket.id);
  assert.equal(picket.npcTarget,reinforcement.id);
  assert.ok([reinforcement,picket,merchant,bystander,sheltered].every(ship=>!ship.aggressor));
  assert.ok([merchant,bystander,sheltered].every(ship=>!ship.npcTarget));
  Object.assign(picket,{x:gate.x+gate.radius+650,y:gate.y,z:gate.z});
  tick(world,1/30);
  assert.ok(range(picket,sheltered)<1700,'protected fighter would otherwise be within normal acquisition range');
  assert.ok(!sheltered.npcTarget);
  assert.notEqual(picket.npcTarget,sheltered.id);
});

test('campaign rivals can engage before a loss while the opening formation keeps its own opponents',()=>{
  const flight=visit(1,{systemId:'ragesh',year:2258,previous:'border-reprisal'});
  contact(flight);
  const {world,pilot}=flight,[scouts,guard]=wings(world);
  assert.equal(world.clash.row,'border-probe');
  assert.ok(opposingFactions(world,scouts.faction,guard.faction));
  Object.assign(pilot,world.clash.center);
  const [picket]=guard.members;
  const patrol=Object.assign(member('navy-frazi','frazi','Narn navy Frazi'),
    {x:picket.x,y:picket.y,z:picket.z+400,faction:'narn',fleetFaction:'narn'});
  world.traffic.push(patrol);
  tick(world,1/30);
  assert.equal(patrol.npcTarget,picket.id,'normal wartime acquisition remains available on a live participant');
  assert.ok(scouts.members.some(ship=>ship.id===picket.npcTarget),'the picket keeps its original opponents despite a closer war rival');
});

function contact({world,pilot,seed}){
  if(world.clash.phase==='live')return;
  const center=world.clash.center;
  // These tests exercise admission and flight after contact. The route-space
  // suite separately flies the pilot to the bearing from the gate.
  for(let i=0;i<8&&world.clash.phase==='abstract';i++){
    const angle=i*Math.PI/4;
    Object.assign(pilot,{x:center.x+3900*Math.cos(angle),y:center.y,z:center.z+3900*Math.sin(angle)});
    advance(world,1);
  }
  assert.equal(world.clash.phase,'live',JSON.stringify({seed,center,remaining:budget(world)-count(world)}));
}

function frontWith(size,options){
  for(let seed=1;seed<=80;seed++){
    const flight=visit(seed,options);
    if(scale(flight.world)?.size===size)return {...flight,seed};
  }
  assert.fail('no '+size+' front among seeded visits');
}

test('seeded contacts follow the sizes their theatre allows, and Epsilon stays small',t=>{
  const counts={patrol:0,tactical:0,fleet:0,major:0};
  for(let seed=1;seed<=160;seed++)counts[scale(visit(seed).world).size]++;
  for(const [tier,share] of Object.entries({patrol:.20,tactical:.25,fleet:.35,major:.20}))
    assert.ok(Math.abs(counts[tier]/160-share)<.08,tier+' '+counts[tier]);
  for(const [options,allowed] of [
    [{year:2258},['warships']],
    [{systemId:'new_harbor',year:2258},['warships']],
    [{systemId:'gthar_approach'},['fleet','major','warships']],
    [{systemId:'epsilon',year:2258},[]],
  ]){
    const seen=new Set();
    for(let seed=1;seed<=40;seed++)seen.add(scale(visit(seed,options).world)?.size);
    assert.deepEqual([...seen].sort(),[...allowed,undefined],JSON.stringify(options));
  }
  t.diagnostic(JSON.stringify(counts));
});

test('major battle fields faction warships and stages reserves as inbound capacity clears',t=>{
  const flight=frontWith('major',{systemId:'proxima',year:2261,previous:'loyalist-interception'}),{world,pilot,seed}=flight;
  contact(flight);
  const initial=contacts(world);
  assert.equal(scale(world).objective,'flagship');
  assert.ok(initial.length>=8&&initial.length<16);
  assert.ok(initial.some(craft=>['omega','nova'].includes(craft.hullId)));
  assert.ok(initial.some(craft=>craft.hullId==='white-star'));
  const cap=budget(world)+routeFleetHeadroom(world);
  assert.ok(cap>budget(world));
  assert.equal(fleetTrafficAdmission(world,1,{allowOverflow:true}),undefined);
  const inbound={id:'incoming-budget-fixture',seconds:-30,members:[]};
  for(let i=count(world);i<cap;i++)inbound.members.push(member('incoming-'+i,'sentri','Incoming escort'));
  assert.ok(inbound.members.length>0);
  world.fleetWaves.push(inbound);
  advance(world,26);
  assert.equal(contacts(world).length,initial.length,'incoming ships hold every open slot');
  assert.ok(world.fleetWaves.includes(inbound),'capacity pressure did not evict this wave');
  inbound.seconds=waveDuration;
  Object.assign(pilot,world.clash.center);
  const reservePoses=new Map();
  for(let step=0;step<12;step++){
    advance(world,4);
    assert.ok(count(world)<=cap);
    for(const craft of contacts(world).filter(craft=>!initial.includes(craft))){
      if(reservePoses.has(craft))continue;
      assert.equal(craft.missionVortex?.kind,'arrive');
      assert.ok(craft.inTransit);
      assert.ok(range(pilot,craft)>=3000);
      for(const peer of contacts(world).filter(peer=>peer!==craft&&peer.missionVortex?.shared.id===craft.missionVortex.shared.id)){
        assert.ok(range(craft,peer)>=clearanceFactor*(hullRadius(craft.hullId)+hullRadius(peer.hullId)));
      }
      reservePoses.set(craft,{x:craft.x,y:craft.y,z:craft.z});
    }
  }
  assert.ok(contacts(world).length>=16&&contacts(world).length<=24);
  world.fleetWaves=world.fleetWaves.filter(wave=>wave!==inbound);
  const reserveIds=new Set([...reservePoses.keys()].map(craft=>craft.id));
  const entering=trafficSnapshot(world).filter(row=>reserveIds.has(row.id));
  assert.ok(entering.length>=4&&entering.every(row=>row.vortex?.kind==='arrive'&&row.vortex?.shared));
  for(let i=0;i<100;i++)tick(world,1/20);
  assert.ok([...reservePoses].some(([craft,pose])=>!craft.inTransit&&range(craft,pose)>10),'reserve craft cross the jump point');
  assert.ok(count(world)<=cap);
  t.diagnostic('Proxima 2261 seed '+seed+' '+world.clash.row+' '+initial.length+' opening / '+contacts(world).length+' total');
});

test('a pilot can open hostilities and take part during major reinforcement',()=>{
  const flight=frontWith('major',{systemId:'proxima',year:2261,previous:'loyalist-interception'}),{world,pilot}=flight;
  contact(flight);
  const victim=wings(world)[0].members.find(craft=>['starfury','thunderbolt'].includes(craft.hullId));
  assert.ok(victim);
  Object.assign(pilot,{x:victim.x,y:victim.y,z:victim.z-250,yaw:0,pitch:0});
  const opening=contacts(world).length;
  let seq=0;
  for(;seq<60&&!victim.damageBy?.[pilot.id];seq++){
    setInput(world,pilot.id,{seq:seq+1,fire:true});
    tick(world,.05);
  }
  assert.ok(victim.damageBy?.[pilot.id]>0,'direct fire can damage a mustering ship');
  setInput(world,pilot.id,{seq:seq+1});
  Object.assign(pilot,world.clash.center);
  for(let i=0;i<400&&!contacts(world).some(craft=>craft.inTransit);i++)tick(world,.05);
  assert.ok(world.clash.elapsed<20,'combat began during the muster period');
  assert.ok(contacts(world).length>opening&&contacts(world).some(craft=>craft.inTransit));
});

test('convoy escape and flagship disabled settle the local objective with both combat wings alive',t=>{
  const convoy=frontWith('fleet',{previous:'narn-counterattack'}),flagship=frontWith('major');
  for(const [flight,protectedHull,escaped] of [[convoy,'cargo',true],[flagship,'octurion',false]]){
    const {world}=flight;
    contact(flight);
    const [attackers,defenders]=wings(world),objective=defenders.members.find(craft=>craft.hullId===protectedHull);
    assert.equal(scale(world).objective,escaped?'convoy':'flagship');
    assert.ok(objective);
    if(escaped){objective.departed=true;objective.destroyed=true;objective.hull=0;}
    else objective.disabled=true;
    assert.ok(attackers.members.some(craft=>craft.hull>0)&&defenders.members.some(craft=>craft.hull>0&&!craft.disabled));
    advance(world,1);
    assert.equal(world.clash.winner,escaped?defenders.faction:attackers.faction);
    assert.ok(world.clash.endedAt>0);
    t.diagnostic('Ragesh 2259 seed '+flight.seed+' '+world.clash.row+' '+scale(world).objective);
  }
});

test('a major convoy battle continues after the transport escapes',()=>{
  const flight=frontWith('major',{previous:'narn-counterattack'}),{world}=flight;
  contact(flight);
  const [,defenders]=wings(world),cargo=defenders.members.find(craft=>craft.hullId==='cargo');
  assert.equal(scale(world).objective,'flagship');
  assert.ok(cargo);
  Object.assign(cargo,{departed:true,destroyed:true,hull:0});
  advance(world,1);
  assert.equal(world.clash.endedAt,null);
  defenders.members[0].disabled=true;
  advance(world,1);
  assert.equal(world.clash.winner,world.clash.sides[0]);
});

test('a major operation with no more reserve arrivals withdraws after combat goes quiet',()=>{
  const flight=frontWith('major',{systemId:'proxima',year:2261,previous:'loyalist-interception'}),{world,pilot}=flight;
  contact(flight);
  Object.assign(pilot,world.clash.center);
  advance(world,21);
  const firstWave=contacts(world).length;
  assert.equal(world.clash.endedAt,null);
  advance(world,35);
  assert.ok(contacts(world).length>firstWave,'an expected reserve wave keeps a quiet battle open');
  assert.equal(world.clash.endedAt,null);
  for(let i=0;i<27&&world.clash.endedAt===null;i++)advance(world,4);
  assert.ok(world.clash.endedAt<world.clash.duration);
  const gone=wings(world).filter(wave=>wave.exit);
  assert.equal(gone.length,1,'one side leaves, the other holds the field');
  assert.ok(gone[0].members.every(craft=>craft.withdrawal||craft.retreating));
});

test('turning away from an expanded fight sends its survivors out of the system',()=>{
  const flight=frontWith('major'),{world,pilot}=flight;
  contact(flight);
  const leaving=wings(world);
  pilot.docked=true;
  advance(world,31);
  assert.equal(world.clash.phase,'idle');
  assert.equal(isCommittedRouteFleet(world),false,'the next encounter cannot inherit a previous flagship or reserves');
  for(const wave of leaving){
    assert.ok(world.fleetWaves.includes(wave));
    assert.equal(wave.clashId,undefined);
    assert.ok(wave.members.every(craft=>craft.withdrawal||craft.retreating));
    assert.ok(wave.members.every(craft=>!craft.coversRetreat),'without another shot');
  }
});
