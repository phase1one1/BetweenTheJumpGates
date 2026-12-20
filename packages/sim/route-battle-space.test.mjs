import assert from 'node:assert/strict';
import test from 'node:test';
import {battleCueFor} from './clash-aid.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {liveBattleCache} from './battle-aftermath.mjs';
import {advanceClashes,reportedClashSeconds,requestRouteClash} from './fleet-ops.mjs';
import {npcShipCount} from './fleet-roster.mjs';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {runHeading} from './gate-run.mjs';
import {livePassengerPod} from './passenger-pods.mjs';
import {localRouteLanes} from './route-clashes.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {shipBudgetFor} from './traffic-profile.mjs';
import {worldRegions} from './world-region.mjs';

const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const radius=point=>Math.hypot(point.x,point.y,point.z);
const ships=world=>world.fleetWaves.filter(wave=>wave.clashId!==undefined).flatMap(wave=>wave.members);

function visit(systemId,year,seed){
  const world=seedSimRandom(createWorld(systemId),seed);
  const region=new Map([[systemId,world]]),flags={'canon.ancientsDeparted':year>=2261};
  const clock={seconds:0};
  world.clock=region.clock=()=>1000*clock.seconds;
  region.missionGraph={year,flags,resolved:[]};
  worldRegions.set(world,region);
  stampWorldWar(world,year,flags,false);
  addPilot(world,'first','First');
  const pilot=world.pilots.get('first'),pose=gatePoint(world.gate,0,170,-1850);
  Object.assign(pilot,pose,{docked:false,portId:undefined,yaw:gateYaw(world.gate,Math.PI)});
  world.frontierClock=-500;
  return {world,pilot,clock,region};
}

function admit(world,pilot){
  return requestRouteClash(world,localRouteLanes(world)[0],pilot);
}

function approachInput(pilot,where,seq){
  const heading=runHeading(pilot,where),yaw=heading.yaw-pilot.yaw,distance=range(pilot,where);
  return {seq,turn:Math.atan2(Math.sin(yaw),Math.cos(yaw))*5,look:(heading.pitch-pilot.pitch)*5,
    thrust:distance>3350?.7:0,brake:distance<=3350};
}

function outerVisit(){
  for(let seed=1;seed<=20;seed++){
    const flight=visit('zagros',2261,seed);
    if(admit(flight.world,flight.pilot)&&radius(flight.world.clash.center)>=20000)return flight;
  }
  assert.fail('the seeded visits include an outer battle');
}

test('120 seeded arrivals per system place safe battles across the three real-space bands',t=>{
  for(const [systemId,year] of [['gthar_approach',2259],['zagros',2261]]){
    const totals=[0,0,0];
    for(let seed=1;seed<=120;seed++){
      const {world,pilot}=visit(systemId,year,seed);
      assert.ok(admit(world,pilot),'admitted '+systemId+' seed '+seed);
      const center=world.clash.center,r=radius(center);
      totals[r<10000?0:r<20000?1:2]++;
      assert.ok(r<30000 && encounterPositionClear(world,center,120));
      for(const ship of ships(world)){
        assert.ok(encounterPositionClear(world,ship,120));
        assert.ok(range(ship,pilot)>=3000);
      }
      assert.ok(npcShipCount(world,{includeIncoming:true})<=shipBudgetFor(systemId,world.warLevel));
    }
    t.diagnostic(systemId+' inner/middle/outer '+totals.join('/'));
    for(const [index,share] of [.5,.35,.15].entries())assert.ok(Math.abs(totals[index]/120-share)<.11);
  }
});

test('a starter flies to a saved outer report using the flight cue and sees real crossfire on one shared clock',t=>{
  const {world,pilot,clock}=outerVisit();
  const {center,count,duration}=world.clash,initialCue=battleCueFor(world,pilot);
  assert.equal(world.clash.phase,'abstract');
  assert.deepEqual(initialCue.members,[]);
  assert.match(pilot.encounterHail.text,/Locate battle in Comms/);
  assert.equal(initialCue.id+'-open',pilot.encounterHail.id);
  assert.equal(ships(world).length,0);
  const dt=.1;
  let second,firstHit,started;
  for(let i=0;i<(duration+40)/dt&&!firstHit;i++){
    clock.seconds+=dt;
    if(i===350){
      world.clash=JSON.parse(JSON.stringify(world.clash));
      addPilot(world,'second','Second');
      second=world.pilots.get('second');
      Object.assign(second,gatePoint(world.gate,0,-170,-1850),{docked:false,portId:undefined});
      assert.equal(world.clash.phase,'abstract');
      assert.ok(reportedClashSeconds(world,world.clash)<duration);
      assert.equal(battleCueFor(world,pilot).id,initialCue.id,'the locator survives the opening and reload');
    }
    const cue=battleCueFor(world,pilot);
    setInput(world,pilot.id,approachInput(pilot,cue??center,i+1));
    tick(world,dt);
    if(world.clash.phase==='abstract'){
      assert.equal(world.clash.duration,duration,'another pilot does not extend the report');
      assert.equal(ships(world).length,0);
      if(second)assert.equal(battleCueFor(world,second)?.id,initialCue.id);
    }
    if(world.clash.phase==='live'){
      started??=clock.seconds;
      assert.equal(world.clash.count,count);
      assert.equal(battleCueFor(world,pilot)?.id,initialCue.id);
      const factions=new Map(ships(world).map(ship=>[ship.id,ship.fleetFaction]));
      firstHit=world.impacts.find(impact=>factions.has(impact.ownerId)&&factions.has(impact.targetId)&&
        factions.get(impact.ownerId)!==factions.get(impact.targetId));
    }
  }
  t.diagnostic('center '+Math.round(radius(center))+' m, genuine approach '+started?.toFixed(1)+' s, window '+duration.toFixed(1)+' s');
  assert.ok(started>=35&&started<duration);
  assert.ok(firstHit,'one wing hit the other during live crossfire');
  assert.ok(ships(world).every(ship=>ship.aggressor!==pilot.id));
  assert.equal(pilot.account.encounterHistory,undefined);
  const before=world.clash.elapsed,combatDuration=world.clash.duration,waveIds=world.clash.waveIds;
  Object.assign(second,{x:pilot.x,y:pilot.y+450,z:pilot.z});
  advanceClashes(world,1,{});
  assert.equal(world.clash.elapsed,before+1);
  assert.equal(world.clash.duration,combatDuration);
  assert.deepEqual(world.clash.waveIds,waveIds);
});

test('a spatial report expires once and yields no recovery or participation to a pilot who stays away',()=>{
  const {world,pilot,region}=outerVisit();
  const {id}=battleCueFor(world,pilot);
  advanceClashes(world,world.clash.duration+1,{});
  assert.equal(world.clash.phase,'idle');
  assert.equal(world.clash.log.length,1);
  assert.equal(world.clash.log[0].abstract,true);
  assert.equal(ships(world).length,0);
  assert.equal(battleCueFor(world,pilot),undefined);
  assert.equal(pilot.account.encounterHistory,undefined);
  assert.equal(liveBattleCache(world,id),undefined);
  assert.equal(livePassengerPod(world,id),undefined);
  assert.equal(region.missionGraph.localEffects,undefined);
});

test('a remote pilot can locate a standing-war report and a local story engagement cancels it',()=>{
  const {world,pilot}=visit('selari_crossing',2259,1);
  Object.assign(pilot,{x:-25000,y:0,z:0});
  advanceClashes(world,0,{});
  world.watchSeconds=12;
  world.clash.timer=0;
  advanceClashes(world,.1,{});
  assert.equal(world.clash.row,'centauri-narn-war');
  assert.equal(world.clash.phase,'abstract');
  const cue=battleCueFor(world,pilot);
  assert.ok(range(cue,pilot)>4000);
  assert.match(pilot.encounterHail.text,/Centauri and Narn fleets/);
  assert.equal(ships(world).length,0);
  world.storyClash=true;
  advanceClashes(world,1,{});
  assert.equal(world.clash.phase,'idle');
  assert.equal(ships(world).length,0);
  assert.equal(battleCueFor(world,pilot),undefined);
  assert.equal(world.clash.log.at(-1).reason,'mission');
});
