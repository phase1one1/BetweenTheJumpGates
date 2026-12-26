import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot,tick} from './flight.mjs';
import {stampWorldWar,clashPairs} from './faction-war.mjs';
import {callGapSeconds} from './call-variety.mjs';
import {advanceFrontierEncounters,launchFrontierEncounter,noteGateArrival,releaseFrontierEncounter} from './frontier-encounters.mjs';
import {distressHail,distressHit,distressView} from './distress-rescue.mjs';
import {encounterPositionClear,encounterRouteClear} from './encounter-locations.mjs';
import {gatePoint} from './gate-frame.mjs';
import {gateExitDistance} from './jump-timing.mjs';
import {moveAlertTraffic} from './flight-traffic.mjs';
import {npcShipCount,shipBudgetFor} from './faction-fleet.mjs';
import {eligibleSeasonIncidents,seasonTheme,seasonIncidents} from './encounter-seasons.mjs';
import {createSeededRandom} from './sim-random.mjs';
import {worldRegions} from './world-region.mjs';
import {systemProfiles} from './galaxy-sortie.mjs';
import {addLocalMissionTraffic} from './fixtures/local-mission-traffic.mjs';
import envelope from '../../content/consequences/envelope.json' with {type:'json'};

function stamp(system,year,flags={},shadow=year>=2260 && year<=2261){
  const world=createWorld(system);world.shadowWar=shadow;stampWorldWar(world,year,flags,shadow);return world;
}
const ids=w=>eligibleSeasonIncidents(w).map(x=>x.id);

test('five campaign years and flag transitions select only eligible subjects',()=>{
  for(const [year,system] of [[2258,'ragesh'],[2259,'narn'],[2260,'zagros'],[2261,'coriana'],[2262,'epsilon']])
    assert.ok(ids(stamp(system,year)).length,`${year} ${system}`);
  assert.ok(!ids(stamp('narn',2259)).includes('resistance-courier'));
  assert.ok(ids(stamp('narn',2259,{'canon.narnSurrender':true})).includes('resistance-courier'));
  assert.ok(!ids(stamp('narn',2259,{'canon.narnSurrender':true,'canon.narnFreed':true})).includes('resistance-courier'));
  assert.ok(ids(stamp('narn',2261,{'canon.narnFreed':true})).includes('liberation-repairs'));
  assert.ok(!ids(stamp('proxima',2261,{'canon.proximaIndependence':true})).includes('proxima-defectors'));
  assert.ok(!ids(stamp('coriana',2261,{'canon.ancientsDeparted':true})).includes('coriana-refugees'));
  assert.ok(!ids(stamp('gorash',2260,{},false)).includes('raid-recorder'));
  assert.ok(!ids(stamp('zhabar',2262,{'canon.centauriWithdrawn':true})).includes('shipping-attacks'));
  assert.ok(ids(stamp('zhabar',2262,{'canon.centauriWithdrawn':true})).includes('stranded-merchants'));
  assert.deepEqual(ids(stamp('markab',2260)),[]);
});

test('rotation carries only the agreed theme fields',()=>{
  const world=stamp('epsilon',2258);const first=seasonTheme(world);world.frontierSequence=1;const second=seasonTheme(world);
  assert.notEqual(first.id,second.id);
  assert.deepEqual(Object.keys(first).sort(),['brief','faction','id','kind','title']);
  assert.ok(['cargo','passenger'].includes(first.kind));
});

test('replay suppresses seasonal themes while exposed Riftwatch pilots can still encounter generic traffic',()=>{
  const world=stamp('riftwatch',2258);
  assert.ok(ids(world).includes('sealed-research'));
  worldRegions.set(world,{trainingReplay:true});
  addPilot(world,'one','Pilot');
  Object.assign(world.pilots.get('one'),{x:8500,y:150,z:400});
  assert.deepEqual(eligibleSeasonIncidents(world),[]);
  const rolls=[.01,.75];
  advanceFrontierEncounters(world,45,moveAlertTraffic,()=>rolls.shift()??.21);
  assert.equal(world.frontierEncounter?.type,'distress');
  assert.equal(world.frontierEncounter.theme,undefined);
});

test('an Epsilon replay suppresses passage incidents and periodic Traffic Control relays',()=>{
  const world=stamp('epsilon',2258);
  worldRegions.set(world,{trainingReplay:true});
  addPilot(world,'one','Pilot');
  const pilot=world.pilots.get('one');
  noteGateArrival(world,pilot);
  Object.assign(pilot,gatePoint(world.gate,0,120,-950));
  for(let check=0;check<3;check++)
    advanceFrontierEncounters(world,45,moveAlertTraffic,()=>assert.fail('replay cannot roll for an Epsilon incident'));
  assert.equal(world.frontierEncounter,undefined);
  assert.equal(world.clash?.phase??'idle','idle');
});

test('civil war ordinary clashes stop at liberation, with story clashes retained',()=>{
  const world=stamp('proxima',2261);
  assert.ok(clashPairs(world).some(row=>row.id==='earth-loyalist-alliance'));
  stampWorldWar(world,2261,{'canon.proximaIndependence':true},true);
  assert.ok(clashPairs(world).some(row=>row.id==='earth-loyalist-alliance'));
  stampWorldWar(world,2261,{'canon.earthLiberated':true},true);
  assert.ok(!clashPairs(world).some(row=>row.id==='earth-loyalist-alliance'));
  world.storyClash=true;
  stampWorldWar(world,2261,{'canon.earthLiberated':true},true);
  assert.ok(clashPairs(world).some(row=>row.id==='earth-loyalist-alliance'));
});

test('the catalog uses real systems and standing factions',()=>{
  for(const row of seasonIncidents){
    assert.ok(envelope.factions.includes(row.faction),row.id);
    for(const system of row.systems)assert.ok(systemProfiles[system],`${row.id}: ${system}`);
  }
});

test('a passage rolls once and respects cooldown and mission suppression',()=>{
  function setup(){
    const world=stamp('proxima',2261);addPilot(world,'one','Pilot');
    const pilot=world.pilots.get('one'),port=world.sites.find(s=>s.kind==='port'),gate=world.gate;
    Object.assign(pilot,{x:(port.x+gate.x)/2,y:(port.y+gate.y)/2,z:(port.z+gate.z)/2});
    assert.ok(world.sites.filter(s=>['port','gate'].includes(s.kind)).every(s=>Math.hypot(s.x-pilot.x,s.y-pilot.y,s.z-pilot.z)>=s.radius+650));
    return world;
  }
  const world=setup();let rolls=0;
  for(let i=0;i<10;i++)advanceFrontierEncounters(world,1,()=>{},()=>{rolls++;return .99;});
  assert.equal(rolls,1,'remaining on the same shoulder cannot reroll');
  const pilot=world.pilots.get('one');
  for(const docked of [true,false]){
    pilot.docked=docked;
    if(docked)pilot.dockCount=(pilot.dockCount??0)+1;
    advanceFrontierEncounters(world,1,()=>{},()=>{rolls++;return .99;});
  }
  assert.equal(rolls,1,'an immediate exit and return cannot reroll');
  const pose={x:pilot.x,y:pilot.y,z:pilot.z};
  pilot.x+=1000;
  for(let i=0;i<30;i++)advanceFrontierEncounters(world,1,()=>{},()=>{rolls++;return .99;});
  Object.assign(pilot,pose);
  advanceFrontierEncounters(world,1,()=>{},()=>{rolls++;return .99;});
  assert.equal(rolls,1,'a used passage cannot reroll by leaving and returning to the lane');
  const occupied=setup();
  occupied.clash={phase:'live'};
  advanceFrontierEncounters(occupied,1,()=>{},()=>0);
  assert.equal(occupied.frontierEncounter,undefined);
  const cooldown=setup();cooldown.frontierClock=-60;let cooldownRolls=0;
  for(let i=0;i<10;i++)advanceFrontierEncounters(cooldown,1,()=>{},()=>{cooldownRolls++;return 0;});
  assert.equal(cooldownRolls,0);assert.equal(cooldown.frontierEncounter,undefined);
  const mission=setup();addLocalMissionTraffic(mission,mission.pilots.get('one'));let missionRolls=0;
  advanceFrontierEncounters(mission,1,()=>{},()=>{missionRolls++;return 0;});
  mission.traffic=[];advanceFrontierEncounters(mission,1,()=>{},()=>{missionRolls++;return 0;});
  assert.equal(missionRolls,0,'entry while a mission is active does not wait to fire afterwards');
  const transfer=setup();transfer.raiders=[{transitEventId:'transfer'}];let transferRolls=0;
  advanceFrontierEncounters(transfer,1,()=>{},()=>{transferRolls++;return 0;});
  assert.equal(transferRolls,0,'an active intercepted transfer holds the frontier budget');
});

test('time berthed rearms the existing gate roll without restoring the added lane chance',()=>{
  const world=stamp('new_harbor',2259);addPilot(world,'one','Pilot');
  const pilot=world.pilots.get('one'),port=world.sites.find(s=>s.kind==='port'),gate=world.gate;
  Object.assign(pilot,{x:(port.x+gate.x)/2,y:(port.y+gate.y)/2,z:(port.z+gate.z)/2,
    yaw:Math.atan2(gate.x-port.x,gate.z-port.z)});
  assert.equal(eligibleSeasonIncidents(world).length,0);
  const attempted=[];
  const miss=()=>{attempted.push(world.frontierClock);return .99;};
  advanceFrontierEncounters(world,1,()=>{},miss);
  assert.equal(attempted.length,1);
  pilot.docked=true;
  pilot.dockCount=(pilot.dockCount??0)+1;
  for(let i=0;i<40;i++)advanceFrontierEncounters(world,1,()=>{},miss);
  assert.equal(world.frontierClock,0);
  assert.equal(attempted.length,1);
  pilot.docked=false;
  advanceFrontierEncounters(world,1,()=>{},()=>{attempted.push(world.frontierClock);return .1;});
  assert.equal(attempted.length,2);
  assert.equal(world.frontierEncounter,undefined);
});

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

function putOnArrivalLane(world,id){
  addPilot(world,id,id);
  const pilot=world.pilots.get(id),port=world.sites.find(s=>s.kind==='port'&&!s.surface);
  const gate=gatePoint(world.gate,0,0,-gateExitDistance);
  return Object.assign(pilot,{x:(port.x+gate.x)/2,y:(port.y+gate.y)/2,z:(port.z+gate.z)/2,
    yaw:Math.atan2(port.x-gate.x,port.z-gate.z)});
}

test('a short Babylon 5 approach can share a neutral pickup with the wing',()=>{
  const world=stamp('epsilon',2258);
  const pilot=putOnArrivalLane(world,'lead'),wing=putOnArrivalLane(world,'wing');
  wing.y+=40;
  noteGateArrival(world,pilot);
  Object.assign(pilot,gatePoint(world.gate,0,120,-950));
  let calls=0;
  advanceFrontierEncounters(world,1,moveAlertTraffic,()=>calls++===0?.25:.68);
  const event=world.frontierEncounter,ship=world.raiders.find(s=>s.id===event?.freighterId);
  assert.equal(event.mode,'recovery');
  assert.equal(event.theme.id,'sealed-research');
  assert.deepEqual(event.attackerIds,[]);
  assert.ok(encounterPositionClear(world,ship,120));
  assert.ok(encounterRouteClear(world,ship,event.rendezvous,85));
  assert.ok([pilot,wing].every(member=>distance(member,ship)>500 && distressView(world,member)?.broadcast));
  assert.equal(distressView(world,pilot).id,distressView(world,wing).id);
  assert.equal(distressView(world,pilot).canAccept,false,'aid requires a deliberate diversion');
});

test('quiet visits never force a call, and a passage roll can offer a seasonal recovery or an optional customs warrant',()=>{
  const recovery=stamp('epsilon',2258),pilot=putOnArrivalLane(recovery,'lead');
  // However many quiet visits came before, only the roll decides.
  for(let pass=0;pass<4;pass++){
    noteGateArrival(recovery,pilot);
    Object.assign(pilot,gatePoint(recovery.gate,0,120,-950));
    let calls=0;
    advanceFrontierEncounters(recovery,1,moveAlertTraffic,()=>calls++===0?(pass<3?.95:.3):.68);
    if(pass<3){
      assert.equal(recovery.frontierEncounter,undefined);
      pilot.docked=true;
      advanceFrontierEncounters(recovery,31,moveAlertTraffic,()=>assert.fail('docking cannot roll'));
      pilot.docked=false;
    }
  }
  const event=recovery.frontierEncounter,freight=recovery.raiders.find(ship=>ship.id===event?.freighterId);
  assert.equal(event?.mode,'recovery');
  assert.equal(event.theme?.id,'sealed-research');
  assert.deepEqual(event.attackerIds,[]);
  assert.ok(distressView(recovery,pilot)?.broadcast && encounterPositionClear(recovery,freight,120));

  const customs=stamp('brakir',2258),hauler=putOnArrivalLane(customs,'hauler');
  advanceFrontierEncounters(customs,1,moveAlertTraffic,()=>.49);
  assert.equal(customs.frontierEncounter?.type,'smuggling');
  assert.deepEqual(customs.frontierEncounter.attackerIds,[]);
  assert.ok(customs.raiders.every(ship=>!ship.aggressor && !ship.npcTarget));
  releaseFrontierEncounter(customs);
  hauler.docked=true;
  hauler.dockCount=(hauler.dockCount??0)+1;
  for(let i=0;i<61;i++)advanceFrontierEncounters(customs,1,moveAlertTraffic,()=>.49);
  hauler.docked=false;
  advanceFrontierEncounters(customs,1,moveAlertTraffic,()=>.49);
  assert.equal(customs.frontierEncounter,null,'redocking only rearms the original gate roll');
});

test('a pilot hears a different story each time even with the same random draws',()=>{
  const world=stamp('epsilon',2258);
  const seen=new Set(),pilot=putOnArrivalLane(world,'one');
  let now=0;
  world.clock=()=>now;
  for(let call=0;call<3;call++){
    noteGateArrival(world,pilot);
    Object.assign(pilot,gatePoint(world.gate,0,120,-950));
    advanceFrontierEncounters(world,1,moveAlertTraffic,()=>.23);
    assert.equal(world.frontierEncounter?.type,'distress');
    seen.add(world.frontierEncounter.theme.id);
    releaseFrontierEncounter(world);
    pilot.docked=true;
    world.raiders=[];
    advanceFrontierEncounters(world,61,moveAlertTraffic,()=>.23);
    pilot.docked=false;
    now+=callGapSeconds*1000;
  }
  assert.equal(seen.size,3);
});

test('the extra quiet slice respects chapter pairing, local war, occupation, closures and missions',()=>{
  const closed=stamp('markab',2261);
  closed.dockingClosed=true;closed.tradeRestricted=true;
  const mission=stamp('wayfarer',2258);
  addLocalMissionTraffic(mission,putOnArrivalLane(mission,'lead'),{id:'story-contact',hull:100});
  const occupation=stamp('narn',2259,{'canon.narnSurrender':true});
  occupation.warLevel=0; // Also exclude occupation if the local intensity is quiet.
  for(const world of [stamp('vesari_gate',2258),stamp('minbar',2261),occupation,closed,mission]){
    if(world!==mission)putOnArrivalLane(world,'lead');
    advanceFrontierEncounters(world,1,moveAlertTraffic,()=>.57);
    assert.equal(world.frontierEncounter,undefined,world.systemId);
  }
});

test('outbound secure-space distress places attackers off the lane and on the freighter',()=>{
  const world=stamp('vesari_gate',2258),pilot=putOnArrivalLane(world,'lead');
  pilot.yaw+=Math.PI;
  let first=true;
  advanceFrontierEncounters(world,1,moveAlertTraffic,()=>{
    if(first){first=false;return .1;}
    return .99;
  });
  const event=world.frontierEncounter,freight=world.raiders.find(s=>s.id===event?.freighterId);
  assert.equal(event.type,'distress');
  assert.ok(event.attackerIds.length);
  assert.ok(encounterRouteClear(world,freight,event.rendezvous,85));
  assert.ok(world.raiders.every(ship=>!ship.aggressor && encounterPositionClear(world,ship,120)));
  assert.ok(world.raiders.filter(ship=>event.attackerIds.includes(ship.id)).every(ship=>ship.npcTarget===freight.id));
  assert.ok(distressView(world,pilot)?.broadcast);
});

test('a route roll cannot add contacts on top of a filled local traffic budget',()=>{
  const world=stamp('vesari_gate',2258);
  putOnArrivalLane(world,'lead');
  const budget=shipBudgetFor(world.systemId,world.warLevel);
  for(let i=npcShipCount(world);i<budget;i++)world.traffic.push({id:'traffic-'+i});
  advanceFrontierEncounters(world,1,()=>{},()=>.12);
  assert.equal(npcShipCount(world),budget);
  assert.equal(world.frontierEncounter,undefined);
});

test('the existing gate roll can still launch an intercept from unprotected space',()=>{
  const world=stamp('vesari_gate',2258),pilot=putOnArrivalLane(world,'lead');
  assert.ok(world.sites.every(site=>distance(site,pilot)>site.radius+650));
  let rolls=0;
  advanceFrontierEncounters(world,1,moveAlertTraffic,()=>rolls++<2?.01:.5);
  assert.equal(world.frontierEncounter?.type,'raid');
  assert.ok(world.raiders.every(ship=>ship.aggressor===pilot.id));
});

test('leaving through a surface-only system starts a new visit on return',()=>{
  const world=stamp('vesari_gate',2258),pilot=putOnArrivalLane(world,'lead');
  let rolls=0;
  const miss=()=>{rolls++;return .99;};
  advanceFrontierEncounters(world,1,()=>{},miss);
  assert.equal(rolls,1);
  world.pilots.delete(pilot.id);
  const surface=stamp('coriana',2259);
  assert.ok(!surface.sites.some(site=>site.kind==='port'&&!site.surface));
  surface.pilots.set(pilot.id,pilot);
  advanceFrontierEncounters(surface,1,()=>{},miss);
  surface.pilots.delete(pilot.id);
  for(let i=0;i<30;i++)advanceFrontierEncounters(world,1,()=>{},miss);
  world.pilots.set(pilot.id,pilot);
  advanceFrontierEncounters(world,1,()=>{},miss);
  assert.equal(rolls,2);
});

function themedRoute(system,year,subject){
  const world=stamp(system,year);
  addPilot(world,'one','Pilot');
  const pilot=world.pilots.get('one'),port=world.sites.find(s=>s.kind==='port'),gate=world.gate;
  Object.assign(pilot,{x:(port.x+gate.x)/2,y:(port.y+gate.y)/2,z:(port.z+gate.z)/2,
    yaw:Math.atan2(gate.x-port.x,gate.z-port.z)});
  world.frontierSequence=eligibleSeasonIncidents(world).findIndex(row=>row.id===subject);
  const theme=seasonTheme(world);
  assert.equal(theme?.id,subject);
  const event=launchFrontierEncounter(world,pilot,'distress',()=>.5,false,theme);
  assert.ok(event,subject);
  const ship=world.raiders.find(ship=>ship.id===event.freighterId);
  const hail=action=>distressHail(world,pilot,{kind:'traffic',id:ship.id,eventId:event.id,action});
  return {world,pilot,event,ship,hail};
}

test('a seasonal wreck drifts without attackers and needs a close-range response before transfer',()=>{
  const {world,pilot,event,ship,hail}=themedRoute('zhabar',2262,'shipping-attacks');
  assert.equal(event.mode,'recovery');
  assert.equal(ship.disabled,true);
  assert.deepEqual(event.attackerIds,[]);
  const line=distressView(world,pilot).line;
  assert.match(line,/350\s*m/);
  assert.match(line,/attackers remain unidentified|Nobody saw who hit her/);
  assert.doesNotMatch(line,/Centauri|raiders/i,'the crew cannot identify who attacked the merchant');
  assert.ok(encounterRouteClear(world,ship,event.rendezvous,85));
  const start={...ship},wallet=pilot.account.credits;
  for(let i=0;i<60;i++)tick(world,1/30);
  assert.ok(distance(start,ship)>1,'the marker tracks a moving hull');
  hail('rescue-advance');
  hail('rescue-accept');
  assert.equal(pilot.account.credits,wallet);
  assert.equal(distressView(world,pilot).choices,undefined,'a distant call cannot recover the ship');
  pilot.x=ship.x-200;pilot.y=ship.y;pilot.z=ship.z;
  hail('rescue-accept');
  tick(world,1/30);tick(world,1/30);
  assert.equal(ship.disabled,false);
  assert.equal(distressView(world,pilot).choices.length,3);
  hail('rescue-faction');
  const paid=pilot.account.credits;
  assert.ok(paid>wallet);
  hail('rescue-faction');
  assert.equal(pilot.account.credits,paid);
});

test('a civilian medical runner must actually reach the rendezvous after the pursuer breaks off',()=>{
  const {world,pilot,event,ship}=themedRoute('narn',2259,'border-medical');
  assert.equal(event.mode,'breakout');
  assert.equal(ship.legalRole,'civilian');
  assert.equal(event.attackerIds.length,1);
  assert.ok(encounterRouteClear(world,ship,event.rendezvous,85));
  assert.match(distressView(world,pilot).line,/rendezvous/i);
  const guard=world.raiders.find(ship=>event.attackerIds.includes(ship.id));
  distressHit(world,pilot,guard);
  guard.withdrawal='approach';
  const start={...ship};
  for(let i=0;i<180;i++)tick(world,1/30);
  assert.ok(distance(start,ship)>100,'a running ship makes progress without pilot input');
  assert.equal(event.extracted,undefined);
  assert.equal(distressView(world,pilot).canClaim,false);
  for(let i=0;i<30*110 && !event.extracted;i++)tick(world,1/30);
  assert.equal(event.extracted,true);
  assert.ok(distance(ship,event.rendezvous)<1);
  assert.equal(distressView(world,pilot).choices.length,3);
});

test('seeded flights cross real port-to-gate routes at ordinary speeds',()=>{
  for(const [year,system] of [[2258,'ragesh'],[2259,'narn'],[2260,'zagros'],[2261,'proxima'],[2262,'zhabar']]){
    let themed=0,all=0;
    for(const speed of [200,300,400])for(let seed=0;seed<100;seed++){
      const world=stamp(system,year);addPilot(world,'one','Pilot');const pilot=world.pilots.get('one');
      const port=world.sites.find(s=>s.kind==='port'),gate=world.gate;
      const length=Math.hypot(gate.x-port.x,gate.y-port.y,gate.z-port.z),random=createSeededRandom(seed,system+speed);
      for(let distance=0;distance<=length;distance+=speed){
        const t=distance/length;
        Object.assign(pilot,{x:port.x+(gate.x-port.x)*t,y:port.y+(gate.y-port.y)*t,z:port.z+(gate.z-port.z)*t,
          yaw:Math.atan2(gate.x-port.x,gate.z-port.z)});
        advanceFrontierEncounters(world,1,()=>{},random);
        if(world.frontierEncounter){all++;if(world.frontierEncounter.theme)themed++;break;}
      }
    }
    assert.ok(themed>0,`${year} ${system}: ${themed} sightings`);
    console.log(`${year} ${system}: ${all} incidents, ${themed} themed / 300 direct transits`);
  }
});
