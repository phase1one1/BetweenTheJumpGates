import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {ports} from '../../packages/sim/port-services.mjs';
import {waypointMissions,waypointReviewed} from './mission-waypoint-migration.mjs';
import {fleetFits,currentHullId} from '../../packages/sim/faction-fleet.mjs';
import {dutyRate,DUTY_SECONDS} from '../../packages/sim/hired-crew.mjs';

test('an existing civilian escort keeps its terms and partially supplied ship across v7 migration',()=>{
  const save=JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/v7-20261218-clinic-escort.json',import.meta.url)));
  const event=save.worlds.epsilon.frontierEncounter,original=structuredClone(event);
  const current={mode:'escort',escort:{phase:'outbound'}};
  const other={mode:'recovery'};
  save.worlds.testCurrent={frontierEncounter:current};
  save.worlds.testRecovery={frontierEncounter:other};
  migrateSave(save);
  assert.deepEqual(event,{...original,legacyEscort:true});
  assert.ok(!current.legacyEscort&&!other.legacyEscort);
  const [seat]=Object.values(save.seats);
  assert.equal(seat.loadoutId,'vorchan-fleet');
  assert.equal(seat.capacitor,47);
  assert.equal(seat.ammo,3);
  const once=structuredClone(save);
  migrateSave(save);
  assert.deepEqual(save,once);
});

test('legacy crews retain commercial terms, freight and dismissal without a second payment',()=>{
  const older={hullId:'caravan',remaining:150,release:true,rate:65,crates:24};
  const current={hullId:'aurora',remaining:0,rate:25,dutyVersion:2};
  const account={credits:81,hires:[older,current]};
  const save={version:7,seats:{p:{account}}};
  migrateSave(save);
  assert.equal(account.credits,81);
  assert.equal(older.rate,Math.round(dutyRate('caravan')*.65));
  assert.equal(older.remaining,DUTY_SECONDS);
  assert.equal(older.crates,24);
  assert.equal(older.release,true);
  assert.equal(current.remaining,0);
  const once=structuredClone(save);migrateSave(save);assert.deepEqual(save,once);
});

test('private rescue details and public fleet credit survive v7 without renewing favours',()=>{
  const history=[{theme:'border-medical',usedOn:'raid-1'},{theme:'bogus',faction:'narn',enemy:'centauri'}]
    .map((followup,i)=>({id:'contact-'+i,systemId:'narn',text:'Help',followup:{name:'Scout',...followup}}));
  const row={name:'Scout',side:'narn',enemy:'centauri'};
  const incident={id:'battle',fleet:[null,{...row,enemy:'narn'},row,row,row,row]};
  const save={version:7,seats:{a:{account:{encounterHistory:history}}},missionGraph:{localEffects:[{incident}]}};
  migrateSave(save);
  assert.deepEqual(incident.fleet,[row,row,row]);
  assert.deepEqual(history[0].followup,{name:'Scout',theme:'border-medical',usedOn:'raid-1'});
  assert.deepEqual(history[1].followup,{name:'Scout',faction:'narn',enemy:'centauri'});
  const before=structuredClone(save);migrateSave(save);assert.deepEqual(save,before);
});

test('partial emergency supply persists across migration while legacy prices expire on their original terms',()=>{
  const legacy={type:'price',commodityId:'medical-supplies',incident:{id:'old'},multiplier:1.05,untilEpoch:5};
  const active={...legacy,incident:{id:'live'},multiplier:1.125,relief:{remaining:6,total:12,premium:.25}};
  const invalid={...active,relief:{total:12,remaining:13,premium:.25}};
  const save={version:7,missionGraph:{localEffects:[legacy,active,invalid]}};
  const expected=structuredClone([legacy,active]);
  migrateSave(save);
  assert.deepEqual(save.missionGraph.localEffects.slice(0,2),expected);
  assert.equal(invalid.relief,undefined);
  assert.equal(invalid.multiplier,1);
  const once=structuredClone(save);
  migrateSave(save);
  assert.deepEqual(save,once);
});

test('first v7 load keeps civilian passengers and cargo only for valid origins',()=>{
  const manifest=(themeId,originSystemId)=>({account:{encounterTransit:{themeId,originSystemId,
    eventId:originSystemId+'-frontier-1',generation:0,quantity:99}}});
  const seats={a:manifest('medical-transfer','epsilon'),b:manifest('salvage-claim','epsilon'),
    c:manifest('diplomatic-passage','markab'),d:manifest('customs','epsilon')};
  const save={version:7,seats};
  migrateSave(save);
  assert.equal(seats.a.account.encounterTransit.kind,'passenger');
  assert.equal(seats.b.account.encounterTransit.kind,'cargo');
  assert.equal(seats.b.account.encounterTransit.quantity,1);
  assert.equal(seats.c.account.encounterTransit,undefined);
  assert.equal(seats.d.account.encounterTransit,undefined);
  const first=structuredClone(save);
  migrateSave(save);
  assert.deepEqual(save,first);
});

test('rescue migration restores authored fees and preserves spent aid and pursuit',()=>{
  const account={encounterTransit:{eventId:'riftwatch-frontier-4',themeId:'sealed-research',originSystemId:'riftwatch',
    generation:0,intercepted:true,quantity:9,destination:{credits:999999}},
    encounterHistory:[{id:'help',systemId:'sol',text:'Relief',followup:{name:'Gale',usedOn:'raid',faction:'fake'}}]};
  const bad={encounterTransit:{themeId:'unknown'}};
  const carried=(amount,alternate)=>({encounterTransit:{...account.encounterTransit,destination:{amount},alternate:{amount:alternate}}});
  const fresh=carried(3,2),legacy=carried(2,1),invalid=carried(99,2);
  const save={version:7,seats:{a:{account},b:{account:bad},c:{account:fresh},d:{account:legacy},e:{account:invalid}}};
  migrateSave(save);
  for(const pilot of [fresh,legacy,invalid]){
    const {destination,alternate}=pilot.encounterTransit;
    assert.deepEqual([destination.amount,alternate.amount],pilot===fresh?[3,2]:[2,1]);
  }
  assert.equal(account.encounterTransit.quantity,1);
  assert.ok(account.encounterTransit.destination.credits<999999);
  assert.equal(account.encounterTransit.intercepted,true);
  assert.deepEqual(account.encounterHistory[0].followup,{name:'Gale',usedOn:'raid'});
  assert.equal(bad.encounterTransit,undefined);
  const before=JSON.stringify(save);migrateSave(save);assert.equal(JSON.stringify(save),before);
});

test('standing benefits survive migration without renewing a claim, expired pursuit or old hire',()=>{
  const account={hires:[{}, {captainTier:'veteran'}],hireSponsorshipDay:0,
    factionHonors:{earth:'defenseLaser_u',invalid:'bad'},bountyChecks:{standing:127},
    encounterHistory:Array.from({length:8},(_,i)=>({id:String(i),systemId:'sol',text:'Rescued'}))};
  const hunter={standingHunterFaction:'earth',standingHuntSeconds:39};
  const saved={version:7,seats:{a:{account}},worlds:{sol:{raiders:[hunter]}}};
  migrateSave(saved);
  assert.deepEqual(account.factionHonors,{earth:'defenseLaser_u'});
  assert.deepEqual(account.hires.map(c=>c.captainTier),['standard','veteran']);
  assert.equal(account.hireSponsorshipDay,0);
  assert.equal(account.bountyChecks.standing,127);
  assert.equal(hunter.standingHuntSeconds,39);
  assert.equal(account.encounterHistory.length,5);
  const before=structuredClone(saved);
  migrateSave(saved);assert.deepEqual(saved,before);
});

test('the longest gap between standing hunts survives a restart and damage does not',()=>{
  const seat=standing=>({account:{bountyChecks:{standing}}});
  const saved={version:7,seats:{a:seat(1500),b:seat(99999),c:seat(null)},worlds:{}};
  migrateSave(saved);
  assert.equal(saved.seats.a.account.bountyChecks.standing,1500);
  assert.equal(saved.seats.b.account.bountyChecks.standing,undefined);
  assert.equal(saved.seats.c.account.bountyChecks.standing,undefined);
});

test('chapter resets follow individual successful receipts and never refill on reopening',()=>{
  const won=missionId=>({missionId,outcome:'success'});
  const veteran={account:{missionReceipts:[won('ch1-chrysalis'),won('ch1-chrysalis'),won('ch5-objects-at-rest'),
    won('ch5-fall'),{...won('ch4-endgame'),policyVersion:2,worker:true},{...won('ch3-shadow-dancing'),outcome:'failure'},
    {...won('ch2-twilight'),policyVersion:2,worker:false},won('side-proxima'),null]}};
  const newcomer={account:{}};
  const saved={version:7,seats:{veteran,newcomer},worlds:{},gifts:{}};
  migrateSave(saved);
  assert.deepEqual(veteran.account.training.resetChapters,[5]);// chapters 1, 2 and 4 pay no reset
  assert.equal(veteran.account.training.resets,1);
  assert.equal(newcomer.account.training.resets??0,0);
  veteran.account.training.resets=0;
  migrateSave(saved);
  assert.equal(veteran.account.training.resets,0);
});

test('legacy NPCs have no fabricated track and valid reaction timing survives reopening',()=>{
  const track={id:'p1',tick:12,ready:16,sample:12,vx:1,vy:0,vz:-1};
  const traffic=[{}, {npcTrack:{...track,vy:null}}, {npcTrack:track}];
  const saved={version:7,worlds:{sol:{traffic}}};
  migrateSave(saved);migrateSave(saved);
  assert.deepEqual(traffic,[{},{},{npcTrack:track}]);
});

test('legacy deployed fighters regain only their own living bay and never refill a spent wing',()=>{
  const parent={id:'ship',hullId:'omega',fighterComplementLaunched:true};
  const fighter={id:'ship-complement-2',carrierId:'ship',hullId:'starfury',launchedComplement:true,hull:50,fighterComplementIndex:2};
  const lost={...fighter,id:'ship-complement-1',fighterComplementIndex:1,destroyed:true};
  const saved={version:7,worlds:{epsilon:{fleetWaves:[{members:[parent,lost,fighter]}]}}};
  migrateSave(saved);
  assert.deepEqual(parent.carrierDeck.slots,[{state:'lost'},{state:'flying',id:fighter.id}]);
  assert.equal(fighter.carrierSlot,1);
  assert.equal(lost.carrierSlot,undefined);
  const copy=structuredClone(saved);
  migrateSave(saved);
  assert.deepEqual(saved,copy);
});
import {migrateSave,migrateRegion,migrations,carrySanctuaryTender} from './save-migrations.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {initializeMissionSystem,advanceMissionSystem,missionSystemView,missionOrder} from '../../packages/sim/mission-system.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {legacyMissionDefinitions as preCanon} from '../../packages/sim/fixtures/mission-catalog-pre-canon.mjs';

test('legacy contact memory seeds personal confidence once without issuing a licence',()=>{
  const positive={trust:0,debt:0,flags:{},remembers:'+',seenYear:2259};
  const negative={trust:0,debt:0,flags:{},remembers:'-',seenYear:2259};
  const account={consequences:{version:1,contacts:{ha_rin:positive,vestara:negative}},missionLicenses:{narn:1}};
  const saved={version:7,seats:{'seat:contact':{account}}};
  migrateSave(saved);
  assert.equal(positive.confidence,24);
  assert.equal(negative.confidence,-24);
  assert.equal(positive.remembers,'+');
  assert.equal(negative.remembers,'-');
  assert.deepEqual(account.missionLicenses,{narn:1});
  assert.equal(saved.appliedMigrations.filter(id=>id==='2026-12-10-contact-relationships').length,1);
  const once=structuredClone(saved);
  migrateSave(saved);
  assert.deepEqual(saved,once);
});

test('mission exit evidence cannot be invented from old departures and position hold progress survives reload',()=>{
  const migrate=migrations.find(m=>m.id==='2026-12-12-mission-physical-progress').run;
  const outcomes={old:{departed:true},bad:{departed:true,exit:{kind:'carrier'}},live:{exit:{kind:'gate'}},ok:{departed:true,exit:{kind:'dock',target:'station'}}};
  const run={stage:'active',node:'hold',definitionSnapshot:{nodes:{hold:{objective:{type:'wait',position:[0,0,0],seconds:30}}}},groups:{wing:{outcomes}},holdSeconds:11};
  const graph={runs:[run,null,{holdSeconds:9}]};
  migrate(graph);
  assert.equal(run.holdSeconds,11);
  assert.deepEqual(outcomes,{old:{departed:true},bad:{departed:true},live:{},ok:{departed:true,exit:{kind:'dock',target:'station'}}});
  assert.equal(graph.runs[2].holdSeconds,undefined);
  const once=structuredClone(graph);migrate(graph);assert.deepEqual(graph,once);
  run.holdSeconds=Infinity;migrate(graph);assert.equal(run.holdSeconds,0);
});

test('migration ids are unique and every entry is well formed',()=>{
  const ids=migrations.map(m=>m.id);
  assert.equal(new Set(ids).size,ids.length);
  for(const m of migrations){
    assert.match(m.id,/^[a-z0-9-]+$/);assert.ok(m.description.length>10,m.id);
    assert.ok(['seat','world','graph','campaign'].includes(m.appliesTo),m.id);
    assert.equal(typeof m.run,'function');
    if(m.appliesTo==='graph')assert.equal(m.phase,'region',m.id+': a graph migration needs live entities');
  }
});

test('replay art migration preserves the ending and valid art without guessing legacy art',()=>{
  const legacy={missionId:'ch3-severed-dreams',status:'success',epilogue:'Open Hand is home.'};
  const revised={missionId:'ch3-severed-dreams',status:'failure',art:'failure:ward-lost'};
  const damaged={missionId:'ch3-severed-dreams',status:'failure',art:'missing-art'};
  const saved={version:7,missionGraph:{replayOutcomes:{legacy,revised,damaged}}};
  migrateSave(saved);
  assert.equal(saved.version,7);
  assert.equal(legacy.epilogue,'Open Hand is home.');
  assert.equal(Object.hasOwn(legacy,'art'),false);
  assert.equal(revised.art,'failure:ward-lost');
  assert.deepEqual(damaged,{missionId:'ch3-severed-dreams',status:'failure'});
});

test('an older damaged save is repaired, recorded once, and a second pass is a no-op (real repairs, hand-damaged seat)',()=>{
  const saved={version:7,worlds:{epsilon:{traffic:[{id:'t1',boardingState:'boarding',boardable:true}],ambientTraffic:[],raiders:[]}},
    seats:{a:{name:'A',loadoutId:'meridian-courier',x:null,y:5,z:1,hull:null,account:{credits:null,lastOrder:-4,attackedFactions:{narn:1},contractSide:'x',items:[]}}},gifts:{}};
  const errors=[];
  const ids=migrateSave(saved,{errors});
  assert.deepEqual(errors,[]);
  const seat=saved.seats.a;
  assert.equal(Object.hasOwn(seat,'x'),false,'non-finite position dropped');
  assert.equal(seat.account.credits,0);assert.equal(seat.account.lastOrder,0);
  assert.equal(Object.hasOwn(seat.account,'attackedFactions'),false);assert.equal(Object.hasOwn(seat.account,'contractSide'),false);
  assert.notEqual(saved.worlds.epsilon.traffic[0].boardingState,'boarding','boarding channel released');
  assert.equal(saved.appliedMigrations,ids);
  const before=JSON.stringify(saved);
  migrateSave(saved,{errors});
  assert.equal(JSON.stringify(saved),before);
});

test('a throwing target is skipped and reported; the other seats and the load survive',()=>{
  const good={name:'G',loadoutId:'meridian-courier',account:{credits:null}};
  const saved={version:7,worlds:{},seats:{bad:{name:'B',get account(){throw new Error('damaged');}},good},gifts:{}};
  const errors=[];
  assert.doesNotThrow(()=>migrateSave(saved,{errors}));
  assert.ok(errors.length>0);assert.equal(good.account.credits,0);
  assert.ok(!saved.appliedMigrations.includes('seat-sanitize-numbers'),'a failed migration is not recorded as applied');
});

test('region-phase migrations run with the mission catalog and tolerate a region without a graph',()=>{
  assert.deepEqual(migrateRegion(createRegion(),[]).length,migrations.filter(m=>m.phase==='region').length);
  const region=createRegion();region.missionGraph={runs:[{stage:'active',definitionId:'none',definitionSnapshot:{id:'none',version:1,nodes:{}}}]};
  assert.doesNotThrow(()=>migrateRegion(region,[]));
});

test('Endgame moves an existing version 7 testimony to the debrief and leaves the in-progress fight pinned',()=>{
  const saved=JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/v7-2026-12-06-endgame-pending-testimony.json',import.meta.url),'utf8'));
  const region=createRegion();
  region.missionGraph=saved.missionGraph;
  const run=region.missionGraph.runs.find(row=>row.definitionId==='ch4-endgame');
  const latest=missionDefinitions.find(row=>row.id===run.definitionId);
  assert.equal(run.node,'testimony');
  const history=structuredClone(run.history),members=structuredClone(run.members);
  const grid={...structuredClone(run),id:'mid-grid',node:'grid',elapsed:42,eventTimes:{'grid:order':6}};
  const finished={...structuredClone(run),id:'settled',stage:'success'};
  region.missionGraph.runs.push(grid,finished);
  region.missionGraph.flags['ch4.testimony']='sanitized';
  const battle=structuredClone(grid.definitionSnapshot.nodes.grid);
  migrateRegion(region,missionDefinitions);
  assert.equal(run.node,'marcus');
  assert.equal(run.definitionVersion,latest.version);
  assert.equal(run.definitionSnapshot.nodes.testimony,undefined);
  assert.deepEqual(run.definitionSnapshot.nodes.marcus,latest.nodes.marcus);
  assert.deepEqual(run.history.slice(0,-1),history);
  assert.deepEqual(run.members,members);
  assert.equal(grid.node,'grid');
  assert.equal(grid.elapsed,42);
  assert.deepEqual(grid.eventTimes,{'grid:order':6});
  assert.deepEqual(grid.definitionSnapshot.nodes.grid,battle);
  assert.equal(grid.definitionSnapshot.nodes.weeks.onSuccess,'marcus');
  assert.equal(finished.node,'testimony');
  assert.equal(finished.definitionVersion,5);
  assert.equal(region.missionGraph.flags['ch4.testimony'],'sanitized');
  const first=structuredClone(region.missionGraph);
  migrateRegion(region,missionDefinitions);
  assert.deepEqual(region.missionGraph,first);
});

test('an Endgame campaign saved during the original grid fight keeps its sector layout and charge progress',()=>{
  const saved=JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/v7-2026-12-07-endgame-old-grid.json',import.meta.url),'utf8'));
  assert.equal(saved.version,7);
  const region=createRegion();
  region.missionGraph=saved.missionGraph;
  const run=region.missionGraph.runs.find(row=>row.definitionId==='ch4-endgame');
  const snapshot=structuredClone(run.definitionSnapshot);
  const originalCharge=structuredClone(run.chargeBeams[0]);
  const elapsed=run.elapsed;
  assert.equal(run.node,'grid');
  assert.equal(run.definitionVersion,6);
  assert.equal(run.groups.grid.ids.length,6);
  assert.ok(elapsed>0);
  migrateRegion(region,missionDefinitions);
  assert.equal(run.node,'grid');
  assert.equal(run.elapsed,elapsed);
  assert.equal(run.definitionVersion,6);
  assert.deepEqual(run.definitionSnapshot,snapshot);
  assert.deepEqual(run.chargeBeams.map(({id,group,seconds,node})=>({id,group,seconds,node})),[originalCharge]);
  assert.equal(run.chargeBeams[0].startedAt,0);
  assert.equal(run.groups.grid.ids.length,6);
});

// A version bump used to switch a waypoint repair off without a sound.
test('every waypoint repair is reviewed for the mission version that ships',()=>{
  const elsewhere={'ch4-into-the-fire':'migrateCorianaApproach'};
  for(const id of waypointMissions){
    const latest=missionDefinitions.find(row=>row.id===id);
    if(!latest||elsewhere[id])continue;
    assert.ok(waypointReviewed(id,latest.version),`${id} is at version ${latest.version}: check its route in mission-waypoint-migration.mjs, then add the version`);
  }
});

// Tested against 5.1 as it was before its rebuild (2026-12-24): the pin a run of that time was saved with.
const tragedyBefore=()=>structuredClone(JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/telepaths-before-telepaths-run.json',import.meta.url),'utf8')).missionGraph.runs.find(row=>row.definitionId==='ch5-tragedy').definitionSnapshot);
test('Mokafa and Psi Corps upgrades preserve version 7 cargo and an active pursuit',()=>{
  const saved=JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/v7-2026-12-06-mokafa-before-food.json',import.meta.url),'utf8'));
  assert.equal(saved.version,7);
  const region=createRegion();
  region.missionGraph=saved.missionGraph;
  const run=region.missionGraph.runs.find(row=>row.definitionId==='ch5-tragedy');
  const latest=tragedyBefore(),catalog=missionDefinitions.map(row=>row.id===latest.id?latest:row);
  assert.equal(latest.version,21);
  assert.equal(run.node,'food');
  assert.equal(run.definitionVersion,12);
  // The rebuilt mission tells another story, so a run from before it keeps the one it was accepted with.
  const kept=structuredClone(region.missionGraph),keptRegion=createRegion();keptRegion.missionGraph=kept;
  const keptRun=kept.runs.find(row=>row.definitionId==='ch5-tragedy'),keptBefore=structuredClone(keptRun.definitionSnapshot);
  migrateRegion(keptRegion,missionDefinitions);
  assert.deepEqual(keptRun.definitionSnapshot,keptBefore);
  const history=structuredClone(run.history);
  const carrier=run.carrier;
  assert.ok(carrier);
  const transit={...structuredClone(run),id:'food-in-transit',node:'brown',cargo:{'brown-food':{carrier}}};
  const beforeTransit=structuredClone(transit);
  const chase={...structuredClone(run),id:'in-flight-pursuit',node:'chase',elapsed:27};
  const beforeChase=structuredClone(chase);
  region.missionGraph.runs.push(transit,chase);
  migrateRegion(region,catalog);
  assert.equal(run.node,'food');
  assert.equal(run.definitionVersion,latest.version);
  assert.equal(run.definitionSnapshot.nodes.food.onSuccess,'loaded');
  assert.deepEqual(run.definitionSnapshot.nodes.loaded,latest.nodes.loaded);
  assert.deepEqual(run.definitionSnapshot.nodes.brown,latest.nodes.brown);
  assert.deepEqual(run.definitionSnapshot.nodes.chase,latest.nodes.chase);
  assert.deepEqual(run.definitionSnapshot.nodes.stopped,latest.nodes.stopped);
  assert.deepEqual(run.history,history);
  assert.equal(transit.node,beforeTransit.node);
  assert.equal(transit.definitionVersion,latest.version);
  assert.deepEqual(transit.definitionSnapshot.nodes.brown,beforeTransit.definitionSnapshot.nodes.brown);
  assert.deepEqual(transit.definitionSnapshot.nodes.chase,latest.nodes.chase);
  assert.deepEqual(transit.definitionSnapshot.nodes.stopped,latest.nodes.stopped);
  // The flight and the chase can end in a lost ship: that scene must be in the upgraded run too.
  for(const upgraded of [run,transit])for(const id of ['run','chase'])for(const branch of upgraded.definitionSnapshot.nodes[id].failureBranches)
    assert.ok(upgraded.definitionSnapshot.nodes[branch.next],`${id} leads to ${branch.next}`);
  // The upgraded fork may offer new answers: every scene they lead to must be in the upgraded run too.
  for(const upgraded of [run,transit])for(const id of ['runaway','cadet'])for(const choice of upgraded.definitionSnapshot.nodes[id].choices){
    const next=upgraded.definitionSnapshot.nodes[choice.next];
    assert.ok(next,`${id}/${choice.id} leads to ${choice.next}`);
    if(next.onSuccess&&!['success','failure'].includes(next.onSuccess))assert.ok(upgraded.definitionSnapshot.nodes[next.onSuccess],`${choice.next} leads to ${next.onSuccess}`);
  }
  assert.deepEqual(transit.cargo,beforeTransit.cargo);
  assert.equal(transit.carrier,carrier);
  assert.equal(chase.definitionVersion,beforeChase.definitionVersion);
  assert.deepEqual(chase.definitionSnapshot,beforeChase.definitionSnapshot);
  assert.equal(chase.elapsed,beforeChase.elapsed);
  const first=structuredClone(region.missionGraph);
  migrateRegion(region,catalog);
  assert.deepEqual(region.missionGraph,first);
});

// Historical migrations are tested against the actual v38 pin rather than a
// future catalog whose encounter nodes may contain unrelated new behavior.
function sanctuaryPin(name,version){
  const saved=JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/'+name,import.meta.url),'utf8'));
  const run=saved.missionGraph.runs.find(row=>row.definitionId==='ch2-twilight');
  assert.equal(run?.definitionVersion,version);
  assert.equal(run?.definitionSnapshot?.version,version);
  return structuredClone(run.definitionSnapshot);
}
const sanctuaryV38=()=>sanctuaryPin('v7-2026-12-08-pre-blockade-sanctuary-arrival-charge.json',38);
const sanctuaryV39=()=>sanctuaryPin('v7-2026-12-08-fighting-blockade-sanctuary-arrival-charge.json',39);
const sanctuaryV40=()=>sanctuaryPin('v7-2026-12-08-narn-customs-pursuit.json',40);
function withSanctuary(definition){return missionDefinitions.map(row=>row.id===definition.id?definition:row);}

test('Sanctuary updates only compatible runs saved before the warship arrived',()=>{
  const latest=sanctuaryV38(),catalog=withSanctuary(latest);
  const legacy=structuredClone(latest);
  legacy.version=33;
  delete legacy.nodes.run.objective.pursueOnActivation;
  legacy.nodes.sanctuaryBattle.enter.find(effect=>effect.group==='narn-cruiser').route.speed=55;
  legacy.nodes.sanctuaryBattle.events=[];
  const before={id:'before',stage:'active',definitionId:legacy.id,definitionVersion:33,definitionSnapshot:legacy,
    node:'sanctuaryBattle',groups:{},receipts:[],history:[{choice:'refuse'}],flightElapsed:19};
  const during={...structuredClone(before),id:'during',receipts:['during:sanctuaryBattle:event:warship']};
  const beforeShared={...structuredClone(before),id:'shared',definitionVersion:34};
  beforeShared.definitionSnapshot.version=34;
  const finished={...structuredClone(before),id:'finished',stage:'success'};
  const region=createRegion();
  region.missionGraph={runs:[before,beforeShared,during,finished]};
  migrateRegion(region,catalog);
  assert.equal(before.definitionVersion,latest.version);
  assert.equal(beforeShared.definitionVersion,latest.version);
  const expectedBattle=structuredClone(latest.nodes.sanctuaryBattle);
  expectedBattle.enter.find(effect=>effect.group==='narn-cruiser').route.speed=55;
  assert.deepEqual(before.definitionSnapshot.nodes.sanctuaryBattle,expectedBattle);
  assert.deepEqual(before.definitionSnapshot.nodes.run,legacy.nodes.run);
  assert.deepEqual(before.history,[{choice:'refuse'}]);
  assert.equal(before.flightElapsed,19);
  for(const run of [during,finished])assert.equal(run.definitionSnapshot.version,33);
  const migrated=structuredClone(region.missionGraph);
  migrateRegion(region,catalog);
  assert.deepEqual(region.missionGraph,migrated);
});

test('pending Sanctuary arrivals gain the live parley while a warship already in play keeps its script',()=>{
  const latest=sanctuaryV38(),catalog=withSanctuary(latest);
  const snapshot=structuredClone(latest);
  snapshot.version=36;
  const oldDemand=snapshot.nodes.sanctuaryBattle.events.find(event=>event.id==='vettari');
  oldDemand.trigger={kind:'elapsed'};
  oldDemand.hail={...oldDemand.hail,logOnly:true};
  const pending={id:'pending',stage:'active',definitionId:snapshot.id,definitionVersion:snapshot.version,definitionSnapshot:snapshot,
    node:'sanctuaryBattle',groups:{},receipts:[],history:[{choice:'refuse'}],flightElapsed:20};
  const underway={...structuredClone(pending),id:'underway',receipts:['underway:sanctuaryBattle:event:warship-entry']};
  const region=createRegion();
  region.missionGraph={runs:[pending,underway]};
  migrateRegion(region,catalog);
  assert.equal(pending.definitionVersion,latest.version);
  assert.deepEqual(pending.definitionSnapshot.nodes.sanctuaryBattle.events,latest.nodes.sanctuaryBattle.events);
  assert.deepEqual(pending.definitionSnapshot.nodes.sanctuaryBattle.enter,snapshot.nodes.sanctuaryBattle.enter);
  assert.deepEqual(pending.history,[{choice:'refuse'}]);
  assert.equal(pending.flightElapsed,20);
  assert.deepEqual(underway.definitionSnapshot,snapshot);
  const migrated=structuredClone(region.missionGraph);
  migrateRegion(region,catalog);
  assert.deepEqual(region.missionGraph,migrated);
});

test('Sanctuary blockade updates only compatible pre-battle pins and preserves active battles',()=>{
  const old=sanctuaryV38(),latest=sanctuaryV39(),catalog=withSanctuary(latest);
  assert.equal(latest.version,39);
  const make=(id,version=38)=>{
    const snapshot=structuredClone(old);snapshot.version=version;
    return {id,stage:'active',definitionId:old.id,definitionVersion:version,definitionSnapshot:snapshot,
      node:'sanctuaryDock',groups:{},receipts:[],history:[{choice:'refuse'}],flightElapsed:19,elapsed:7};
  };
  const compatible=[33,34,35,36,37,38].map(version=>make('before-'+version,version));
  for(const node of ['crates','narnApproach','surrender','declared','run','clinic','seized','homeward']){
    const run=make('before-node-'+node);run.node=node;compatible.push(run);
  }
  const battlefield={...make('battlefield'),node:'sanctuaryBattle'};
  const spawned=make('spawned');spawned.groups={'centauri-warship':{ids:['warship']}};
  const scouts=make('scouts');scouts.groups={'centauri-scouts':{ids:['scout']}};
  const receipt=make('receipt');receipt.receipts=['receipt:sanctuaryBattle:event:warship-entry'];
  const oldReceipt=make('old-receipt');oldReceipt.receipts=['old-receipt:sanctuaryBattle:event:warship'];
  const completed={...make('completed'),stage:'success'};
  const unsupported=make('unsupported',32);
  const inconsistent=make('inconsistent',38);inconsistent.definitionVersion=37;
  const preserved=[battlefield,spawned,scouts,receipt,oldReceipt,completed,unsupported,inconsistent];
  const oldPreserved=structuredClone(preserved),originals=structuredClone(compatible);
  const region=createRegion();region.missionGraph={runs:[...compatible,...preserved]};
  migrateRegion(region,catalog);
  for(let i=0;i<compatible.length;i++){
    const run=compatible[i],before=originals[i];
    assert.equal(run.definitionVersion,39,run.id);
    assert.equal(run.definitionSnapshot.version,39,run.id);
    assert.deepEqual(run.definitionSnapshot.nodes.sanctuaryBattle,latest.nodes.sanctuaryBattle,run.id);
    const expected=structuredClone(before.definitionSnapshot);
    expected.version=39;expected.nodes.sanctuaryBattle=structuredClone(latest.nodes.sanctuaryBattle);
    assert.deepEqual(run.definitionSnapshot,expected,run.id+': all other pinned content kept');
    assert.equal(run.node,before.node);assert.deepEqual(run.groups,before.groups);
    assert.deepEqual(run.receipts,before.receipts);assert.deepEqual(run.history,before.history);
    assert.equal(run.flightElapsed,before.flightElapsed);assert.equal(run.elapsed,before.elapsed);
  }
  for(let i=0;i<preserved.length;i++){
    const run=preserved[i],before=oldPreserved[i];
    assert.equal(run.definitionVersion,before.definitionVersion,run.id);
    assert.deepEqual(run.definitionSnapshot,before.definitionSnapshot,run.id+': pinned definition kept');
    assert.equal(run.node,before.node);assert.deepEqual(run.groups,before.groups);
    assert.deepEqual(run.receipts,before.receipts);assert.deepEqual(run.history,before.history);
    assert.equal(run.flightElapsed,before.flightElapsed);assert.equal(run.elapsed,before.elapsed);
  }
  const first=structuredClone(region.missionGraph);
  migrateRegion(region,catalog);
  assert.deepEqual(region.missionGraph,first);
});

test('Narn customs updates before the choice, preserving deployed checkpoints and older Sanctuary upgrades',()=>{
  const old=sanctuaryV39(),latest=sanctuaryV40(),catalog=withSanctuary(latest);
  assert.equal(latest.version,40);
  const make=(id,node,definitionSnapshot=old)=>({id,node,stage:'active',definitionId:old.id,
    definitionVersion:definitionSnapshot.version,definitionSnapshot:structuredClone(definitionSnapshot),groups:{},
    receipts:[],history:[{node:'crates'}],elapsed:5});
  const pending=make('pending','surrender'),earlier=make('earlier','narnApproach',sanctuaryV38());
  const underway=make('underway','run'),declared=make('declared','declared');
  const spawned=make('spawned','surrender');spawned.groups.customs={ids:['inspector']};
  const fighting=make('fighting','sanctuaryBattle');
  const region=createRegion();region.missionGraph={runs:[pending,earlier,underway,declared,spawned,fighting]};
  migrateRegion(region,catalog);
  for(const run of [pending,earlier]){
    assert.equal(run.definitionVersion,40);
    assert.equal(run.definitionSnapshot.version,40);
    assert.deepEqual(run.definitionSnapshot.nodes.run,latest.nodes.run);
    assert.deepEqual(run.definitionSnapshot.nodes.surrender,latest.nodes.surrender);
    assert.deepEqual(run.definitionSnapshot.nodes.sanctuaryBattle,latest.nodes.sanctuaryBattle);
    assert.deepEqual(run.history,[{node:'crates'}]);assert.equal(run.elapsed,5);
  }
  for(const run of [underway,declared,spawned]){
    assert.equal(run.definitionVersion,40);
    assert.deepEqual(run.definitionSnapshot,{...old,version:40,nodes:{...old.nodes,sanctuaryBattle:latest.nodes.sanctuaryBattle}});
  }
  assert.equal(fighting.definitionVersion,39);
  assert.deepEqual(fighting.definitionSnapshot,old);
  const first=structuredClone(region.missionGraph);
  migrateRegion(region,catalog);
  assert.deepEqual(region.missionGraph,first);
});

test('Sanctuary strike upgrades compatible older pins before deployment and preserves live battles',()=>{
  const latest=missionDefinitions.find(row=>row.id==='ch2-twilight');
  const make=(id,node,snapshot=sanctuaryV40())=>({id,node,stage:'active',definitionId:latest.id,definitionVersion:snapshot.version,
    definitionSnapshot:structuredClone(snapshot),groups:{},receipts:[],history:[{node:'crates'}],elapsed:5});
  const early=make('early','surrender',sanctuaryV39()),older=make('older','crates',sanctuaryV38());
  const pending=make('pending','sanctuaryDock'),underway=make('underway','run',sanctuaryV39());
  const customs=make('customs','surrender',sanctuaryV39());customs.groups.customs={ids:['inspector']};
  const deployed=make('deployed','sanctuaryDock');deployed.groups['centauri-warship']={ids:['warship']};
  const receipt=make('receipt','sanctuaryDock');receipt.receipts=['receipt:sanctuaryBattle:event:warship-entry'];
  const fighting=make('fighting','sanctuaryBattle'),finished={...make('finished','sanctuaryDock'),stage:'success'};
  const inconsistent=make('inconsistent','sanctuaryDock');inconsistent.definitionVersion=39;
  const kept=[deployed,receipt,fighting,finished,inconsistent],before=structuredClone(kept),region=createRegion();
  region.missionGraph={runs:[early,older,pending,underway,customs,...kept]};
  migrateRegion(region,missionDefinitions);
  for(const run of [early,older,pending,underway,customs]){
    assert.equal(run.definitionVersion,41,run.id);assert.equal(run.definitionSnapshot.version,41,run.id);
    assert.deepEqual(run.definitionSnapshot.nodes.sanctuaryBattle,latest.nodes.sanctuaryBattle,run.id);
    // Missing the window with the cruiser still alive must lead all the way
    // to a debrief even when the original pin predates both failure nodes.
    const nodes=run.definitionSnapshot.nodes;
    assert.equal(nodes.sanctuaryBattle.failureBranches[0].next,'cruiserStranded');
    assert.equal(nodes.cruiserStranded.choices[0].next,'night');
    assert.ok(nodes.night.branches.some(branch=>branch.next==='fallLost'));
    assert.equal(nodes.fallLost.choices[0].next,'failure');
    assert.deepEqual(run.history,[{node:'crates'}]);assert.equal(run.elapsed,5);
  }
  for(const run of [early,older]){assert.deepEqual(run.definitionSnapshot.nodes.run,latest.nodes.run);assert.deepEqual(run.definitionSnapshot.nodes.surrender,latest.nodes.surrender);}
  for(const run of [underway,customs])assert.deepEqual(run.definitionSnapshot.nodes.run,sanctuaryV39().nodes.run);
  for(let i=0;i<kept.length;i++){
    assert.equal(kept[i].definitionVersion,before[i].definitionVersion);
    assert.deepEqual(kept[i].definitionSnapshot,before[i].definitionSnapshot);
    assert.deepEqual(kept[i].groups,before[i].groups);assert.deepEqual(kept[i].receipts,before[i].receipts);
    assert.deepEqual(kept[i].history,before[i].history);assert.equal(kept[i].elapsed,before[i].elapsed);
  }
  const once=structuredClone(region.missionGraph);migrateRegion(region,missionDefinitions);assert.deepEqual(region.missionGraph,once);
});

test('a version 7 Shadow Dancing run on the Tau Ceti beacon targets Sector 83 after load',()=>{
  const saved=JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/v7-2026-12-06-shadow-dancing-old-waypoint.json',import.meta.url),'utf8'));
  const region=createRegion();
  region.missionGraph=saved.missionGraph;
  const run=region.missionGraph.runs.find(row=>row.definitionId==='ch3-shadow-dancing');
  assert.equal(run.node,'vleg');
  const history=structuredClone(run.history);
  const members=structuredClone(run.members);
  const midBattle={...structuredClone(run),id:'mid-battle',node:'formation'};
  region.missionGraph.runs.push(midBattle);
  migrateRegion(region,missionDefinitions);
  assert.equal(run.node,'vmuster');
  assert.equal(run.definitionSnapshot.nodes.vmuster.enterOnArrival,'silent_spire');
  assert.equal(run.clockStart,undefined);
  assert.equal(run.elapsed,0);
  assert.deepEqual(run.history.slice(0,-1),history);
  assert.deepEqual(run.members,members);
  assert.equal(midBattle.definitionVersion,39);
  assert.equal(midBattle.definitionSnapshot.nodes.formation.objective.type,'wait');
  const first=structuredClone(region.missionGraph);
  migrateRegion(region,missionDefinitions);
  assert.deepEqual(region.missionGraph,first);
});

test('a v7 Coriana approach migrates once, while a spawned escort keeps its old orders',()=>{
  const saved=JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/v7-2026-12-06-coriana-old-approach.json',import.meta.url),'utf8'));
  assert.equal(saved.version,7);
  const graph=saved.missionGraph,run=graph.runs.find(row=>row.definitionId==='ch4-into-the-fire');
  const region=createRegion();
  region.missionGraph=graph;
  assert.equal(run.definitionVersion,18);
  const activeBattle={...structuredClone(run),id:'already-spawned',groups:{liners:{ids:['liner']}}};
  graph.runs.push(activeBattle);
  const history=structuredClone(run.history),beforeBattle=structuredClone(activeBattle);
  migrateRegion(region,missionDefinitions);
  assert.equal(run.node,'lift');
  assert.equal(run.definitionVersion,missionDefinitions.find(definition=>definition.id==='ch4-into-the-fire').version);
  assert.equal(run.definitionSnapshot.nodes.lift.onSuccess,'lastOrderN');
  assert.deepEqual(run.definitionSnapshot.nodes.screen.objective,missionDefinitions.find(definition=>definition.id==='ch4-into-the-fire').nodes.screen.objective);
  assert.deepEqual(run.history,history);
  assert.deepEqual(activeBattle.definitionSnapshot,beforeBattle.definitionSnapshot);
  assert.deepEqual(activeBattle.groups,beforeBattle.groups);
  const first=structuredClone(graph);
  migrateRegion(region,missionDefinitions);
  assert.deepEqual(graph,first);
  // The moved run meets the fleet at the rendezvous: the step spawns it when a pilot arrives.
  graph.runs=[run];const world=region.get('coriana');addPilot(world,'moved','Moved');const pilot=world.pilots.get('moved');
  Object.assign(pilot,{legalId:run.members[0].id,docked:false,portId:undefined,x:9000,y:0,z:9000});(region.missionOnline??=new Set()).add(pilot.legalId);
  advanceMissionSystem(region,1/30,missionDefinitions);
  assert.ok(world.traffic.some(ship=>ship.missionRun===run.id&&ship.name==='White Star 2'),'White Star 2 is there');
});

test('removed checkpoints keep the selected Narn picket and the retired Endgame wreck',()=>{
  const before=(id,version,node)=>({id,stage:'active',node,definitionId:id,definitionVersion:version,definitionSnapshot:{id,version,nodes:{[node]:{objective:{type:'travel'}}}}});
  const crate={commodity:'clinic-medicine',carrier:'seat'};
  const narn={...before('ch4-long-night',11,'approach'),cargo:{'clinic-medicine':crate}};
  const hulk={ids:['original-wreck'],systemId:'meridian_spur'};
  const retired={...before('side-endgame',9,'lane'),groups:{hulk}};
  const region=createRegion();
  region.missionGraph={flags:{'secret.ch2.deserterSpared':true,'ch2.lane':'warLane'},runs:[narn,retired]};
  migrateRegion(region,missionDefinitions);
  assert.equal(narn.node,'picketFiled');
  assert.equal(narn.cargo['clinic-medicine'],crate);
  assert.equal(retired.node,'records');
  assert.equal(retired.groups.hulk,hulk);
  assert.equal(retired.definitionSnapshot.retired,true);
});

test('an old relief run on the way home from Narn is sent to Babylon 5, where the families land',()=>{
  const id='ch2-coming-of-shadows',run={id:'relief',stage:'active',node:'posted',definitionId:id,definitionVersion:17,
    definitionSnapshot:{id,version:17,nodes:{posted:{objective:{type:'travel'}}}},history:[{node:'lane'}]};
  const region=createRegion();region.missionGraph={flags:{'ch2.lane':'posted'},runs:[run]};
  migrateRegion(region,missionDefinitions);
  const {nodes}=run.definitionSnapshot,goal=nodes.reception.objective;
  assert.equal(run.node,'reception');assert.deepEqual([goal.systemId,goal.portId],['epsilon','station']);
  assert.equal(nodes.thanks.at.systemId,'epsilon','the closing scene opens where the pilot lands');
});

test('Ventari saves at Kel’Rosh acquire the warning setup without repeating the briefing',()=>{
  const latest=missionDefinitions.find(definition=>definition.id==='ch4-apotheosis');
  const legacy=structuredClone(latest);
  legacy.version=11;
  legacy.nodes.decideV.text='Kel’Rosh weighs the ore.';
  const run={id:'ventari',stage:'active',definitionId:legacy.id,definitionVersion:legacy.version,definitionSnapshot:legacy,
    node:'decideV',history:[{choice:'go'}],receipts:['ventari:orderV:choice:go:0']};
  const region=createRegion();
  region.missionGraph={runs:[run]};
  migrateRegion(region,missionDefinitions);
  assert.equal(run.node,'decideV');
  assert.match(run.definitionSnapshot.nodes.decideV.text,/Everyone else is still reporting for shift\./);
  assert.deepEqual(run.history,[{choice:'go'}]);
  assert.deepEqual(run.receipts,['ventari:orderV:choice:go:0']);
});

test('a save from before chapters 4 and 5 keeps its progress: a retired mission in progress, retired ids in the lists, and the next chapter still opens',()=>{
  // The old Giants/Witness/Peace missions are gone from the catalog. A run in progress keeps its pinned definitionSnapshot, and a save that
  // finished them lists their ids as resolved; neither may crash a tick or strand the pilot.
  const giants=preCanon.find(item=>item.id==='campaign-giants'),region=createRegion(),world=region.get(giants.contact.systemId);
  addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');pilot.legalId='seat-0';Object.assign(pilot,{docked:true,portId:giants.contact.portId,x:0,y:0,z:0,speed:0});
  region.missionOnline=new Set(['seat-0']);
  const state=initializeMissionSystem(region,preCanon);state.year=2261;state.resolved=giants.requirements.resolved.slice();state.completed=state.resolved.slice();
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:giants.id,offerRevision:state.worldRevision},preCanon),state.notice);
  // The stored graph goes through JSON as it does in a save file; on load the live catalog (without the old mission) runs it.
  region.missionGraph=JSON.parse(JSON.stringify(region.missionGraph));
  assert.doesNotThrow(()=>migrateRegion(region,missionDefinitions));
  assert.doesNotThrow(()=>{for(let i=0;i<300;i++)advanceMissionSystem(region,.1,missionDefinitions);});
  assert.equal(region.missionGraph.runs.at(-1).stage,'active','the pinned run of the retired mission is neither dropped nor failed');
  assert.equal(region.missionGraph.runs.at(-1).definitionId,'campaign-giants');
  assert.doesNotThrow(()=>missionSystemView(region,pilot,missionDefinitions));
  // Lists: a save past the old finale.
  const done=createRegion();done.missionGraph=initializeMissionSystem(done,missionDefinitions);
  const late=done.missionGraph;late.year=2262;late.resolved=['ch3-shadow-dancing','campaign-giants','campaign-witness','campaign-peace','telepath-home','culture-remembrance'];
  migrateRegion(done,missionDefinitions);
  for(const id of ['ch4-apotheosis','ch4-long-night','ch4-into-the-fire','ch5-tragedy','ch5-movements'])assert.ok(late.resolved.includes(id),id+' counts as done for a save that finished the old finale');
  assert.ok(late.resolved.includes('campaign-peace'),'the old ids stay in the list');
  const before=JSON.stringify(late.resolved);migrateRegion(done,missionDefinitions);assert.equal(JSON.stringify(late.resolved),before,'a second pass changes nothing');
  assert.doesNotThrow(()=>{for(let i=0;i<300;i++)advanceMissionSystem(done,.1,missionDefinitions);});
  const owner=addPilot(done.get('epsilon'),'q','Q');const q=done.get('epsilon').pilots.get('q');Object.assign(q,{docked:true,portId:'station'});
  const view=missionSystemView(done,q,missionDefinitions);
  assert.ok([...(view.offers??[]),...(view.leads??[])].some(row=>row.id==='ch5-fall'),'the last chapter is reachable (5.6, which now holds the old Objects at Rest as its coda)');
  assert.ok(![...(view.offers??[]),...(view.leads??[])].some(row=>['ch5-veil','ch5-ragged-edge','ch5-no-answer'].includes(row.id)&&row.eligible),'5.2 to 5.4 stay closed for a save already past 5.5');
  // 2262 saves that finished only Giants, or the old finale Into the Fire, before 4.4 Endgame became the finale: 5.1 opens (no soft-lock).
  for(const finished of [['campaign-giants'],['ch4-into-the-fire','ch4-apotheosis','ch4-long-night']]){
    const mid=createRegion();mid.missionGraph=initializeMissionSystem(mid,missionDefinitions);
    Object.assign(mid.missionGraph,{year:2262,resolved:['ch3-shadow-dancing',...finished]});
    migrateRegion(mid,missionDefinitions);
    for(const id of ['side-proxima','ch4-darkness-light','ch4-endgame'])assert.ok(mid.missionGraph.resolved.includes(id),id+' counts as done after '+finished[0]);
    mid.get('epsilon');addPilot(mid.get('epsilon'),'m','M');const m=mid.get('epsilon').pilots.get('m');Object.assign(m,{docked:true,portId:'station'});
    const rows=missionSystemView(mid,m,missionDefinitions);
    assert.ok([...(rows.offers??[]),...(rows.leads??[])].some(row=>row.id==='ch5-tragedy'),'5.1 is offered after '+finished[0]);
  }
  // A save still in 2261 plays chapter 4 itself: nothing is marked.
  const early=createRegion();early.missionGraph=initializeMissionSystem(early,missionDefinitions);
  Object.assign(early.missionGraph,{year:2261,resolved:['ch3-shadow-dancing','campaign-giants']});
  migrateRegion(early,missionDefinitions);
  assert.ok(!early.missionGraph.resolved.includes('ch4-apotheosis'),'a 2261 save keeps chapter 4 to play');
});

test('naming pass: an old save keeps its ids and takes the new port names, objective labels follow, and a second pass changes nothing',async()=>{
  const {readFileSync}=await import('node:fs');
  const saved=JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/v7-2026-12-fresh-docked.json',import.meta.url),'utf8'));
  const world=saved.worlds.vesari_gate;
  assert.ok(world.sites.some(site=>site.name.startsWith('Vesari Customs Arcade')),'the old corpus file still carries the old name');
  const before=world.sites.map(site=>site.id);
  const errors=[];
  migrateSave(saved,{errors});
  assert.deepEqual(errors,[]);
  assert.deepEqual(world.sites.map(site=>site.id),before,'ids never change');
  const port=world.sites.find(site=>site.id==='vesari_gate-port');
  assert.match(port.name,/^Vesari Customs House · /);
  assert.ok(!/Customs Arcade/.test(JSON.stringify(world.objective)),'the objective label follows the new port name');
  const once=JSON.stringify(saved.worlds);
  migrateSave(saved,{errors});
  assert.equal(JSON.stringify(saved.worlds),once);
});

test('a save that finished the old 2.3 keeps the cruiser outcome chapter 3 reads, and a second pass changes nothing',()=>{
  const safe={flags:{'ch2.sanctuaryTender':'safe'}},lost={flags:{'ch2.sanctuaryTender':'lost'}},fresh={flags:{'ch2.sanctuaryTender':'safe','ch2.sanctuaryCruiser':'lost'}};
  for(const graph of [safe,lost,fresh,{flags:{}},{},null])carrySanctuaryTender(graph);
  assert.equal(safe.flags['ch2.sanctuaryCruiser'],'escaped');
  assert.equal(lost.flags['ch2.sanctuaryCruiser'],'lost');
  assert.equal(fresh.flags['ch2.sanctuaryCruiser'],'lost','a value the new 2.3 set is never overwritten');
  const before=JSON.stringify(safe);carrySanctuaryTender(safe);assert.equal(JSON.stringify(safe),before);
  const region=createRegion();region.missionGraph=initializeMissionSystem(region,missionDefinitions);region.missionGraph.flags['ch2.sanctuaryTender']='safe';
  migrateRegion(region,missionDefinitions);
  assert.equal(region.missionGraph.flags['ch2.sanctuaryCruiser'],'escaped','it runs on load with the region-phase migrations');
});

// Primus merged into the Octurion (owner 2026-12-04). Real stored shapes: a hurt Primus in a traffic fleet wave and in the raider list,
// and a pinned 2.3 run whose stored definition still spawns a primus warship.
test('a stored Primus becomes an Octurion with its health fractions, pinned 2.3 definitions follow, and a second pass changes nothing',()=>{
  const old=(id,hull,armor,shield)=>({id,hullId:'primus',name:'Centauri Primus battlecruiser',kind:'escort',maxHull:620,hull,maxArmor:295,armor,maxShield:360,shield,fleetFaction:'centauri',npcSecondaryAmmo:2});
  const twilight=JSON.parse(JSON.stringify(missionDefinitions.find(definition=>definition.id==='ch2-twilight')));
  const warship=twilight.nodes.sanctuaryBattle.events.find(item=>item.id==='warship-entry').effects[0].ships[0];
  assert.equal(warship.hullId,'octurion','the shipped 2.3 already spawns the Octurion');
  warship.hullId='primus';// a run pinned before the merge
  const saved={version:7,worlds:{centauri_prime:{traffic:[],ambientTraffic:[],raiders:[old('raid-1',31,295,0)],
      fleetWaves:[{id:'w1',faction:'centauri',members:[old('m1',310,147.5,360),{id:'m2',hullId:'vorchan',maxHull:221,hull:221}]}]}},
    seats:{},gifts:{},missionGraph:{year:2259,resolved:[],flags:{},runs:[{id:'run-1',definitionId:'ch2-twilight',stage:'active',definitionSnapshot:twilight}]}};
  const errors=[];
  migrateSave(saved,{errors});
  assert.deepEqual(errors,[]);
  assert.ok(saved.appliedMigrations.includes('2026-12-04-primus-merged-into-octurion'));
  const fit=fleetFits.octurion,wave=saved.worlds.centauri_prime.fleetWaves[0].members;
  assert.equal(wave[0].hullId,'octurion');assert.equal(wave[0].name,'Centauri '+fit.name);
  assert.equal(wave[0].maxHull,fit.hull);assert.equal(wave[0].maxArmor,fit.armor);assert.equal(wave[0].maxShield,fit.shield);
  assert.ok(Math.abs(wave[0].hull/wave[0].maxHull-.5)<.01,'half hull stays half hull');
  assert.ok(Math.abs(wave[0].armor/wave[0].maxArmor-.5)<.01);assert.equal(wave[0].shield,fit.shield);
  assert.equal(saved.worlds.centauri_prime.raiders[0].hullId,'octurion');
  assert.ok(Math.abs(saved.worlds.centauri_prime.raiders[0].hull/fit.hull-.05)<.01);
  assert.equal(wave[1].hullId,'vorchan');assert.equal(wave[1].maxHull,221,'other hulls are untouched');
  const pinned=saved.missionGraph.runs[0].definitionSnapshot.nodes.sanctuaryBattle.events.find(item=>item.id==='warship-entry').effects[0].ships[0];
  assert.equal(pinned.hullId,'octurion');
  assert.ok(!/"hullId":"primus"/.test(JSON.stringify(saved)),'no primus hull id remains');
  const text=JSON.stringify(saved);
  for(const world of Object.values(saved.worlds))for(const ship of [...world.raiders,...world.fleetWaves.flatMap(item=>item.members)].filter(item=>item.hullId==='octurion'))
    for(const field of ['maxHull','hull','maxArmor','armor','maxShield','shield'])assert.ok(Number.isFinite(ship[field]),field);
  migrateSave(saved,{errors});
  assert.equal(JSON.stringify(saved),text.replace(/"appliedMigrations":\[[^\]]*\]/,'"appliedMigrations":'+JSON.stringify(saved.appliedMigrations)),'a second pass changes nothing');
  // The safety net: a stored spawn spec that skipped the migration still spawns and is the current hull.
  assert.equal(currentHullId('primus'),'octurion');assert.equal(currentHullId('vorchan'),'vorchan');assert.equal(currentHullId('toString'),'toString');
});

test('a pilot at the Narn council in orbit finishes there on the scene he was in, and finds the new landing pad on the planet',()=>{
  const saved=JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/council-before-narn-council.json',import.meta.url),'utf8'));
  const narn=saved.worlds.narn,sites=()=>narn.sites.map(site=>site.id),before=sites();
  assert.ok(!before.includes('narn-surface'));
  // A save that already ran the palace court's migration gets the pad all the same.
  const {run}=migrations.find(entry=>entry.id==='2026-12-25-narn-landing-site');
  run(narn,{systemId:'narn'});const once=structuredClone(narn);run(narn,{systemId:'narn'});
  assert.deepEqual(narn,once,'a second pass changes nothing');
  assert.deepEqual(sites().filter(id=>id!=='narn-surface'),before);assert.equal(sites().find(id=>before.includes(id)&&id.startsWith('narn-')),'narn-port');
  const job=saved.missionGraph.runs.at(-1);
  assert.equal(job.node,'councilEnd');
  assert.deepEqual(job.definitionSnapshot.nodes.councilEnd.at,{systemId:'narn',portId:'narn-port'});
  // The stored definition is the one that is played, with its own berth.
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,4));
  const world=region.get('narn'),berth=world.sites.find(site=>site.id==='narn-port');
  addPilot(world,'keeper','Keeper');const pilot=world.pilots.get('keeper');
  Object.assign(pilot,{legalId:job.members[0].id,docked:true,portId:'narn-port',x:berth.x,y:berth.y,z:berth.z,speed:0});
  region.missionOnline=new Set([pilot.legalId]);region.missionGraph=saved.missionGraph;initializeMissionSystem(region,missionDefinitions);
  const active=region.missionGraph.runs.find(row=>row.id===job.id);
  assert.ok(missionOrder(region,pilot,{action:'choose',choiceId:'done',runId:active.id,runRevision:active.revision},missionDefinitions),region.missionGraph.notice);
  advanceMissionSystem(region,.5,missionDefinitions);
  assert.equal(active.stage,'success');
});

test('word told to Emil Dunn is remembered as told to Colm Ridley, and nothing else moves',()=>{
  const {run}=migrations.find(entry=>entry.id==='2026-12-23-relay-technician');
  const seat={account:{word:{held:{'night-repairs':{at:2259,settled:true,told:'Emil Dunn'},other:{at:2259,told:'Va’Leth'},damaged:7}}}};
  run(seat);run(seat);
  assert.deepEqual(seat.account.word.held,{'night-repairs':{at:2259,settled:true,told:'Colm Ridley'},other:{at:2259,told:'Va’Leth'},damaged:7});
  run({});run({account:{}});run({account:{word:null}});
});

test('whatever was told to Mina Vale is remembered as told to Bridie Cobb, and nothing else moves',()=>{
  const {run}=migrations.find(entry=>entry.id==='2026-12-25-mokafa-storekeeper');
  const seat={account:{word:{held:{'burial-cloth':{at:2259,told:'Mina Vale'},other:{at:2259,told:'Morden'},damaged:7},threads:{'missing-ships:1':'Mina Vale'},
    cases:{'word-for-mars':{to:'Mina Vale',missedTo:['Oren Pike','Mina Vale']},damaged:null}}}};
  run(seat);run(seat);
  assert.deepEqual(seat.account.word,{held:{'burial-cloth':{at:2259,told:'Bridie Cobb'},other:{at:2259,told:'Morden'},damaged:7},threads:{'missing-ships:1':'Bridie Cobb'},
    cases:{'word-for-mars':{to:'Bridie Cobb',missedTo:['Oren Pike','Bridie Cobb']},damaged:null}});
  run({});run({account:{}});run({account:{word:null}});
});

test('Thentus frigates saved without a shield get the standard one; mission ships and damaged hulls keep their state',()=>{
  const {run}=migrations.find(entry=>entry.id==='2026-12-19-thentus-shields');
  const ship=(extra={})=>({hullId:'thentus',hull:199,maxHull:199,armor:92,maxArmor:92,shield:0,maxShield:0,...extra});
  const world={traffic:[ship(),ship({missionEntity:true}),{hullId:'frazi',maxArmor:20,shield:0,maxShield:0}],ambientTraffic:[ship({hull:0,destroyed:true})],
    fleetWaves:[{members:[ship({hull:120,armor:10,maxHull:239,maxArmor:110}),ship({shield:4,maxShield:30})]},null]};
  run(world);const once=structuredClone(world);run(world);
  assert.deepEqual(world,once,'a second pass changes nothing');
  const standard=fleetFits.thentus.shield,[free,mission,frazi]=world.traffic,[veteran,worn]=world.fleetWaves[0].members;
  assert.deepEqual([free.shield,free.maxShield],[standard,standard]);
  assert.ok(veteran.maxShield>standard&&veteran.shield===veteran.maxShield&&veteran.armor===10);
  assert.deepEqual([mission.maxShield,frazi.maxShield],[0,0]);
  assert.deepEqual([world.ambientTraffic[0].shield,worn.shield],[0,4],'a wreck stays dark and a worn shield stays worn');
  run({});run({traffic:null,fleetWaves:'x'});
});

test('a pilot paid 1,500 cr for "What I want" finds an order for the rest at Babylon 5, once; nobody else does',()=>{
  const {run}=migrations.find(entry=>entry.id==='2026-12-24-cruiser-order');
  const receipt=(extra={})=>({runId:'run-9',missionId:'ch5-fall',outcome:'success',policyVersion:2,worker:true,choices:['court','want'],...extra});
  const seat=row=>({account:{credits:900,missionReceipts:row?[row]:[]}});
  const paid=seat(receipt());run(paid);const once=structuredClone(paid);run(paid);
  assert.deepEqual(paid,once,'a second pass changes nothing');
  const [waiting]=paid.account.rewardLedger.pending;
  assert.equal(waiting.destination,'station');assert.equal(waiting.item.choice.maxValueCr,5700);assert.equal(paid.account.credits,900);
  // Collected since: the order does not come back.
  paid.account.rewardLedger.pending=[];run(paid);assert.equal(paid.account.rewardLedger.pending.length,0);
  for(const row of [null,receipt({choices:['rangers','who']}),receipt({outcome:'failure'}),receipt({granted:['grant-run-9-0']}),receipt({worker:false}),receipt({missionId:'ch4-endgame'})]){
    const other=seat(row),before=structuredClone(other);run(other);assert.deepEqual(other,before,JSON.stringify(row));}
  run({});run({account:null});run({account:{missionReceipts:'x'}});
});

test('the rocks beside Vega Drillworks leave a stored world with their ore, and a second pass changes nothing',()=>{
  const {run}=migrations.find(entry=>entry.id==='2026-12-25-vega-vein');
  const loose=[{id:'ore-1',x:1,y:2,z:3}],world={sites:[{id:'spur',kind:'port'},{id:'spur-vein',x:320,y:50,z:720}],
    mining:{reserve:12,richReserve:3,veinReserves:{'ore-rock-1':4},beltReserves:{'belt-7':9},looseOre:loose,fractures:{'ore-rock-2':{at:1},'belt-7':{at:2}}}};
  run(world,{systemId:'meridian_spur'});
  assert.deepEqual(world,{sites:[{id:'spur',kind:'port'}],mining:{beltReserves:{'belt-7':9},looseOre:loose,fractures:{'belt-7':{at:2}}}});
  const once=structuredClone(world);run(world,{systemId:'meridian_spur'});assert.deepEqual(world,once);
  for(const odd of [{},{sites:null},{mining:null},{mining:'x'},{sites:[null]}])run(odd,{systemId:'meridian_spur'});
});

test('a stored landing site takes its port’s landing range, and a second pass changes nothing',()=>{
  const {run}=migrations.find(entry=>entry.id==='2026-12-25-landing-reach');
  const reach=ports.find(port=>port.id==='centauri_prime-surface').approach.reach,world={sites:[{id:'centauri_prime-port'},{id:'centauri_prime-surface',surface:true}]};
  run(world,{systemId:'centauri_prime'});
  assert.ok(reach>250);assert.deepEqual(world.sites,[{id:'centauri_prime-port'},{id:'centauri_prime-surface',surface:true,reach}]);
  const once=structuredClone(world);run(world,{systemId:'centauri_prime'});assert.deepEqual(world,once);
  const plain={sites:[{id:'coriana-surface',surface:true}]};run(plain,{systemId:'coriana'});assert.deepEqual(plain,{sites:[{id:'coriana-surface',surface:true}]});
});
