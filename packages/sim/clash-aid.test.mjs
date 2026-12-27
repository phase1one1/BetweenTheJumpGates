import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceClashes} from './fleet-ops.mjs';
import {battleCueFor} from './clash-aid.mjs';
import {fleetWeapons,npcShipCount} from './fleet-roster.mjs';
import {shipBudgetFor} from './traffic-profile.mjs';
import {stampWorldWar,clashPairs} from './faction-war.mjs';
import {strikeContact} from './combat-strike.mjs';
import {createWorld,addPilot,tick} from './flight.mjs';
import {worldRegions} from './world-region.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {createRegion} from './regional.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {absentParticipants} from './encounter-outcomes.mjs';
import {addLocalMissionTraffic} from './fixtures/local-mission-traffic.mjs';
import {placeAtClashContact} from './fixtures/route-clash-contact.mjs';
import {battlePay,BATTLE_PAY_MAX,BATTLE_PAY_MIN} from './contract-pay.mjs';
import {shipThreat} from './ship-threat.mjs';
import {routeMusterSeconds} from './route-battle-state.mjs';

const step=(world,dt=.1)=>advanceClashes(world,dt,{});
function battle(){
  const world=seedSimRandom(createWorld('selari_crossing'),1);
  stampWorldWar(world,2259,{},false);
  world.fleetWaves=[];
  const region=new Map([[world.systemId,world]]);
  region.clock=()=>100;
  worldRegions.set(world,region);
  step(world);
  world.clash.timer=0;
  step(world);
  assert.equal(world.clash.phase,'abstract');
  step(world,15);
  return world;
}
function arrive(world,id='p'){
  addPilot(world,id,id);
  const pilot=world.pilots.get(id);
  Object.assign(pilot,{x:world.gate.x,y:world.gate.y,z:world.gate.z,docked:false,legalId:'seat-'+id});
  return pilot;
}
function startBattle(world){
  step(world);
  if(world.clash.phase==='abstract'&&world.clash.center){
    for(const pilot of world.pilots.values())placeAtClashContact(world,pilot);
    step(world);
  }
  assert.equal(world.clash.phase,'live',JSON.stringify(world.clash.log));
}
function fire(world,pilot,target,amount){
  strikeContact(world,target,pilot.id,{...fleetWeapons.furyPulse,damage:amount},0,{},target,pilot.account,pilot.legalId);
}
function intervene(world,pilot,target){
  const damage=.18*(target.maxHull+target.maxArmor+target.maxShield);
  fire(world,pilot,target,damage);
  step(world,1.2);
  fire(world,pilot,target,damage);
}

test('an arrival starts the strategic route battle with one timed hail and an explicit tradeoff',()=>{
  const world=battle(),pilot=arrive(world),{count}=world.clash;
  startBattle(world);
  assert.equal(world.clash.elapsed,0);
  assert.equal(world.clash.count,count);
  assert.equal(world.fleetWaves.length,2);
  assert.ok(npcShipCount(world)<=shipBudgetFor(world.systemId,world.warLevel));
  const region=worldRegions.get(world),hails=missionHailsFor(region,pilot);
  assert.equal(hails.length,1);
  assert.match(hails[0].text,/Centauri.*Narn.*o’clock.*km/);
  assert.match(battleCueFor(world,pilot).detail,/\+2 standing.*−1/);
  step(world);
  assert.deepEqual(missionHailsFor(region,pilot,hails[0].expiresAt),[]);
});

for(const reason of ['mission','late','no room','stand down','incident']){
  test('arrival resolves once without a spawn under '+reason,()=>{
    const world=battle(),pilot=arrive(world);
    if(reason==='mission')addLocalMissionTraffic(world,pilot);
    if(reason==='late')world.clash.elapsed=world.clash.duration;
    if(reason==='no room')for(let i=0;i<shipBudgetFor(world.systemId,world.warLevel);i++)world.traffic.push({id:'full-'+i});
    if(reason==='stand down')stampWorldWar(world,2259,{'canon.narnSurrender':true},false);
    if(reason==='incident')world.frontierEncounter={type:'distress'};
    const size=world.traffic.length;
    step(world);
    step(world);
    assert.equal(world.clash.phase,'idle');
    assert.equal(world.fleetWaves.length,0);
    assert.equal(world.traffic.length,size);
    assert.equal(world.clash.log.length,1);
    assert.equal(world.clash.log[0].reason,reason);
    assert.match(pilot.encounterHail.text,reason==='stand down'?/closed the report of fighting between Centauri and Narn/:/broken contact/,'a side whose war is over has not just turned away');
    assert.equal(pilot.account.encounterHistory,undefined);
  });
}

test('real hits pay once per stable seat, keep ordinary hostility and survive battle serialization',()=>{
  const world=battle(),pilot=arrive(world),ally=arrive(world,'wing'),spectator=arrive(world,'watcher');
  startBattle(world);
  step(world,routeMusterSeconds);
  tick(world,.1);
  const [a,b]=world.fleetWaves.filter(wave=>wave.clashId!==undefined);
  assert.ok(a?.members[0].captainTier && b?.members[0].captainTier,'both crews commissioned');
  intervene(world,pilot,a.members[0]);
  intervene(world,ally,b.members[0]);
  assert.ok(pilot.account.attackedFactions.centauri>0);
  assert.ok(pilot.account.localHeat[world.systemId]>0,'local patrol law still applies');
  world.clash=JSON.parse(JSON.stringify(world.clash));
  world.pilots.delete(pilot.id);
  pilot.id='rejoined';
  world.pilots.set(pilot.id,pilot);
  step(world,world.clash.duration);
  step(world);
  assert.equal(pilot.account.missionStanding.narn,2);
  assert.equal(pilot.account.missionStanding.centauri,-1);
  assert.equal(ally.account.missionStanding.centauri,2);
  assert.equal(ally.account.missionStanding.narn,-1);
  assert.equal(pilot.account.encounterHistory.length,1);
  assert.equal(spectator.account.encounterHistory,undefined);
});

test('standing aid survives a retreat, serialization, disconnect and an unwatched finish',()=>{
  const world=battle(),pilot=arrive(world);
  startBattle(world);
  const [a,b]=world.fleetWaves;
  intervene(world,pilot,a.members[0]);
  b.members[0].retreating=true;
  fire(world,pilot,b.members[0],5);
  const restored=JSON.parse(JSON.stringify({clash:world.clash,fleetWaves:world.fleetWaves}));
  Object.assign(world,restored);
  world.pilots.delete(pilot.id);
  absentParticipants.set(worldRegions.get(world),key=>key===pilot.legalId?pilot:null);
  step(world,31);
  assert.equal(world.clash.phase,'idle');
  assert.equal(pilot.account.missionStanding.narn,2);
  assert.equal(pilot.account.encounterHistory.length,1);
});

test('a fleet battle pays by the threat beaten, once, and only when the helped side holds',()=>{
  const settle=({hits=1,finish=false,lost=false,barred=false})=>{
    const world=battle(),pilot=arrive(world),idle=arrive(world,'idle');
    startBattle(world);
    const [a,b]=world.fleetWaves,target=a.members[0],before=pilot.account.credits,idleBefore=idle.account.credits;
    for(let i=0;i<hits;i++)intervene(world,pilot,target);
    if(finish)fire(world,pilot,target,100000);
    if(barred)fire(world,pilot,b.members[0],10);
    if(lost)for(const ship of b.members)Object.assign(ship,{hull:0,destroyed:true});
    step(world,world.clash.duration+1);
    step(world);
    assert.equal(idle.account.credits,idleBefore,'presence alone pays nothing');
    return {paid:pilot.account.credits-before,pilot};
  };
  const some=settle({}),kill=settle({hits:2,finish:true});
  assert.ok(some.paid>=BATTLE_PAY_MIN&&some.paid<=BATTLE_PAY_MAX);
  assert.ok(kill.paid>some.paid&&kill.paid<=BATTLE_PAY_MAX,'a finished ship pays more than a damaged one');
  assert.match(kill.pilot.account.lawNotice,new RegExp(kill.paid+' cr'));
  assert.equal(settle({barred:true}).paid,0,'hitting both sides pays nothing');
  const lost=settle({lost:true});
  assert.equal(lost.paid,0,'the side they helped is gone');
  assert.equal(lost.pilot.account.missionStanding.narn,2,'standing does not depend on the outcome');
});

test('repairing shields cannot be farmed for battle pay, and pay stays inside its range',()=>{
  const world=battle(),pilot=arrive(world);
  startBattle(world);
  const target=world.fleetWaves[0].members[0];
  for(let i=0;i<30;i++){
    Object.assign(target,{hull:target.maxHull,armor:target.maxArmor,shield:target.maxShield});
    intervene(world,pilot,target);
  }
  const [row]=world.clash.crew;
  assert.ok(row.threat<=shipThreat(target.hullId,target.captainTier)*1.25+1e-9);
  assert.equal(battlePay({beaten:0}),BATTLE_PAY_MIN);
  assert.equal(battlePay({beaten:1e6,war:3}),BATTLE_PAY_MAX);
  assert.ok(battlePay({beaten:4})>battlePay({beaten:2}));
});

for(const mode of ['both','stray','last shot','stray then finish','withdrawing','replay']){
  test('no credit for '+mode,()=>{
    const world=battle(),pilot=arrive(world);
    startBattle(world);
    const [a,b]=world.fleetWaves;
    if(mode==='replay')worldRegions.get(world).trainingReplay=true;
    if(mode==='withdrawing')a.members[0].withdrawal='approach';
    if(mode==='stray'||mode==='last shot')fire(world,pilot,a.members[0],mode==='stray'?1:100000);
    else if(mode==='stray then finish'){
      fire(world,pilot,a.members[0],1);
      step(world,2);
      fire(world,pilot,a.members[0],100000);
    }else intervene(world,pilot,a.members[0]);
    if(mode==='both')fire(world,pilot,b.members[0],10);
    step(world,world.clash.duration);
    assert.equal(pilot.account.encounterHistory,undefined);
  });
}

test('seeded gate arrivals across all five years keep traffic and clear approaches',t=>{
  let total=0;
  for(const year of [2258,2259,2260,2261,2262]){
    const region=seedSimRandom(createRegion(),year);
    let eligible=0,sighted=0;
    for(const world of region.values()){
      stampWorldWar(world,year,{},false);
      if(!clashPairs(world).length)continue;
      tick(world,.1);
      if(!world.clash)continue;
      world.clash.timer=0;
      tick(world,.1);
      if(world.clash.phase!=='abstract')continue;
      eligible++;
      const pilot=arrive(world),before=npcShipCount(world);
      step(world,3);
      if(world.clash.phase!=='live')continue;
      sighted++;
      assert.notEqual(world.systemId,'epsilon');
      const ships=world.fleetWaves.filter(w=>w.clashId!==undefined).flatMap(w=>w.members);
      assert.equal(npcShipCount(world),before+ships.length);
      for(const ship of ships){
        assert.ok(encounterPositionClear(world,ship,120));
        assert.ok(Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)>2500);
      }
    }
    t.diagnostic(year+' gate arrivals during an eligible abstract battle: '+sighted+' live of '+eligible);
    total+=sighted;
  }
  assert.ok(total>0);
});
