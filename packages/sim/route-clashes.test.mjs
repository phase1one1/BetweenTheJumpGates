import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,tick} from './flight.mjs';
import {advanceClashes} from './fleet-ops.mjs';
import {advanceFrontierEncounters} from './frontier-encounters.mjs';
import {battleCueFor} from './clash-aid.mjs';
import {fleetWeapons,npcShipCount} from './fleet-roster.mjs';
import {shipBudgetFor} from './traffic-profile.mjs';
import {stampWorldWar,opposingFactions} from './faction-war.mjs';
import {battleOutlook} from './battle-theatres.mjs';
import {routeClashPair} from './route-clashes.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {strikeContact,strikeNpcResponse} from './combat-strike.mjs';
import {worldRegions} from './world-region.mjs';
import {arrivalPose,runHeading} from './gate-run.mjs';
import {gateSlots} from './jump-timing.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {addLocalMissionTraffic} from './fixtures/local-mission-traffic.mjs';

function visit(systemId='vesari_gate',year=2258,seed=1){
  const world=createWorld(systemId);
  const region=new Map([[systemId,world]]);
  worldRegions.set(world,region);
  region.missionGraph={year,flags:{},resolved:[]};
  seedSimRandom(world,seed);
  world.shadowWar=year===2260||year===2261;
  stampWorldWar(world,year,region.missionGraph.flags,world.shadowWar);
  addPilot(world,'w','Witness');
  const pilot=world.pilots.get('w');
  const port=world.sites.find(site=>site.kind==='port'&&!site.surface);
  for(const axis of ['x','y','z'])pilot[axis]=(world.gate[axis]+port[axis])/2;
  Object.assign(pilot,{docked:false,portId:undefined});
  return {world,region,pilot};
}
const waves=world=>world.fleetWaves.filter(w=>w.clashId!==undefined);
const step=world=>tick(world,1/30);
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test('open fronts outrank supporting systems and prewar patrols, and stand down after surrender',()=>{
  const front=visit('selari_crossing',2259).world;
  const rear=visit('vesari_gate',2259).world;
  assert.ok(battleOutlook(front).chance>battleOutlook(rear).chance);
  assert.ok(battleOutlook(rear).chance>battleOutlook(visit('selari_crossing',2258).world).chance);
  assert.equal(routeClashPair(visit('epsilon',2259).world).id,'epsilon-runner-intercept');
  assert.equal(battleOutlook(visit('narn',2259).world),undefined);
  stampWorldWar(front,2259,{'canon.narnSurrender':true},false);
  assert.equal(battleOutlook(front).tier,'trade');
  assert.equal(routeClashPair(front).id,'pakmara-shipping');
});

test('a mission blocking the border crossing can clear before the pilot leaves',()=>{
  const {world,pilot}=visit('gthar_approach',2259);
  addLocalMissionTraffic(world,pilot);
  advanceFrontierEncounters(world,1/30,()=>{});
  assert.equal(waves(world).length,0);
  world.traffic.pop();
  seedSimRandom(world,3);
  step(world);
  assert.equal(world.clash.row,'evacuation-flight');
  assert.ok(waves(world).length>0);
  assert.equal(world.frontierEncounter??null,null);
  // The fight may start, but its report waits while the pilot's mission is still at work here (spec 17.12).
  assert.equal(pilot.encounterHail,undefined);
  worldRegions.get(world).missionGraph.runs[0].stage='success';
  step(world);
  assert.ok(pilot.encounterHail,'an unheard opening comes once the work here is done');
});

test('a gate arrival sees moving combatants ahead without spawning ships on the pilot or shipping lane',()=>{
  for(const [id,year,seed] of [['ragesh',2258,1],['zagros',2260,7]]){
    const {world,pilot}=visit(id,year,seed);
    const from=arrivalPose(world.gate,...gateSlots[0],1);
    const port=world.sites.find(s=>s.kind==='port'&&!s.surface);
    const length=range(from,port),heading=runHeading(from,port);
    const dx=(port.x-from.x)/length,dy=(port.y-from.y)/length,dz=(port.z-from.z)/length;
    const along=s=>(s.x-pilot.x)*dx+(s.y-pilot.y)*dy+(s.z-pilot.z)*dz;
    const across=s=>Math.abs((s.x-port.x)*Math.cos(heading.yaw)-(s.z-port.z)*Math.sin(heading.yaw));
    const previous=new Map();
    world.flyPilot=()=>{};
    Object.assign(pilot,{...heading,speed:175,vx:175*dx,vy:175*dy,vz:175*dz});
    let admitted=false,visible=false;
    for(let i=0;i*175/30<=length-400;i++){
      const distance=i*175/30;
      Object.assign(pilot,{x:from.x+distance*dx,y:from.y+distance*dy,z:from.z+distance*dz});
      step(world);
      const ships=waves(world).flatMap(w=>w.members);
      if(!ships.length)continue;
      if(!admitted){
        admitted=true;
        assert.ok(along(world.clash.center)>0);
        assert.ok(across(world.clash.center)>=1000&&across(world.clash.center)<=1800);
        assert.ok(ships.every(s=>range(s,pilot)>=3000&&across(s)>850&&encounterPositionClear(world,s,120)));
      }
      if(i%15)continue;
      for(const ship of ships){
        const r=range(ship,pilot);
        if(ship.npcTarget&&ships.some(s=>s.id===ship.npcTarget&&!s.destroyed&&!s.disabled)&&
          previous.has(ship)&&range(ship,previous.get(ship))>=1&&r<=3000&&along(ship)>=r*Math.SQRT1_2)visible=true;
        previous.set(ship,{x:ship.x,y:ship.y,z:ship.z});
      }
    }
    assert.ok(visible,id+' has a moving combatant in the 45-degree forward cone at 3 km');
  }
});

test('a wingmate ahead blocks both forward shoulders and preserves the wider fallback',()=>{
  const {world,pilot}=visit('ragesh',2258,1);
  const port=world.sites.find(s=>s.kind==='port'&&!s.surface);
  const from=arrivalPose(world.gate,...gateSlots[0],1),length=range(port,from);
  addPilot(world,'wing','Wingmate');
  const wing=world.pilots.get('wing');
  Object.assign(wing,{docked:false,portId:undefined});
  world.flyPilot=()=>{};
  for(const axis of ['x','y','z']){
    const direction=(port[axis]-from[axis])/length;
    pilot['v'+axis]=direction*175;
    wing[axis]=pilot[axis]+direction*3000;
  }
  step(world);
  assert.equal(world.clash.phase,'live');
  const yaw=runHeading(from,port).yaw,center=world.clash.center;
  assert.ok(Math.abs((center.x-port.x)*Math.cos(yaw)-(center.z-port.z)*Math.sin(yaw))>=3000);
  assert.ok(waves(world).every(w=>w.members.every(s=>range(s,pilot)>=3000&&range(s,wing)>=3000)));
});

test('both hearing choices and a resolved failed capture permit open fighting, withdrawal closes it',()=>{
  const {world,region}=visit('zhabar',2262);
  const scene=()=>routeClashPair(world)?.id;
  assert.equal(scene(),'shipping-attack');
  for(const choice of ['inquiry','varo']){
    region.missionGraph.flags['ch5.pod']=choice;
    assert.equal(scene(),'alliance-crisis');
  }
  delete region.missionGraph.flags['ch5.pod'];
  region.missionGraph.resolved.push('ch5-movements');
  assert.equal(scene(),'alliance-crisis');
  assert.equal(opposingFactions(world,'centauri','drazi'),false,'a battle does not turn every passing patrol hostile');
  region.missionGraph.flags['canon.centauriWithdrawn']=true;
  assert.equal(scene(),'ranger-counterpiracy');
});

test('a local escort battle never changes the regional war level or starts a personal raid',()=>{
  const {world,pilot}=visit();
  const before=world.warLevel;
  step(world);
  assert.equal(world.clash.row,'commerce-raid');
  const [raid,escort]=waves(world),merchant=escort.members.find(s=>s.kind==='freighter');
  const start=range(merchant,world.gate);
  assert.ok(raid.members.some(s=>escort.members.some(peer=>peer.kind==='escort'&&peer.id===s.npcTarget)),
    'the attack meets the armed screen while the merchant makes for the gate');
  assert.ok(npcShipCount(world)<=shipBudgetFor(world.systemId,before));
  assert.ok(waves(world).every(w=>w.members.every(s=>range(s,pilot)>=3000)));
  for(let i=0;i<150;i++)step(world);
  assert.ok(range(merchant,world.gate)<start,'merchant heads for the gate under cover');
  assert.equal(world.warLevel,before);
  assert.equal(world.frontierEncounter?.type,undefined);
  assert.equal(opposingFactions(world,'outlaw','earth'),false);
  assert.ok(raid.members.every(s=>s.aggressor!==pilot.id));
});

test('a training replay never consumes a campaign passage or launches its battle',()=>{
  const {world,region}=visit();
  region.trainingReplay=true;
  step(world);
  assert.equal(waves(world).length,0);
  assert.equal(world.frontierClock,undefined);
});

test('a consumed passage does not reroll a battle on redocking, including when admission failed',()=>{
  for(const reason of ['capacity','mission','cooldown']){
    const {world,pilot}=visit();
    const traffic=world.traffic.slice();
    if(reason==='capacity')while(npcShipCount(world)<shipBudgetFor(world.systemId,world.warLevel)-1)
      world.traffic.push({...traffic[0],id:'busy-'+world.traffic.length,kind:'freighter',hullId:'cargo',hull:100,x:1000,y:2000,z:3000});
    if(reason==='mission')world.storyClash=true;
    if(reason==='cooldown')world.frontierClock=-30;
    step(world);
    assert.equal(waves(world).length,0,reason);
    world.traffic=traffic;world.storyClash=false;
    world.frontierClock=0;
    pilot.dockCount=(pilot.dockCount??0)+1;
    seedSimRandom(world,1);
    step(world);
    assert.equal(waves(world).length,0,reason+' cannot reroll');
  }
});

function hit(world,pilot,ship){
  const damage=.18*(ship.maxHull+ship.maxArmor+ship.maxShield);
  strikeContact(world,ship,pilot.id,{...fleetWeapons.furyPulse,damage},0,{},ship,pilot.account,pilot.legalId);
}

function help(world,pilot,target){
  hit(world,pilot,target);
  advanceClashes(world,1.2,{});
  hit(world,pilot,target);
}

test('a nearby witness hears the transport’s actual status exactly once and earns nothing',()=>{
  for(const [status,expected] of [
    [{departed:true,destroyed:true},/reached the gate/],
    [{destroyed:true},/off our scopes/],
    [{disabled:true},/is disabled/],
    [{},/still on our scopes/],
  ]){
    const {world,pilot}=visit('gthar_approach',2259,7);
    step(world);
    const call=pilot.encounterHail.text;
    assert.match(call,/Narn evacuation ship taking Centauri fire, \d+ o’clock, [\d.]+ km/);
    assert.doesNotMatch(call,/standing/);
    assert.match(battleCueFor(world,pilot).detail,/one side’s warships.*\+2 standing.*−1.*law/);
    const cargo=waves(world)[1].members.find(s=>s.kind==='freighter');
    Object.assign(cargo,status);
    advanceClashes(world,world.clash.duration,{});
    const closed=pilot.encounterHail;
    assert.match(closed.id,/-closed$/);
    assert.match(closed.text,/Narn evacuation ship/);
    assert.match(closed.text,expected);
    assert.doesNotMatch(closed.text,/saved|victory|standing/i);
    advanceClashes(world,1,{});
    assert.equal(pilot.encounterHail,closed);
    assert.equal(pilot.account.encounterHistory,undefined);
  }
});

test('no closing call for an unheard opening, a pilot who left the area or a busy radio',()=>{
  for(const mode of ['unheard','distant','busy','docked']){
    const {world,pilot,region}=visit('ragesh',2258,1);
    region.clock=()=>100;
    const priority={id:'priority',systemId:world.systemId,expiresAt:200};
    if(mode==='unheard')pilot.encounterHail=priority;
    step(world);
    if(mode==='unheard'){
      assert.equal(pilot.encounterHail,priority);
      region.clock=()=>300;
    }else assert.match(pilot.encounterHail.id,/-open$/);
    if(mode==='distant')pilot.x=world.clash.center.x+8000;
    if(mode==='busy')pilot.encounterHail=priority;
    if(mode==='docked')pilot.docked=true;
    const previous=pilot.encounterHail;
    advanceClashes(world,world.clash.duration,{});
    assert.equal(pilot.encounterHail,previous);
  }
});

test('a qualifying pilot hears one acknowledgement, then personal thanks with the actual capped changes',()=>{
  const {world,pilot,region}=visit('gthar_approach',2259,7);
  pilot.account.missionStanding={narn:99};
  step(world);
  const target=waves(world)[0].members[0];
  hit(world,pilot,target);
  const first=pilot.encounterHail;
  assert.match(first.id,/-help$/);
  assert.match(first.text,/Witness/);
  assert.equal(first.channel,'direct');
  assert.equal(first.faction,'narn');
  assert.doesNotMatch(first.text,/standing|credit|victory|\+2/i);
  advanceClashes(world,1.2,{});
  hit(world,pilot,target);
  const ack=pilot.encounterHail;
  assert.match(ack.id,/-ack$/);
  assert.match(ack.speaker,/Narn/);
  assert.doesNotMatch(ack.text,/standing|credit|victory|\+2/i);
  assert.equal(pilot.account.missionStanding.narn,99);
  world.clash=JSON.parse(JSON.stringify(world.clash));
  hit(world,pilot,target);
  assert.equal(pilot.encounterHail,ack,'further hits after reload do not repeat the acknowledgement');
  advanceClashes(world,world.clash.duration,{});
  assert.match(pilot.encounterHail.id,/-thanks$/);
  assert.match(pilot.encounterHail.text,/Witness.*Narn evacuation ship.*Narn \+1.*Centauri -1/);
  assert.deepEqual(missionHailsFor(region,pilot).map(row=>[row.id.split('-').at(-1),!!row.logOnly]),[
    ['open',true],['help',true],['ack',true],['thanks',false],
  ]);
  assert.equal(pilot.account.missionStanding.narn,100);
  assert.match(region.missionGraph.localEffects[0].incident.body,/attack on a Narn evacuation ship/);
  const receipt=pilot.encounterHail;
  advanceClashes(world,1,{});
  assert.equal(pilot.encounterHail,receipt,'the witness closure cannot overwrite the personal result');
});

test('the private receipt, security report and final radio keep an unidentified attack anonymous',()=>{
  for(const busy of [false,true]){
    const {world,pilot,region}=visit('zhabar',2262,1);
    region.clock=()=>100;
    step(world);
    assert.match(battleCueFor(world,pilot).detail,/Cover the Drazi.*Sustained fire on the attackers/);
    const priority={id:'distress',systemId:world.systemId,expiresAt:500};
    if(busy)pilot.encounterHail=priority;
    help(world,pilot,waves(world)[0].members[0]);
    if(busy)assert.equal(pilot.encounterHail,priority);
    advanceClashes(world,world.clash.duration,{});
    if(busy)assert.equal(pilot.encounterHail,priority);
    else assert.match(pilot.encounterHail.text,/Alliance freighter.*Drazi \+2/);
    const news=region.missionGraph.localEffects[0].incident;
    assert.match(news.body,/unidentified attack on Alliance freight/);
    assert.match(pilot.account.encounterHistory[0].text,/Drazi \+2/);
    assert.doesNotMatch(JSON.stringify([news,pilot.account.encounterHistory,pilot.encounterHail]),/Centauri|Shadow|outlaw|Drakh|saved|victory/i);
  }
});

test('credited pilots receive the observed transport status and settled standing even after docking',()=>{
  for(const [status,expected,docked] of [
    [{departed:true,destroyed:true},/reached the gate/,false],
    [{destroyed:true},/off our scopes/,false],
    [{disabled:true},/is disabled/,false],
    [{},/still on our scopes/,true],
  ]){
    const {world,pilot}=visit('gthar_approach',2259,7);
    step(world);
    const [attack,defense]=waves(world);
    help(world,pilot,attack.members[0]);
    Object.assign(defense.members.find(s=>s.kind==='freighter'),status);
    pilot.docked=docked;
    advanceClashes(world,world.clash.duration,{});
    const receipt=pilot.account.encounterHistory[0].text;
    assert.match(receipt,expected);
    assert.match(receipt,/Narn \+2.*Centauri -1/);
    if(!docked)assert.match(pilot.encounterHail.text,expected);
    assert.doesNotMatch(receipt,/saved|passengers survived/i);
  }
});

test('noncargo thanks report the known outcome and capped standing',()=>{
  const {world,pilot}=visit('ragesh',2258,1);
  pilot.account.missionStanding={narn:100,centauri:-100};
  step(world);
  help(world,pilot,waves(world)[0].members[0]);
  advanceClashes(world,world.clash.duration,{});
  assert.match(pilot.account.encounterHistory[0].text,/The Centauri ships are breaking off\..*Standing unchanged/);
  assert.match(pilot.encounterHail.text,/The Centauri ships are breaking off\..*Standing unchanged/);
});

test('a transport is never a source of aid credit and hitting it disqualifies mixed fire',()=>{
  for(const mixed of [false,true]){
    const {world,pilot}=visit('gthar_approach',2259,7);
    step(world);
    const [attack,defense]=waves(world),cargo=defense.members.find(s=>s.kind==='freighter');
    hit(world,pilot,cargo);
    if(mixed)hit(world,pilot,attack.members[0]);
    advanceClashes(world,1.2,{});
    hit(world,pilot,mixed?attack.members[0]:cargo);
    assert.match(pilot.encounterHail.id,/-open$/);
    advanceClashes(world,world.clash.duration,{});
    assert.equal(pilot.account.encounterHistory,undefined);
  }
});

test('Proxima acknowledges a late deliberate hit before qualification and reports unchanged standing',()=>{
  const {world,pilot,region}=visit('proxima',2258,8);
  let now=0;
  region.clock=()=>now;
  step(world);
  const attacker=waves(world)[0].members[0];
  const health=attacker.maxHull+attacker.maxArmor+attacker.maxShield;
  const fire=amount=>strikeContact(world,attacker,pilot.id,{...fleetWeapons.furyPulse,damage:amount},0,{},attacker,pilot.account,pilot.legalId);
  now=25000;
  advanceClashes(world,25,{});
  fire(1);
  assert.match(pilot.encounterHail.id,/-open$/,'incidental damage below the first-pass threshold');
  pilot.input={...pilot.input,pdTarget:'traffic:'+attacker.id};
  fire(.02*health);
  const reply=pilot.encounterHail;
  assert.match(reply.id,/-help$/);
  assert.match(reply.speaker,/Earth/);
  assert.doesNotMatch(reply.text,/standing|credit|victory|\+2/i);
  assert.equal(pilot.account.encounterHistory,undefined);
  fire(.02*health);
  assert.equal(pilot.encounterHail,reply,'additional damage does not replay the first call');
  const transport=waves(world)[1].members.find(ship=>ship.kind==='freighter');
  Object.assign(transport,{departed:true,destroyed:true});
  advanceClashes(world,world.clash.duration,{});
  assert.match(pilot.encounterHail.id,/-closed$/);
  assert.match(pilot.encounterHail.text,/Earth merchant ship reached the gate.*Standing unchanged/);
  assert.equal(pilot.account.encounterHistory,undefined);
});

test('actual convoy impacts drive distinct anonymous radio with a paced circuit and priority',()=>{
  const {world,pilot,region}=visit('zhabar',2262,1);
  let now=0;
  region.clock=()=>now;
  step(world);
  const [attack,defense]=waves(world);
  const [attacker]=attack.members,[escort,cargo]=defense.members;
  assert.equal(battleCueFor(world,pilot).id+'-open',pilot.encounterHail.id);
  pilot.x=world.clash.center.x+26000;
  assert.equal(battleCueFor(world,pilot),undefined,'the distant radio does not provide targeting data');
  for(const wave of waves(world))for(const ship of wave.members)ship.npcTarget=null;
  const radio=()=>missionHailsFor(region,pilot).find(h=>h.id.includes('-chatter-'));
  const impact=(source,target)=>strikeNpcResponse(world,source.id,target,target,{...fleetWeapons.furyPulse,damage:2},0,target);
  const age=seconds=>{
    now+=seconds*1000;
    world.tick+=Math.ceil(seconds*30);
    advanceClashes(world,seconds,{});
  };
  impact(attacker,cargo);
  advanceClashes(world,0,{});
  assert.equal(radio(),undefined,'the opening takes priority');
  age(5);
  assert.equal(radio(),undefined,'the expired impact does not cause delayed chatter');
  impact(attacker,cargo);
  advanceClashes(world,0,{});
  const first=radio();
  assert.equal(first.speaker,'Alliance freighter');
  assert.equal(first.event,'cargo');
  assert.equal(first.channel,'battle');
  assert.match(first.text,/hit|Impact/);
  impact(escort,attacker);
  advanceClashes(world,0,{});
  assert.equal(radio(),first,'the escort shares the freighter’s cooldown');
  age(6.1);
  assert.equal(radio(),undefined);
  impact(escort,attacker);
  advanceClashes(world,0,{});
  assert.equal(radio(),undefined,'a fresh return hit still waits for the normal interval');
  age(9);
  impact(escort,attacker);
  advanceClashes(world,0,{});
  const second=radio();
  assert.equal(second.speaker,escort.name);
  assert.equal(second.event,'cover');
  assert.match(second.text,/hit/i);
  assert.doesNotMatch(JSON.stringify([first,second]),/Drakh|Shadow|Centauri|outlaw|Raider/i);
  pilot.encounterHail={id:'priority',systemId:world.systemId,expiresAt:50000};
  assert.equal(radio(),undefined,'a priority transmission has the radio');
  age(15.1);
  impact(attacker,escort);
  advanceClashes(world,0,{});
  assert.equal(radio(),undefined);
  delete pilot.encounterHail;
  age(2);
  advanceClashes(world,0,{});
  assert.equal(radio(),undefined,'the hit during the priority transmission has expired');
  assert.equal(pilot.account.encounterHistory,undefined);
});

test('a transport off scopes stops its own active chatter and opposing ships can still report real fire',()=>{
  const {world,pilot,region}=visit('gthar_approach',2259,7);
  let now=0;
  region.clock=()=>now;
  step(world);
  const [attack,defense]=waves(world);
  const [attacker]=attack.members,[escort,cargo]=defense.members;
  for(const wave of waves(world))for(const ship of wave.members)ship.npcTarget=null;
  const hear=()=>missionHailsFor(region,pilot).find(h=>h.id.includes('-chatter-'));
  const impact=(from,to)=>strikeNpcResponse(world,from.id,to,to,{...fleetWeapons.furyPulse,damage:2},0,to);
  now=5000;
  impact(attacker,cargo);
  advanceClashes(world,5,{});
  assert.equal(hear().speaker,'Narn evacuation ship');
  cargo.departed=true;
  assert.equal(hear(),undefined);
  now=20100;
  impact(escort,attacker);
  advanceClashes(world,15.1,{});
  assert.equal(hear().event,'cover');
  assert.equal(hear().speaker,escort.name);
});

test('live ships recognize the nearby pilot by actual standing without offering terms or assigning sides',()=>{
  for(const [standing,event] of [[45,'friendly'],[0,'neutral'],[-35,'hostile']]){
    const {world,pilot,region}=visit('gthar_approach',2259,7);
    pilot.account.missionStanding={narn:standing};
    let now=0;
    region.clock=()=>now;
    step(world);
    const [attack,defense]=waves(world);
    for(const wave of [attack,defense])for(const ship of wave.members)ship.npcTarget=null;
    const [escort]=defense.members;
    Object.assign(pilot,{x:escort.x+25,y:escort.y,z:escort.z});
    const spectatorId='spectator';
    addPilot(world,spectatorId,'Spectator');
    const spectator=world.pilots.get(spectatorId);
    Object.assign(spectator,{x:escort.x+26000,y:escort.y,z:escort.z,docked:false});
    now=5000;
    advanceClashes(world,5,{});
    const line=missionHailsFor(region,pilot).find(hail=>hail.channel==='direct');
    assert.equal(line?.event,event);
    assert.equal(line?.speaker,escort.name);
    assert.match(line.text,/Witness/);
    assert.doesNotMatch(line.text,/standing|credit|\+2/i);
    assert.equal(pilot.account.missionStanding.narn,standing);
    assert.ok(!world.clash.crew?.length);
    assert.ok(!missionHailsFor(region,spectator).some(hail=>hail.channel==='direct'));
  }
});

test('a new set piece takes priority over ongoing combat and pending intervention credit',()=>{
  const {world,pilot,region}=visit('zagros',2260,7);
  step(world);
  const shadow=waves(world)[0].members[0];
  hit(world,pilot,shadow);
  advanceClashes(world,1.2,{});
  hit(world,pilot,shadow);
  assert.ok(world.clash.crew[0].share>=.2);
  addLocalMissionTraffic(world,pilot);
  advanceClashes(world,.1,{});
  assert.equal(world.clash.phase,'idle');
  assert.equal(waves(world).length,0);
  assert.equal(world.clash.log.at(-1).reason,'stand down');
  assert.equal(world.clash.crew,undefined);
  assert.equal(pilot.encounterHail,undefined);
  assert.equal(pilot.account.encounterHistory,undefined);
  assert.equal(region.missionGraph.localEffects,undefined);
});

test('Ranger relief aid survives serialization with no non-public enemy in incident or follow-up',()=>{
  const {world,pilot,region}=visit('zagros',2260,7);
  step(world);
  const shadow=waves(world)[0].members[0];
  hit(world,pilot,shadow);
  advanceClashes(world,1.2,{});
  hit(world,pilot,shadow);
  Object.assign(world,JSON.parse(JSON.stringify({clash:world.clash,fleetWaves:world.fleetWaves})));
  advanceClashes(world,world.clash.duration,{});
  assert.equal(pilot.account.missionStanding.ranger,2);
  assert.equal(pilot.account.missionStanding.shadow,undefined);
  assert.equal(pilot.account.encounterHistory[0].followup.enemy,undefined);
  const effect=region.missionGraph.localEffects[0];
  assert.equal(effect.incident.fleet,undefined);
  assert.match(effect.incident.body,/Witness/);
});

test('neither side of the ancient crossfire can promise or grant ordinary standing',()=>{
  const {world,pilot}=visit('zagros',2261,7);
  step(world);
  assert.match(battleCueFor(world,pilot).detail,/Neither side offers standing/);
  const shadow=waves(world)[0].members[0];
  hit(world,pilot,shadow);
  advanceClashes(world,1.2,{});
  hit(world,pilot,shadow);
  advanceClashes(world,world.clash.duration,{});
  assert.match(pilot.encounterHail.text,/The Shadow ships are breaking off\. The Vorlon ships hold the field\./);
  assert.equal(battleCueFor(world,pilot),undefined);
  assert.equal(pilot.account.encounterHistory,undefined);
});

test('the live cue follows the transport only for nearby pilots who heard the battle',()=>{
  const {world,pilot}=visit('gthar_approach',2259,7);
  step(world);
  const cargo=waves(world)[1].members.find(s=>s.kind==='freighter');
  const cue=battleCueFor(world,pilot);
  assert.equal(cue.id+'-open',pilot.encounterHail.id);
  assert.ok(cue.members.includes(cargo.id));
  cargo.x+=25;
  assert.equal(battleCueFor(world,pilot).x,cue.x+25);
  for(const change of [{docked:true},{jump:{}},{disabled:true},{replayBaseline:{}},{x:pilot.x+10000},{id:'other',legalId:'other'}]){
    assert.equal(battleCueFor(world,{...pilot,...change}),undefined);
  }
  cargo.departed=true;
  assert.ok(!battleCueFor(world,pilot)?.members.includes(cargo.id));
});
