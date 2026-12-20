import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {applyMissionEffect,findMissionEntities,migratePendingEscortGrace,moveMissionEntities} from './mission-scenarios.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';

// Escort fights must be fair and readable. Owner report: the Narn evacuation transport was disabled about 8 s after
// launch, before the escort could arrive, and the raiders then circled it idly; shooting a raider changed nothing.
function fixture(pilotPosition){
  const region=createRegion(),world=region.get('epsilon');world.traffic=[];world.ambientTraffic=[];world.targets=[];
  addPilot(world,'p','Escort');const pilot=world.pilots.get('p');Object.assign(pilot,{x:pilotPosition[0],y:pilotPosition[1],z:pilotPosition[2],docked:false});
  const run={id:'fair',stage:'active',title:'Fair',members:[{id:'p'}],groups:{},receipts:[]};
  const spawn=(group,position,hostile,extra={})=>applyMissionEffect(region,{},run,{type:'spawn',group,systemId:'epsilon',position,ships:[{hullId:hostile?'frazi':'cargo',name:group,count:hostile?2:1}],hostile,...extra},group);
  spawn('ward',[0,6000,1000],false,{route:{destination:[0,6000,4000],speed:25}});
  spawn('attackers',[0,6000,1900],true,{attackGroup:'ward'});
  return {region,world,pilot,run,ward:findMissionEntities(region,run,'ward')[0],attackers:findMissionEntities(region,run,'attackers')};
}
const health=s=>s.hull+s.armor+s.shield;
function advance(c,seconds,each){for(let i=0;i<seconds*30;i++){moveMissionEntities(c.region,c.run,1/30);tickRegion(c.region,1/30);each?.(i/30);}}

test('attackers engage the ward even when the pilot is far away',()=>{
  const c=fixture([9000,6000,0]),before=health(c.ward),z0=c.attackers[0].z;
  advance(c,4);
  assert.ok(!c.ward.disabled,'the ward is still active while attackers engage');
  assert.ok(health(c.ward)<before,'the attack order permits damage without a nearby escort');
  assert.ok(c.attackers.every(a=>a.npcTarget===c.ward.id),'they are already hunting the ward');
  assert.ok(c.attackers[0].z<z0-300,'and have closed on it');
});

test('an attacker that is shot turns on the pilot who shot it; an idle pilot nearby does not',()=>{
  const idle=fixture([0,6000,1300]);
  advance(idle,6);
  assert.ok(idle.attackers.every(a=>a.aggressor!==idle.pilot.id),'an idle pilot draws no fire');
  const c=fixture([0,6000,1300]);
  advance(c,3);
  c.attackers[0].shield=Math.max(0,c.attackers[0].shield-10);c.attackers[0].armor-=5; // the pilot hits raider 0
  c.world.impacts.push({targetId:c.attackers[0].id,ownerId:c.pilot.id,tick:c.world.tick,layer:'armor'});
  advance(c,1);
  assert.equal(c.attackers[0].aggressor,c.pilot.id,'the raider goes hostile to the pilot');
  assert.equal(c.attackers[0].npcTarget,null);
  assert.notEqual(c.attackers[1].aggressor,c.pilot.id,'its wingman keeps to the ward');
  advance(c,11);
  assert.equal(c.attackers[0].aggressor===c.pilot.id||c.attackers[0].npcTarget===c.ward.id,true,'after the provocation lapses it returns to the ward');
});

test('ward attackers identify the shooter and a surviving split wave restores ward coverage',()=>{
  const c=fixture([0,6000,1300]);
  const [lead,escort]=c.attackers;
  addPilot(c.world,'q','Nearest');
  const q=c.world.pilots.get('q');
  Object.assign(q,{x:lead.x,y:lead.y,z:lead.z,docked:false});c.run.members.push({id:q.id});
  const step=()=>moveMissionEntities(c.region,c.run,.05);
  step();
  lead.armor--;step();
  assert.equal(lead.npcTarget,c.ward.id,'unattributed damage does not implicate either pilot');
  c.world.impacts.push({targetId:lead.id,ownerId:c.pilot.id,tick:c.world.tick,layer:'armor'});
  lead.armor--;step();
  assert.equal(lead.aggressor,c.pilot.id,'return fire goes to the shooter even with a closer bystander');
  c.run.groups.attackers.config.attackPattern='split';
  c.world.sites.push({kind:'port',x:q.x,y:q.y,z:q.z,radius:40});
  c.pilot.docked=true;
  step();
  assert.ok(c.attackers.every(ship=>ship.npcTarget===c.ward.id),'both avoid protected and docked pilots');
  c.world.sites.pop();step();
  assert.equal(escort.aggressor,q.id);
  lead.disabled=true;step();
  assert.equal(escort.npcTarget,c.ward.id,'the surviving escort resumes its primary order');
});

// P5 chapter 2: the Narn relief run is now 2.2 The Coming of Shadows (Ka’Dar out of the Narn departure lane).
test('2.2 Narn relief: the transport is untouched 7 s after the escort arrives and the raiders are closing on it',()=>{
  const id='ch2-coming-of-shadows',def=missionDefinitions.find(d=>d.id===id);
  const region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);
  addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:true,portId:'station',legalId:'seat-0'});region.missionOnline=new Set(['seat-0']);
  pilot.account.consequences={access:{epsilon:['blue']}};
  const state=initializeMissionSystem(region,missionDefinitions);
  state.year=2259;state.resolved=missionDefinitions.filter(d=>d.id!==id).map(d=>d.id);state.completed=[...(def.requirements.completed??[])];
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:state.worldRevision},missionDefinitions),state.notice);
  const run=state.runs.at(-1);
  const move=(systemId,fields)=>{for(const w of region.values())w.pilots.delete(pilot.id);region.get(systemId).pilots.set(pilot.id,pilot);Object.assign(pilot,{docked:false,portId:null,speed:0,...fields});};
  const step=dt=>{advanceMissionSystem(region,dt,missionDefinitions);tickRegion(region,dt);};
  assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,choiceId:'go',runRevision:run.revision},missionDefinitions));
  const anchorage=region.get('narn').sites.find(site=>site.id==='narn-port');move('narn',{x:anchorage.x,y:anchorage.y,z:anchorage.z,docked:true,portId:'narn-port'});step(.05);
  assert.equal(run.node,'berths');
  assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,choiceId:'list',runRevision:run.revision},missionDefinitions));
  move('narn',{x:300,y:80,z:900});step(.05);
  const transport=findMissionEntities(region,run,'relief')[0],raiders=findMissionEntities(region,run,'raiders'),deserter=findMissionEntities(region,run,'deserter')[0];
  // Ward attackers: the split pattern's first raider and the deserter, who flies in his own group.
  const wardAttackers=[raiders[0],deserter],start=wardAttackers.map(r=>Math.hypot(r.x-transport.x,r.z-transport.z));
  for(let i=0;i<7*20;i++)step(.05);
  assert.equal(run.node,'escort','the escort is still running');
  assert.ok(!transport.disabled&&transport.hull>=transport.maxHull,'the transport has taken no damage yet');
  wardAttackers.forEach((ship,i)=>assert.ok(Math.hypot(ship.x-transport.x,ship.z-transport.z)<start[i]-300,'ward attacker '+i+' has closed on the transport'));
  // They wait out by the lane buoy, so the pilot flies there beside the transport; the blocker turns on the pilot once the two are within its reach.
  for(let i=0;i<40*20&&raiders[1].aggressor!==pilot.id;i++){Object.assign(pilot,{x:transport.x+200,y:transport.y+60,z:transport.z,vx:0,vy:0,vz:0,speed:0});pilot.hull=pilot.maxHull;step(.05);}
  assert.equal(raiders[1].aggressor,pilot.id,'the other raider engages the escort');
});

test('real escort spawns split ward pressure and nearest flying wing pilot; old definitions keep ward targeting',()=>{
  const chapter=missionDefinitions.find(d=>d.id==='ch2-coming-of-shadows').nodes.escort.enter.find(e=>e.group==='raiders');
  const convoy=generateMissionContracts('contracts-test',2258,0,{flags:{}}).find(d=>d.contract.variant==='convoy');
  assert.ok(convoy);
  for(const [nodeId,node] of Object.entries(convoy.nodes))for(const effect of node.enter??[]){
    if(effect.type==='spawn'&&effect.hostile&&effect.attackGroup){assert.notEqual(nodeId,convoy.start);assert.ok(effect.escortGraceSeconds>=24,'the escort has time to arrive');}
  }
  const wave=Object.values(convoy.nodes).flatMap(n=>n.enter??[]).find(e=>e.attackPattern==='split');
  assert.ok(wave);
  for(const original of [chapter,wave]){
    for(const legacy of [false,true]){
      const c=fixture([0,6000,1000]);
      addPilot(c.world,'q','Second');const q=c.world.pilots.get('q');Object.assign(q,{x:100,y:6000,z:1800,docked:false});c.run.members.push({id:'q'});
      addPilot(c.world,'stranger','Unenrolled');const stranger=c.world.pilots.get('stranger');Object.assign(stranger,{x:0,y:6000,z:1900,docked:false});
      const spawn=structuredClone(original);Object.assign(spawn,{group:'real',systemId:'epsilon',position:[0,6000,1900],attackGroup:'ward'});
      // Exercise a two-ship rank-scaled wave without changing its hull or loadout.
      spawn.ships=[{...spawn.ships[0],count:2}];if(legacy)delete spawn.attackPattern;
      applyMissionEffect(c.region,{},c.run,spawn,'real');
      const ships=findMissionEntities(c.region,c.run,'real');moveMissionEntities(c.region,c.run,.05);
      assert.equal(ships[0].npcTarget,c.ward.id);
      assert.equal(ships[1].aggressor,legacy?null:q.id);
      if(legacy)assert.equal(ships[1].npcTarget,c.ward.id);
      else {
        // Nearly equal distances do not make the fighter flicker between two pilots.
        Object.assign(q,{x:ships[1].x+50,y:ships[1].y,z:ships[1].z});Object.assign(c.pilot,{x:ships[1].x+30,y:ships[1].y,z:ships[1].z});moveMissionEntities(c.region,c.run,.05);assert.equal(ships[1].aggressor,q.id);
        Object.assign(c.pilot,{x:ships[1].x,y:ships[1].y,z:ships[1].z});q.x=ships[1].x+500;moveMissionEntities(c.region,c.run,.05);assert.equal(ships[1].aggressor,c.pilot.id);
        // The run's group config survives JSON save/load; no transient ship role is required.
        c.run.groups=JSON.parse(JSON.stringify(c.run.groups));
        c.pilot.docked=true;moveMissionEntities(c.region,c.run,.05);assert.equal(ships[1].aggressor,q.id);
        q.docked=true;moveMissionEntities(c.region,c.run,.05);assert.equal(ships[1].npcTarget,c.ward.id);
      }
    }
  }
});

test('split attack pattern is restricted to hostile ward-bound spawns',()=>{
  const def=structuredClone(missionDefinitions.find(d=>d.id==='ch2-coming-of-shadows'));
  const spawn=def.nodes.escort.enter.find(e=>e.group==='raiders');
  const definitions=missionDefinitions.map(d=>d.id===def.id?def:d);
  validateMissionDefinitions(definitions);
  spawn.attackPattern='unknown';assert.throws(()=>validateMissionDefinitions(definitions),/split attack pattern/);
  spawn.attackPattern='split';spawn.hostile=false;assert.throws(()=>validateMissionDefinitions(definitions),/split attack pattern/);
  spawn.hostile=true;delete spawn.attackGroup;assert.throws(()=>validateMissionDefinitions(definitions),/split attack pattern/);
});

test('escort grace is explicit, finite, and only allowed on a hostile attack order',()=>{
  const def=structuredClone(missionDefinitions.find(d=>d.id==='ch2-coming-of-shadows'));
  const spawn=def.nodes.escort.enter.find(e=>e.group==='raiders');
  const definitions=missionDefinitions.map(d=>d.id===def.id?def:d);
  validateMissionDefinitions(definitions);
  for(const invalid of [-1,Infinity,61,'8']){spawn.escortGraceSeconds=invalid;assert.throws(()=>validateMissionDefinitions(definitions),/invalid escort grace/);}
  spawn.escortGraceSeconds=8;spawn.hostile=false;assert.throws(()=>validateMissionDefinitions(definitions),/invalid escort grace|split attack pattern/);
});

test('an older pinned real escort gains only its pending authored grace',()=>{
  for(const [id,group] of [['ch1-mind-war','lane-raiders'],['ch2-coming-of-shadows','raiders']]){
    const current=missionDefinitions.find(d=>d.id===id),nodeId=Object.keys(current.nodes).find(key=>current.nodes[key].enter?.some(effect=>effect.group===group));
    for(const state of ['pending','unticked','released','retargeted']){
      const c=fixture([9000,6000,0]),old=structuredClone(current);old.version--;delete old.nodes[nodeId].enter.find(effect=>effect.group===group).escortGraceSeconds;
      c.run.definitionSnapshot=JSON.parse(JSON.stringify(old));c.run.definitionVersion=old.version;
      const spawn=c.run.definitionSnapshot.nodes[nodeId].enter.find(effect=>effect.group===group);
      if(state!=='pending'){
        applyMissionEffect(c.region,{},c.run,{...spawn,systemId:'epsilon'},'legacy');
        const ship=findMissionEntities(c.region,c.run,group)[0];
        if(state==='released')Object.assign(ship,{missionHealth:1,missionEscortSeen:true,missionHoldFire:false});
        if(state==='retargeted')ship.missionCombatMovement=true;
      }
      migratePendingEscortGrace(c.region,c.run,current);
      assert.equal(spawn.escortGraceSeconds,8);
      if(state!=='pending')assert.equal(!!findMissionEntities(c.region,c.run,group)[0].missionEscortStaging,state==='unticked');
      migratePendingEscortGrace(c.region,c.run,current);
    }
  }
});
