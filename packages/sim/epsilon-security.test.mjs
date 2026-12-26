import assert from 'node:assert/strict';
import test from 'node:test';
import {encounterPositionClear} from './encounter-locations.mjs';
import {stampWorldWar,opposingFactions} from './faction-war.mjs';
import {advanceClashes} from './fleet-ops.mjs';
import {npcShipCount} from './fleet-roster.mjs';
import {addPilot,createWorld,interactionPoint,removePilot,setInput,tick} from './flight.mjs';
import {callGapSeconds} from './call-variety.mjs';
import {advanceFrontierEncounters,noteGateArrival,releaseFrontierEncounter} from './frontier-encounters.mjs';
import {gatePoint} from './gate-frame.mjs';
import {flyUntilClear,placeAtSlot} from './gate-test-support.mjs';
import {createRegion,locate,plotCourse,tickRegion} from './regional.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {shipBudgetFor} from './traffic-profile.mjs';
import {worldRegions} from './world-region.mjs';
import {addLocalMissionTraffic} from './fixtures/local-mission-traffic.mjs';
import {distressView,distressHail} from './distress-rescue.mjs';
import {localPriceMultiplier} from './local-effects.mjs';
import {occupiedHold} from './cargo.mjs';
import {standingOf} from './faction-standing.mjs';
import {settleEncounterTransit} from './encounter-transit.mjs';
import {absentParticipants} from './encounter-outcomes.mjs';

const frame=1/30;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const shipsFor=world=>world.fleetWaves.filter(wave=>wave.clashId!==undefined).flatMap(wave=>wave.members);
const advance=(world,random)=>advanceFrontierEncounters(world,frame,()=>{},random);
const noRoll=()=>assert.fail('no eligible Epsilon passage');

function takeoff(seed=1,year=2261){
  const world=seedSimRandom(createWorld('epsilon'),seed);
  const flags=year>=2261?{'canon.ancientsDeparted':true}:{};
  stampWorldWar(world,year,flags,false);
  const region=new Map([['epsilon',world]]);
  region.missionGraph={year,flags,resolved:[]};
  worldRegions.set(world,region);
  addPilot(world,'pilot','Witness');
  const pilot=world.pilots.get('pilot'),port=world.sites.find(site=>site.id==='station');
  const {x,y,z}=interactionPoint(port);
  Object.assign(pilot,{x,y,z,docked:true,portId:port.id});
  assert.ok(setInput(world,pilot.id,{seq:pilot.seq+1,interact:true}));
  tick(world,frame);
  assert.equal(pilot.docked,false);
  return {world,pilot,port,region};
}

function clearApproach({world,pilot,port}){
  const position=gatePoint(world.gate,0,120,-950),length=distance(port,position);
  Object.assign(pilot,position,{vx:175*(port.x-position.x)/length,vy:175*(port.y-position.y)/length,
    vz:175*(port.z-position.z)/length});
}

function approachBattle(world,pilot){
  if(world.clash.phase!=='abstract')return;
  const {center}=world.clash,distanceFromCenter=distance(center,pilot),fraction=3950/distanceFromCenter;
  for(const axis of ['x','y','z'])pilot[axis]=center[axis]+(pilot[axis]-center[axis])*fraction;
  Object.assign(pilot,{vx:0,vy:0,vz:0});
  tick(world,frame);
}

test('a real gate exit creates one Epsilon opportunity after protected approach clearance',()=>{
  const region=createRegion(),source=region.get('new_harbor'),world=region.get('epsilon');
  region.missionGraph={year:2261,flags:{'canon.ancientsDeparted':true},resolved:[]};
  addPilot(world,'join','Local pilot');
  const local=world.pilots.get('join');
  Object.assign(local,gatePoint(world.gate,0,120,-950));
  advance(world,noRoll);
  world.pilots.delete(local.id);
  addPilot(source,'pilot','Witness');
  const pilot=source.pilots.get('pilot');
  placeAtSlot(source,pilot);
  assert.ok(plotCourse(source,pilot.id,{destination:'epsilon'}));
  assert.ok(flyUntilClear(region,pilot));
  assert.equal(locate(region,pilot.id),world);
  assert.ok(distance(pilot,world.gate)<world.gate.radius+650);
  advance(world,noRoll);
  Object.assign(pilot,gatePoint(world.gate,0,120,-950));
  let rolls=0;
  const combat=()=>{rolls++;return .10;};
  advance(world,combat);
  advance(world,noRoll);
  assert.equal(rolls,1);
  approachBattle(world,pilot);
  assert.equal(world.clash.phase,'live');
});

test('Epsilon takeoffs can offer runner, freight and post-Ancients Ranger fights with live NPC hits',()=>{
  for(const [before,row] of [
    ['epsilon-beam-intercept','epsilon-runner-intercept'],
    ['epsilon-runner-intercept','epsilon-freight-rescue'],
    ['epsilon-freight-rescue','epsilon-beam-intercept'],
  ]){
    const run=takeoff(),{world,pilot}=run;
    world.clash.row=before;
    Object.assign(pilot,gatePoint(world.gate,0,45,-450));
    advance(world,noRoll);
    clearApproach(run);
    const incumbent=new Set(world.fleetWaves.flatMap(wave=>wave.members));
    advance(world,()=>.10);
    approachBattle(world,pilot);
    assert.equal(world.clash.phase,'live',row);
    assert.equal(world.clash.row,row);
    const ships=shipsFor(world),sides=new Map(ships.map(ship=>[ship.id,ship.fleetFaction]));
    assert.ok(ships.every(ship=>encounterPositionClear(world,ship,120)));
    assert.ok([...incumbent].some(ship=>ship.kind==='freighter'));
    assert.ok([...incumbent].every(ship=>world.fleetWaves.some(wave=>wave.members.includes(ship))));
    assert.ok(npcShipCount(world,{includeIncoming:true})<=shipBudgetFor(world.systemId,world.warLevel));
    const health=[pilot.shield,pilot.armor,pilot.hull];
    let hit;
    for(let i=0;i<360&&!hit;i++){
      tick(world,.1);
      hit=world.impacts.find(impact=>sides.has(impact.ownerId)&&sides.has(impact.targetId)&&
        sides.get(impact.ownerId)!==sides.get(impact.targetId));
      assert.ok(ships.every(ship=>!ship.aggressor && (!ship.npcTarget||sides.has(ship.npcTarget))));
    }
    assert.ok(hit,row+' produces a real hit');
    assert.deepEqual([pilot.shield,pilot.armor,pilot.hull],health);
    assert.equal(pilot.account.encounterHistory,undefined);
    assert.equal(opposingFactions(world,'earth','centauri'),false);
    assert.equal(world.frontierEncounter,undefined);
  }
});

test('Epsilon launch admits a single optional event and fits its combat and civilian opportunity bands',t=>{
  let fights=0,events=0;
  const rows=new Set(),noncombat=new Set();
  for(let i=0;i<40;i++){
    const run=takeoff(i+1),{world}=run;
    clearApproach(run);
    let draws=0;
    advance(world,()=>draws++===0?(i+.5)/40:i*.37%1);
    if(['abstract','live'].includes(world.clash.phase)){
      fights++;
      rows.add(world.clash.row);
    }
    if(world.frontierEncounter){
      events++;
      const event=world.frontierEncounter;
      assert.equal(event.relay,'Babylon 5 Traffic Control');
      assert.equal(event.attackerIds.length,0);
      noncombat.add(event.mode??event.type);
    }
    assert.ok(!(world.clash.phase!=='idle'&&world.frontierEncounter));
    advance(world,noRoll);
  }
  assert.ok(fights>=6&&fights<=8,String(fights));
  assert.equal(fights+events,18);
  assert.deepEqual([...rows].sort(),['epsilon-beam-intercept','epsilon-freight-rescue','epsilon-runner-intercept']);
  assert.deepEqual([...noncombat].sort(),['escort','inspection','recovery','smuggling']);
  t.diagnostic(`${fights} security actions and ${events} civilian calls across 40 clear takeoffs`);
});

function admission(world){
  if(['abstract','live'].includes(world.clash.phase))return 'security';
  const theme=world.frontierEncounter?.theme;
  switch(theme?.family??theme?.id){
    case 'customs':case 'suspicious-shipment':return 'customs';
    case 'diplomatic-passage':case 'trade-dispute':return 'commerce';
    case undefined:return 'quiet';
    default:return 'assistance';
  }
}

test('seeded Epsilon launches respect the passage bands, faction neutrality and ship budget',t=>{
  const visits=1000;
  const counts={security:0,assistance:0,customs:0,commerce:0,quiet:0},families=new Set(),examples={};
  for(let seed=1;seed<=visits;seed++){
    const run=takeoff(seed,2258),{world,pilot}=run;
    clearApproach(run);
    advance(world);
    counts[admission(world)]++;
    assert.ok(npcShipCount(world,{includeIncoming:true})<=shipBudgetFor(world.systemId,world.warLevel));
    for(const ship of world.raiders){
      assert.ok(!ship.aggressor && !ship.npcTarget);
      assert.ok(world.sites.filter(site=>['port','gate'].includes(site.kind))
        .every(site=>distance(site,ship)>site.radius+650));
    }
    const view=distressView(world,pilot);
    if(view?.family){families.add(view.family);examples[view.family]??=seed;}
  }
  for(const [band,target] of Object.entries({security:.15,assistance:.175,customs:.075,commerce:.05,quiet:.55}))
    assert.ok(Math.abs(counts[band]/visits-target)<.04,JSON.stringify(counts));
  assert.equal(families.size,9);
  t.diagnostic(JSON.stringify({counts,examples}));
});

test('quiet visits stay quiet, and a pilot hears a new story before an old one',()=>{
  const run=takeoff(9,2258),{world,pilot,region}=run;
  let now=0;
  region.clock=()=>now;
  const next=(roll,sample=0.27,wait=callGapSeconds)=>{
    now+=wait*1000;
    clearApproach(run);
    noteGateArrival(world,pilot);
    let calls=0;
    advance(world,()=>calls++===0?roll:sample);
    const event=world.frontierEncounter;
    releaseFrontierEncounter(world);
    world.raiders=[]; // Advance between passages after the old formation has left.
    pilot.docked=true;
    advanceFrontierEncounters(world,61,()=>{},noRoll);
    pilot.docked=false;
    return event;
  };
  for(let i=0;i<4;i++)assert.equal(next(.99)??undefined,undefined);
  const family=event=>event.theme.family??event.theme.id;
  const first=next(.35);
  assert.equal(family(first),'suspicious-shipment');
  assert.equal(next(.35,.27,callGapSeconds-1)??undefined,undefined,'too soon after the last call');
  // The same draw again and again walks through every other story first.
  const told=[family(first)];
  for(let i=0;i<8;i++)told.push(family(next(.35)));
  assert.equal(new Set(told).size,9,told.join());
  assert.equal(family(next(.35)),told[0],'then the one heard longest ago');
});

test('a genuine Epsilon departure offers a new opportunity during the passage cooldown',()=>{
  const run=takeoff(5,2258),{world}=run;
  world.frontierClock=-59;
  clearApproach(run);
  advance(world,()=>.15);
  assert.equal(world.frontierEncounter.theme.id,'stranded-freighter');
  assert.equal(world.frontierClock,-30);
});

function civilianFlight(sample,band=.3){
  const run=takeoff(5,2258),{world,pilot}=run;
  clearApproach(run);
  let calls=0;
  advance(world,()=>calls++===0?band:sample);
  const event=world.frontierEncounter,ship=world.raiders.find(ship=>ship.id===event.freighterId);
  const hail=(action,eventId=event.id,commit)=>distressHail(world,pilot,{kind:'traffic',id:ship.id,eventId,action},commit);
  const approach=(offset=240)=>Object.assign(pilot,{x:ship.x+offset,y:ship.y,z:ship.z,vx:0,vy:0,vz:0});
  return {...run,event,ship,hail,approach};
}

test('a civilian tracking acknowledgment is bounded, shared and rolls back on failed commit',()=>{
  const run=civilianFlight(.07),{world,pilot,event,hail}=run;
  assert.equal(distressView(world,pilot).canTrack,true);
  assert.match(hail('rescue-track','wrong').line,/expired/);
  assert.match(hail('rescue-track',event.id,()=>{throw Error('write failed');}).line,/again/i);
  assert.equal(event.rescue.window,undefined);
  hail('rescue-track');
  assert.equal(distressView(world,pilot).canTrack,false);
  world.frontierEncounter=JSON.parse(JSON.stringify(event));
  assert.equal(distressView(world,pilot).canTrack,false);
  const restored=world.frontierEncounter;
  restored.rescue.elapsed=239;
  tick(world,1);
  assert.equal(restored.rescue.stage,'under-fire');
  restored.rescue.elapsed=329.5;
  tick(world,1);
  assert.equal(restored.rescue.stage,'relieved');
});

test('a clinic shuttle takes custody, pays the escort crew automatically, and returns to Babylon 5',t=>{
  const run=civilianFlight(.22),{world,ship,event,pilot,hail,approach}=run;
  const job=event.escort,receiver=world.raiders.find(row=>row.id===job.receiverId);
  assert.equal(job.kind,'clinic');
  const view=distressView(world,pilot);
  assert.equal(view.family,'medical-transfer');
  assert.equal(view.canAccept,false);
  assert.equal(view.escort.recipientName,receiver.name);
  assert.equal(view.escort.waypoint,job.waypoint);
  const original={x:ship.x,y:ship.y,z:ship.z};
  approach();
  const start=pilot.account.credits,standing=standingOf(pilot.account,'civilian');
  hail('rescue-accept');
  for(let i=0;i<100;i++)tick(world,frame);
  assert.ok(distance(ship,original)>10);
  approach(850);
  for(let i=0;i<60;i++)tick(world,frame);
  assert.match(job.hold,/slowing/i);
  for(let i=0;i<180;i++)tick(world,frame);
  const holding={x:ship.x,y:ship.y,z:ship.z};
  for(let i=0;i<60;i++)tick(world,frame);
  assert.ok(distance(ship,holding)<1);
  assert.match(job.hold,/holding/i);
  let frames=400;
  for(;frames<3600&&!event.extracted;frames++){
    approach();
    tick(world,frame);
  }
  assert.ok(event.extracted);
  assert.equal(event.rescue.stage,'safe');
  assert.equal(job.phase,'complete');
  assert.equal(pilot.account.credits-start,70);
  assert.equal(standingOf(pilot.account,'civilian')-standing,3);
  assert.match(pilot.account.rescueReport.line,/Mercy confirmed.*70 cr/);
  assert.match(hail('rescue-transit').line,/unavailable/i);
  assert.equal(pilot.account.encounterTransit,undefined);
  for(let i=0;i<3300&&!job.receiverDeparted;i++)tick(world,frame);
  assert.equal(job.receiverDeparted,true);
  assert.equal(pilot.account.credits-start,70);
  t.diagnostic('Clinic payment after '+(frames*frame).toFixed(2)+' s with deliberate loss of contact.');
});

test('onward passenger delivery is a separate offer before boarding and requires space and delivery',()=>{
  const {world,event,pilot,hail,approach}=civilianFlight(.22);
  approach();
  const initial=pilot.account.credits;
  assert.match(distressView(world,pilot).choices[0].terms,/Payment on delivery.*New Harbor/);
  pilot.account.crates=pilot.cargoCapacity;
  assert.match(hail('rescue-transit').line,/hold/);
  pilot.account.crates=0;
  const free=occupiedHold(pilot.account);
  hail('rescue-transit');
  tick(world,frame);
  assert.equal(occupiedHold(pilot.account),free+1);
  assert.equal(event.escort.phase,'onward');
  assert.equal(pilot.account.credits,initial);
  assert.equal(pilot.account.encounterTransit.kind,'passenger');
  const destination=pilot.account.encounterTransit.destination;
  const arrival=createWorld(destination.systemId);
  const before=pilot.account.credits;
  Object.assign(pilot,{docked:true,portId:destination.portId});
  assert.match(settleEncounterTransit(arrival,pilot),/accepted the passengers/);
  assert.equal(pilot.account.credits-before,destination.credits);
  assert.equal(settleEncounterTransit(arrival,pilot),null);
});

test('rejoined escort seats split the fee once and a pilot who abandoned the convoy does not earn a share',()=>{
  const {world,ship,event,pilot,hail,approach}=civilianFlight(.22);
  const accept=member=>distressHail(world,member,{kind:'traffic',id:ship.id,eventId:event.id,action:'rescue-accept'});
  addPilot(world,'wing','Wing');
  addPilot(world,'left','Left');
  let wing=world.pilots.get('wing');
  wing.legalId='wing-seat';
  const left=world.pilots.get('left');
  const place=(member,offset)=>Object.assign(member,{x:ship.x+offset,y:ship.y,z:ship.z,vx:0,vy:0,vz:0});
  approach();place(wing,-240);place(left,430);
  hail('rescue-accept');accept(wing);accept(left);
  for(let i=0;i<180;i++)tick(world,frame);
  const priorAccount=wing.account;
  const wingCredits=wing.account.credits,start=pilot.account.credits,leftCredits=left.account.credits;
  removePilot(world,'wing');
  place(left,4500);
  // A v7 checkpoint serializes both the event and roster as plain data.
  world.frontierEncounter=JSON.parse(JSON.stringify(event));
  world.raiders=JSON.parse(JSON.stringify(world.raiders));
  const restored=world.frontierEncounter,ward=world.raiders.find(row=>row.id===ship.id);
  addPilot(world,'wing-rejoin','Wing');
  wing=world.pilots.get('wing-rejoin');
  wing.legalId='wing-seat';
  wing.account=priorAccount;
  for(let i=0;i<3000&&!restored.extracted;i++){
    Object.assign(pilot,{x:ward.x+240,y:ward.y,z:ward.z});
    Object.assign(wing,{x:ward.x-240,y:ward.y,z:ward.z});
    tick(world,frame);
  }
  assert.equal(restored.rescue.stage,'safe');
  assert.equal(pilot.account.credits-start,35);
  assert.equal(wing.account.credits-wingCredits,35);
  assert.equal(left.account.credits,leftCredits);
  assert.equal(restored.rescue.crew.length,3);
  for(let i=0;i<3000;i++)tick(world,frame);
  assert.equal(pilot.account.credits-start,35);
  assert.equal(wing.account.credits-wingCredits,35);
});

test('diplomatic passage confirms both jumps before paying the escort',t=>{
  const {region,world,ship,event,pilot,hail}=civilianFlight(.90,.42);
  const job=event.escort;
  assert.equal(event.theme.id,'diplomatic-passage');
  assert.equal(job.kind,'gate');
  const receiver=world.raiders.find(row=>row.id===job.receiverId),start=pilot.account.credits;
  addPilot(world,'gate-wing','Gate wing');
  const wing=world.pilots.get('gate-wing'),wingCredits=wing.account.credits;
  wing.legalId='gate-wing-seat';
  const follow=(pilot,target,offset)=>Object.assign(pilot,{x:target.x+offset,y:target.y+155,z:target.z,vx:0,vy:0,vz:0});
  follow(pilot,ship,245);hail('rescue-accept');
  follow(wing,ship,-245);
  distressHail(world,wing,{kind:'traffic',id:ship.id,eventId:event.id,action:'rescue-accept'});
  let frames=0,gateHoldFrames=0,sawOneJump=false,offline=false;
  for(;frames<6500&&!event.extracted;frames++){
    follow(pilot,job.shipDeparted?receiver:ship,245);
    if(!offline)follow(wing,ship,-245);
    if(job.phase==='departing'&&gateHoldFrames<210){
      if(!offline){
        absentParticipants.set(region,key=>key===wing.legalId?{account:wing.account}:undefined);
        removePilot(world,wing.id);
        offline=true;
      }
      world.fleetGateBlocked=true;
      gateHoldFrames++;
      assert.ok(!job.shipDeparted);
      assert.ok(!job.receiverDeparted);
    }else world.fleetGateBlocked=false;
    tick(world,frame);
    if(!event.extracted){
      assert.equal(pilot.account.credits,start);
      assert.equal(wing.account.credits,wingCredits);
    }
    if(job.shipDeparted!==job.receiverDeparted)sawOneJump=true;
  }
  assert.ok(sawOneJump);
  assert.equal(job.shipDeparted,true);
  assert.equal(job.receiverDeparted,true);
  assert.equal(event.extracted,true);
  assert.equal(pilot.account.credits-start,35);
  assert.equal(wing.account.credits-wingCredits,35);
  assert.match(pilot.account.rescueReport.line,/Wayfarer confirmed departure.*35 cr/);
  assert.match(wing.account.rescueReport.line,/Wayfarer confirmed departure.*35 cr/);
  t.diagnostic('Diplomatic passage confirmed both jumps and paid after '+(frames*frame).toFixed(2)+' s.');
});

test('a seeded diplomatic request can also open after arrival at the Epsilon gate',()=>{
  const run=takeoff(31,2258),{world,pilot}=run;
  advance(world,noRoll);
  noteGateArrival(world,pilot);
  clearApproach(run);
  let calls=0;
  advance(world,()=>calls++===0?.42:.90);
  assert.equal(world.frontierEncounter.theme.id,'diplomatic-passage');
  assert.equal(world.frontierEncounter.escort.kind,'gate');
  assert.equal(distressView(world,pilot).escort.recipientName,'Relief cutter Wayfarer');
});

test('a blocked clinic approach holds, then resumes and settles after clearance',t=>{
  const {world,ship,event,pilot,hail,approach}=civilianFlight(.22);
  const job=event.escort;
  const barrier={id:'escort-test-barrier',kind:'asteroid',radius:135,
    x:(ship.x+job.waypoint.x)/2,y:(ship.y+job.waypoint.y)/2,z:(ship.z+job.waypoint.z)/2};
  world.sites=[...world.sites,barrier];
  approach();
  const begin=pilot.account.credits;
  hail('rescue-accept');
  const start={x:ship.x,y:ship.y,z:ship.z};
  for(let i=0;i<90;i++)tick(world,frame);
  assert.match(job.hold,/blocked/i);
  assert.ok(distance(ship,start)<1);
  assert.equal(pilot.account.credits,begin);
  world.sites=world.sites.filter(site=>site!==barrier);
  let frames=90;
  for(;frames<3600&&!event.extracted;frames++){
    approach();
    tick(world,frame);
  }
  assert.ok(event.extracted);
  assert.equal(pilot.account.credits-begin,70);
  t.diagnostic('Clinic payment after '+(frames*frame).toFixed(2)+' s including a deliberate 3 s clearance delay.');
});

test('a missing handoff receiver cannot complete an escort or grant a fee',()=>{
  const {world,event,pilot,hail,approach}=civilianFlight(.22);
  approach();
  const initial=pilot.account.credits;
  hail('rescue-accept');
  world.raiders=world.raiders.filter(row=>row.id!==event.escort.receiverId);
  tick(world,frame);
  assert.equal(event.rescue.stage,'relieved');
  assert.match(pilot.account.rescueReport.line,/lost contact.*cancelled/i);
  assert.equal(pilot.account.credits,initial);
});

test('a saved legacy medical escort can finish through its original claim flow',()=>{
  const {world,ship,event,pilot,hail,approach}=civilianFlight(.22);
  world.raiders=world.raiders.filter(row=>row.id!==event.escort.receiverId);
  delete event.escort;
  event.legacyEscort=true;
  approach();hail('rescue-accept');
  const before=pilot.account.credits;
  for(let i=0;i<1800&&!event.extracted;i++){
    approach();
    tick(world,frame);
  }
  assert.ok(event.extracted);
  assert.equal(pilot.account.credits,before);
  assert.ok(distressView(world,pilot).choices.some(choice=>choice.action==='rescue-faction'));
  hail('rescue-faction');
  assert.equal(pilot.account.credits-before,70);
});

test('supply shortage choices change either local prices and standing or the pilot’s payment',()=>{
  for(const action of ['rescue-faction','rescue-paid']){
    const {world,region,pilot,event,hail,approach}=civilianFlight(.95);
    assert.equal(event.theme.id,'supply-shortage');
    const credits=pilot.account.credits,standing=standingOf(pilot.account,'civilian');
    approach();
    hail('rescue-accept');
    tick(world,frame);
    hail(action);
    const local=action==='rescue-faction';
    assert.equal(pilot.account.credits-credits,local?70:125);
    assert.equal(standingOf(pilot.account,'civilian')-standing,local?3:0);
    assert.equal(localPriceMultiplier(region.missionGraph,'epsilon','machine-spares'),local?.9:1);
    const incident=region.missionGraph.localEffects.at(-1).incident;
    assert.match(incident.body,local?/repair shops/i:/offworld buyer/i);
    const paid=pilot.account.credits;
    hail(action);
    assert.equal(pilot.account.credits,paid);
  }
});

test('Epsilon security gives story, replay, existing incidents and committed traffic priority',()=>{
  for(const blocker of ['mission','story','replay','incident','capacity']){
    const run=takeoff(),{world,region,pilot}=run;
    clearApproach(run);
    if(blocker==='mission')addLocalMissionTraffic(world,pilot);
    if(blocker==='story')world.storyClash=true;
    if(blocker==='replay')region.trainingReplay=true;
    if(blocker==='incident')world.frontierEncounter={id:'recovery',type:'distress',mode:'recovery'};
    if(blocker==='capacity'){
      const slots=shipBudgetFor(world.systemId,world.warLevel)-npcShipCount(world,{includeIncoming:true});
      for(let i=0;i<slots;i++)world.traffic.push({id:'committed-'+i});
    }
    advance(world,blocker==='capacity'?()=>.10:noRoll);
    assert.equal(world.clash.phase,'idle',blocker);
    assert.equal(world.frontierEncounter?.id,blocker==='incident'?'recovery':undefined);
  }
  const run=takeoff(),{world,pilot}=run;
  clearApproach(run);
  advance(world,()=>.10);
  approachBattle(world,pilot);
  assert.equal(world.clash.phase,'live');
  addLocalMissionTraffic(world,pilot);
  advanceClashes(world,frame,{});
  assert.equal(world.clash.phase,'idle');
  assert.deepEqual(shipsFor(world),[]);
});
