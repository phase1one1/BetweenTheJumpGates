// Owner decision 2026-12-19: hostile ships that fly as a group fight as a group, everywhere. When one of them spots a pilot, or is hit by one
// at any range, the whole group answers (npc-wing.mjs groupAlert). Real contracts, real spawns, real worlds.
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {contractOpposition} from './combat-rank-scaling.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {reactToAttack,trafficWeapon,usableWeaponRange} from './flight-traffic.mjs';
import {acquirePilotTarget,sensorRange} from './npc-engagement.mjs';
import {advanceMissionSystem,missionOrder} from './mission-system.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from './mission-scenarios.mjs';
import {createRegion,joinRegion,plotCourse,tickRegion} from './regional.mjs';
import {stepWaves} from './mission-effects.mjs';
import {launchFrontierEncounter} from './frontier-encounters.mjs';
import {definitions as sweep,newRegion,place,prepare} from './mission-autoplay-support.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {inHyper} from './hyperspace.mjs';
import {forceAmbush} from './hyperspace-ambush.mjs';
import {forceSites,siteRules} from './hyperspace-sites.mjs';
import {laneWorldOf} from './hyperspace-lane-world.mjs';
import {holdSleepers,steerGuards} from './hyperspace-site-ships.mjs';
import './gate-pilot-transit.mjs';

const DT=1/30;
after(()=>{forceAmbush(null);forceSites(null);});
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const jobs=[];
for(const seed of ['variety-a','variety-b'])for(let epoch=0;epoch<24;epoch++)jobs.push(...generateMissionContracts(seed,2258,epoch));
const bounties=jobs.filter(job=>job.contract.variant==='intercept'&&job.contract.jumps===0);
function pick(scene,level,count){
  const found=bounties.find(job=>(job.contract.scene==='shakedown')===(scene==='shakedown')&&contractOpposition(job,level).length===count);
  assert.ok(found,scene+' contract with '+count+' ships at level '+level);
  return found;
}
// The real contract, accepted at its port, flown to the work site with every wing of the opposition out.
function start(definition,level){
  const region=newRegion(),{contact}=definition,home=region.get(contact.systemId),definitions=[...sweep.filter(d=>d.id!==definition.id),definition];
  addPilot(home,'ace','ace');
  const pilot=home.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.contractLevel=level;
  prepare(region,definition,pilot);place(region,pilot,contact.systemId,{portId:contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1),systemId=definition.contract.workSystemId,world=region.get(systemId);
  advanceMissionSystem(region,DT,definitions);
  for(const wave of run.waves??[])wave.due=0;
  stepWaves(region,run);
  const raiders=()=>findMissionEntities(region,run,'toll-collectors');
  const step=seconds=>{for(let t=0;t<Math.round(seconds/DT);t++){advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);}};
  const at=position=>{place(region,pilot,systemId,{position});Object.assign(pilot,{hull:99999,maxHull:99999});};
  const hit=(ship,owner='ace')=>{
    if(ship.armor>2)ship.armor-=1;else ship.hull-=1;
    world.impacts.push({id:++world.serial,tick:world.tick,ownerId:owner,targetId:ship.id,layer:'armor',x:ship.x,y:ship.y,z:ship.z,expiresAt:world.tick+9});
  };
  return {region,world,run,pilot,raiders,step,at,hit,definitions,systemId};
}
const sightOf=ship=>Math.max(usableWeaponRange(ship,trafficWeapon(ship)),sensorRange(usableWeaponRange(ship,trafficWeapon(ship))));
// `metres` from `ship`, on the side away from `other`.
const beyond=(ship,other,metres)=>{const d=gap(ship,other)||1;return [ship.x+(ship.x-other.x)/d*metres,ship.y+(ship.y-other.y)/d*metres,ship.z+(ship.z-other.z)/d*metres];};

test('an intercept pair: the wingman beyond its own sensors joins as soon as its leader sees the pilot',()=>{
  const c=start(pick('plain',10,2),10),[lead,wing]=c.raiders();
  c.at(beyond(lead,wing,12000));c.step(2);
  assert.ok(c.raiders().every(ship=>!ship.aggressor&&ship.speed===0),'both wait while the pilot is far from both');
  c.at(beyond(lead,wing,3000));
  assert.ok(gap(wing,c.pilot)>sightOf(wing),'the wingman cannot see the pilot itself');
  const before=gap(wing,c.pilot);c.step(5);
  assert.deepEqual(c.raiders().map(ship=>ship.aggressor),['ace','ace']);
  assert.ok(gap(wing,c.pilot)<before-200,'and it is closing');
});

test('an intercept pair: a hit on either ship from beyond all sensors brings both, and a wing that arrives later joins the fight',()=>{
  for(const struck of [0,1]){
    const c=start(pick('plain',10,2),10),[lead,wing]=c.raiders();
    c.at(beyond(lead,wing,9000));c.step(1);
    c.hit(c.raiders()[struck]);c.step(1);
    assert.deepEqual(c.raiders().map(ship=>ship.aggressor),['ace','ace'],'hit on ship '+struck);
  }
  // The first ship is already beaten when the second arrives: the group still knows about the pilot, also after a save and load.
  const c=start(pick('plain',10,2),10),[lead,wing]=c.raiders();
  wing.missionHold=true;c.at(beyond(lead,wing,9000));c.step(1);c.hit(lead);c.step(1);
  assert.equal(wing.aggressor,null,'a held ship keeps its hold');
  c.run.groups=JSON.parse(JSON.stringify(c.run.groups));
  Object.assign(lead,{hull:0,destroyed:true});wing.missionHold=false;c.step(2);
  assert.equal(wing.aggressor,'ace');
});

test('a lone champion sent after freighters turns on a pilot who shoots it from 2 km and from 4 km',()=>{
  const champions=['variety-a','variety-b','c','d'].flatMap(seed=>Array.from({length:24},(_,epoch)=>generateMissionContracts(seed,2258,epoch)).flat());
  const definition=champions.find(job=>{const pack=job.contract.scene==='shakedown'&&job.contract.jumps===0&&contractOpposition(job,10);return pack.length===1&&pack[0].tier==='champion';});
  assert.ok(definition,'a lone champion at level 10');
  for(const range of [2000,4000]){
    const c=start(definition,10),boss=c.raiders()[0],ward=findMissionEntities(c.region,c.run,'haulers')[0];
    c.at(beyond(boss,ward,-range));c.step(2);// on the freighters' side: they are attacked once a pilot is near them
    assert.ok(boss.missionEscortStaging,'still holding its fire');
    assert.notEqual(boss.aggressor,'ace','an idle pilot draws nothing');
    c.hit(boss);c.step(.5);
    assert.equal(boss.aggressor,'ace','turned on the shooter at '+range+' m');
    assert.equal(boss.missionEscortStaging,undefined);assert.equal(boss.missionHoldFire,false);
    c.step(12);
    assert.notEqual(boss.npcTarget,null,'with no more hits it goes back to its freighters');
  }
});

test('a group that waits for a pilot (escortWaitSeconds) fights the one who shoots it from afar, and still leaves its ward alone',()=>{
  const definition=structuredClone(bounties.find(job=>job.contract.scene==='shakedown'&&contractOpposition(job,10).length===2));let set=0;
  for(const node of Object.values(definition.nodes))for(const effect of [...node.enter??[],...(node.events??[]).flatMap(event=>event.effects)])
    if(effect.attackGroup==='haulers'&&effect.escortGraceSeconds!==undefined){effect.escortWaitSeconds=200;set++;}
  assert.ok(set,'the order carries the wait');
  const c=start(definition,10),pack=c.raiders(),ward=findMissionEntities(c.region,c.run,'haulers')[0];
  // Near enough to set the raiders on the freighters, not near enough to have arrived.
  c.at([ward.x,ward.y+2700,ward.z]);c.step(1);c.hit(pack[0]);c.step(1);
  assert.ok(c.raiders().some(ship=>ship.aggressor==='ace'),'it fights back');
  assert.ok(c.raiders().every(ship=>ship.missionEscortStaging&&!ship.missionEscortStaging.arrived),'the ward is still left alone');
  // At the ward, a hit starts the fight at once as it does for any group.
  c.at([ward.x,ward.y+100,ward.z]);c.step(.5);c.hit(c.raiders()[0]);c.step(.5);
  assert.ok(c.raiders().every(ship=>!ship.missionEscortStaging));
});

test('a shakedown pack keeps a raider on the freighters whichever ship is hit, and the whole pack stops holding fire',()=>{
  for(const [level,count] of [[10,2],[14,3],[14,4]]){
    const definition=bounties.find(job=>job.contract.scene==='shakedown'&&contractOpposition(job,level).length===count);
    assert.ok(definition,count+' raiders');
    for(let struck=0;struck<count;struck++){
      const c=start(definition,level),ward=findMissionEntities(c.region,c.run,'haulers').map(ship=>ship.id);
      assert.equal(c.raiders().length,count);
      c.at(beyond(c.raiders()[struck],findMissionEntities(c.region,c.run,'haulers')[0],-1800));c.step(2);
      assert.ok(c.raiders().every(ship=>ship.missionAttackGroup==='haulers'),'the pack is on the freighters');
      c.hit(c.raiders()[struck]);c.step(.5);
      const pack=c.raiders();
      assert.equal(pack[struck].aggressor,'ace');
      assert.ok(pack.some(ship=>ward.includes(ship.npcTarget)),count+' raiders, ship '+struck+' hit: one still attacks a freighter');
      assert.ok(pack.filter(ship=>ship.aggressor==='ace').length<=Math.max(1,Math.floor(count/2)),'the pilot is not mobbed by the whole pack');
      assert.ok(pack.every(ship=>!ship.missionEscortStaging&&!ship.missionHoldFire));
    }
  }
});

test('a pilot who docks or leaves strands nothing, and a second pilot who joins is fought by the group',()=>{
  const c=start(pick('plain',10,2),10),[lead,wing]=c.raiders();
  c.at(beyond(lead,wing,3000));c.step(2);
  c.pilot.docked=true;c.step(1);
  assert.ok(c.raiders().every(ship=>!ship.aggressor&&!ship.npcTarget&&ship.speed===0),'nobody chases a docked pilot');
  c.pilot.docked=false;
  addPilot(c.world,'two','Two');const two=c.world.pilots.get('two');two.legalId='seat:two';
  assert.ok(missionOrder(c.region,two,{action:'helpAndTrack',runId:c.run.id,runRevision:c.run.revision},c.definitions));
  c.world.pilots.delete('ace');// the first pilot jumps away
  place(c.region,two,c.systemId,{position:beyond(lead,wing,3000)});Object.assign(two,{hull:99999,maxHull:99999});
  c.step(2);
  assert.deepEqual(c.raiders().map(ship=>ship.aggressor),['two','two']);
  c.world.pilots.delete('two');c.step(1);
  assert.ok(c.raiders().every(ship=>!ship.aggressor&&!ship.npcTarget));
});

test('separate groups do not alert each other; a hold, a post and a route stay put when a groupmate is hit',()=>{
  const region=createRegion(),world=region.get('epsilon');world.traffic=[];world.ambientTraffic=[];world.targets=[];
  addPilot(world,'ace','Ace');const pilot=world.pilots.get('ace');Object.assign(pilot,{x:0,y:6000,z:-9000,docked:false});
  const run={id:'groups',stage:'active',title:'Groups',members:[{id:'ace'}],groups:{},receipts:[]};
  const spawn=(group,x,count)=>{
    applyMissionEffect(region,{},run,{type:'spawn',group,systemId:'epsilon',position:[x,6000,0],ships:[{hullId:'frazi',name:group,count}],hostile:true},group);
    return findMissionEntities(region,run,group);
  };
  const [struck,held,anchored,ceased,free]=spawn('one',0,5),other=spawn('two',5000,2);
  held.missionHold=true;anchored.missionAnchored=true;ceased.missionCeased=true;
  const spots=[held,anchored,ceased].map(ship=>({x:ship.x,y:ship.y,z:ship.z}));
  const step=seconds=>{for(let i=0;i<seconds*30;i++){moveMissionEntities(region,run,DT);tickRegion(region,DT);}};
  step(1);assert.ok([struck,free,...other].every(ship=>!ship.aggressor),'nobody has seen the pilot');
  struck.hull-=1;world.impacts.push({id:++world.serial,tick:world.tick,ownerId:'ace',targetId:struck.id,layer:'hull',x:0,y:0,z:0,expiresAt:world.tick+9});
  step(2);
  assert.equal(struck.aggressor,'ace');assert.equal(free.aggressor,'ace');
  [held,anchored,ceased].forEach((ship,i)=>{assert.ok(gap(ship,spots[i])<1,'kept its place');assert.ok(!ship.aggressor,'kept its orders');});
  assert.ok(other.every(ship=>!ship.aggressor),'the other group was not told');
});

test('a hit from a pilot outside the run draws the whole group on that pilot',()=>{
  const c=start(pick('plain',10,2),10),[lead,wing]=c.raiders();
  c.at(beyond(lead,wing,12000));
  addPilot(c.world,'visitor','Visitor');const visitor=c.world.pilots.get('visitor');visitor.legalId='seat:visitor';
  place(c.region,visitor,c.systemId,{position:beyond(lead,wing,3000)});Object.assign(visitor,{hull:99999,maxHull:99999});
  c.step(1);assert.ok(c.raiders().every(ship=>ship.aggressor!=='visitor'));
  c.hit(lead,'visitor');reactToAttack(c.world,lead,visitor,1);c.step(1);
  assert.deepEqual(c.raiders().map(ship=>ship.aggressor),['visitor','visitor']);
});

test('hyperspace site guards wake together when one is hit or sees a pilot',()=>{
  forceAmbush('none');forceSites('loot');
  const region=createRegion();initializeMissionSystem(region,[]).year=2259;
  joinRegion(region,'p','p');tickRegion(region,DT);
  for(const world of region.values())world.fleetWaves=[];
  const source=region.get('epsilon'),pilot=source.pilots.get('p');
  assert.equal(plotCourse(source,'p',{destination:'gorash'}),true);
  placeAtSlot(source,pilot);pilot.gateStage.staged=true;
  for(let i=0;i<1200&&!inHyper(pilot);i++)tickRegion(region,DT);
  region.hyper.instances[pilot.hyper.instance].siteYear=2259;
  tickRegion(region,DT);
  const world=laneWorldOf(region.hyper.instances[pilot.hyper.instance]);
  const sites=Map.groupBy(world.raiders.filter(ship=>ship.guardAsleep),ship=>ship.siteId);
  const guards=[...sites.values()].find(list=>list.length>1);
  assert.ok(guards,'a site with two or more guards');
  const target={id:'p',name:'p',hull:100,x:guards[0].x,y:guards[0].y+siteRules.wakeM+4000,z:guards[0].z};
  const others=world.raiders.filter(ship=>ship.guardAsleep&&ship.siteId!==guards[0].siteId&&gap(ship,target)>siteRules.wakeM);
  steerGuards(world,[target],DT);assert.ok(guards.every(ship=>ship.guardAsleep));
  guards[0].hull-=1;holdSleepers(world,[target]);
  assert.ok(guards.every(ship=>!ship.guardAsleep&&ship.aggressor==='p'),'one hit wakes them all');
  assert.ok(others.every(ship=>ship.guardAsleep),'the next site sleeps on');
  for(const ship of guards)Object.assign(ship,{guardAsleep:true,aggressor:null,hull:ship.maxHull});
  guards[1].x+=2000;target.y=guards[0].y+siteRules.wakeM-100;
  assert.ok(gap(guards[1],target)>siteRules.wakeM);
  steerGuards(world,[target],DT);
  assert.ok(guards.every(ship=>!ship.guardAsleep),'one sighting wakes them all');
});

// A real route wave of the frontier, with its members spread so that only the first can see the pilot.
function ambientWave({role,fleetFaction}){
  for(const id of ['kar_desh_belt','thorn_pass','farpoint_relay','narn','new_harbor','centauri_prime','sol']){
    const world=createWorld(id);
    for(const wave of world.fleetWaves){
      const armed=wave.members.filter(craft=>trafficWeapon(craft)&&craft.kind!=='freighter');
      if(armed.length<2)continue;
      for(const craft of armed)Object.assign(craft,{legalRole:role,fleetFaction,faction:fleetFaction,aggressor:null,npcTarget:null,alertSeconds:0,inTransit:false});
      wave.faction=fleetFaction;
      addPilot(world,'ace','Ace');const pilot=world.pilots.get('ace');
      Object.assign(pilot,{x:18000,y:4000,z:18000,docked:false});
      armed.forEach((craft,i)=>Object.assign(craft,{x:pilot.x,y:pilot.y,z:pilot.z+3000+i*2500}));
      return {world,pilot,wave,armed};
    }
  }
  assert.fail('no armed wave');
}
test('an ambient pirate group: one sighting or one hit brings every ship of the wave',()=>{
  const seen=ambientWave({role:'pirate',fleetFaction:'outlaw'}),reach=trafficWeapon(seen.armed[0]).range;
  assert.ok(gap(seen.armed[1],seen.pilot)>sensorRange(reach));
  acquirePilotTarget(seen.world,seen.armed[0],reach,{pirate:true,wing:seen.armed});
  assert.ok(seen.armed.every(craft=>craft.aggressor==='ace'));
  const shot=ambientWave({role:'pirate',fleetFaction:'outlaw'});
  shot.armed[1].hull-=1;reactToAttack(shot.world,shot.armed[1],shot.pilot,1);
  assert.ok(shot.armed.every(craft=>craft.aggressor==='ace'),'pirates do not shrug off a first hit');
});
test('a neutral group still ignores a single stray hit, and its wing never joins against a pilot who is not its enemy',()=>{
  const {world,pilot,armed}=ambientWave({role:'civilian',fleetFaction:'earth'});
  assert.equal(acquirePilotTarget(world,armed[0],trafficWeapon(armed[0]).range,{wing:armed}),null);
  armed[0].hull-=1;reactToAttack(world,armed[0],pilot,1);
  assert.ok(armed.every(craft=>!craft.aggressor));
  assert.match(pilot.account.lawNotice,/Watch your fire/);
});

test('raiders on a distress call: the one that is hit turns on the pilot, the other stays on the freighter',()=>{
  const world=createWorld('riftwatch');addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');Object.assign(pilot,{x:15000,y:1000,z:15000,docked:false});
  let event;for(const roll of [.5,.21,.12,.65,.9]){launchFrontierEncounter(world,pilot,'distress',()=>roll);event=world.frontierEncounter;if(event?.attackerIds.length===2)break;world.frontierEncounter=null;world.raiders=[];}
  assert.equal(event?.attackerIds.length,2);
  const region={ships:()=>event.attackerIds.map(id=>world.raiders.find(ship=>ship.id===id))},[struck,mate]=region.ships();
  world.impacts.push({id:++world.serial,tick:world.tick,ownerId:'ace',targetId:struck.id,layer:'hull',x:0,y:0,z:0,expiresAt:world.tick+9});
  // The real traffic step, as flight.mjs runs it.
  return import('./flight.mjs').then(({tick})=>{
    tick(world,DT);
    assert.equal(struck.aggressor,'ace');assert.equal(struck.npcTarget,null);
    assert.equal(mate.npcTarget,event.freighterId);assert.ok(!mate.aggressor);
    for(let i=0;i<11*30;i++)tick(world,DT);
    assert.ok(!struck.aggressor,'the provocation lapses');
  });
});
