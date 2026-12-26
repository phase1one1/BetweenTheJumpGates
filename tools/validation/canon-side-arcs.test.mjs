import assert from 'node:assert/strict';
import {test} from 'node:test';
import {legacyMissionDefinitions as defs, missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions, testMissionPredicate} from '../../packages/sim/mission-graph.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from '../../packages/sim/mission-system.mjs';

const get=id=>defs.find(m=>m.id===id);
const branch=(node,year,flags={})=>node.branches?.find(b=>testMissionPredicate(b.when,{year,flags},{}))?.next??node.onSuccess;
test('catalog and resource footprints validate with all conditional scenes',()=>validateMissionDefinitions(missionDefinitions));
// P5 chapter 1 (2026-11-27): culture-elder became side-elder and telepath-terms went into 1.2 Mind War; their canon checks follow them.
test('What an elder owes: G’Kar speaks only to a pilot who sold the raider log, only while he is ambassador; both forks stay open',()=>{
 const n=get('side-elder').nodes,voice=n.rite.voices.find(line=>line.speaker.includes("G'Kar"));
 const shown=(year,flags)=>testMissionPredicate(voice.when,{year,flags},{});
 assert.equal(shown(2258,{'ch1.raiderLog':'londo'}),true);assert.equal(shown(2258,{'ch1.raiderLog':'garibaldi'}),false);
 assert.equal(shown(2260,{'ch1.raiderLog':'londo'}),false,'not after 2259');assert.equal(shown(2259,{'ch1.raiderLog':'londo','canon.narnSurrender':true}),false,'not after the surrender');
 assert.deepEqual(n.passage.choices.map(c=>[c.id,c.pull]),[['custom','order'],['passage','ambition']]);
 // culture-house reads chapter 1: G'Kar's witness follows the raider log given to Garibaldi (its old writer was culture-elder).
 assert.equal(branch(get('culture-house').nodes.deeds,2261,{'ch1.raiderLog':'garibaldi'}),'deedsWitness');
 assert.ok(missionDefinitions.find(d=>d.id==='culture-house').resources.reads.includes('flag:ch1.raiderLog'));
});
test('Mind War: Bester asks before the flight, Iona speaks as they arrive, and the pilot decides about Iona on the dock',()=>{
 const n=get('ch1-mind-war').nodes;
 assert.match(n.corps.text,/Bester:/);assert.ok(n.corps.choices.every(c=>!c.pull),'nothing is decided before the escort');
 assert.deepEqual(n.ramp.choices.map(c=>[c.id,c.pull]),[['register','ambition'],['unregistered','order']]);
 assert.ok(n.crossing.hails.some(h=>/^Iona Vale/.test(h.speaker)&&/Talia Winters/.test(h.text)&&h.trigger.kind==='presence'&&h.systemId==='wayfarer'));
 assert.equal(get('ch1-mind-war').requirements.maxYear,2258,'Mind War is set in 2258 only');
});
test('later recognition uses committed flags with neutral legacy fallbacks',()=>{
 const heard=(voices,flags,completed=[])=>voices.filter(v=>testMissionPredicate(v.when,{year:2259,flags,completed},{})).map(v=>v.text);
 for(const voices of [get('side-missing').nodes.missing.voices,get('ch3-ship-of-tears').nodes.bester.voices]){
  for(const [registered,fate,index] of [[true,'registered',0],[false,'free',1]]){
   assert.deepEqual(heard(voices,{'ch1.ionaRegistered':registered}),[],'an old failed charter says nothing about the arrival');
   assert.deepEqual(heard(voices,{'ch1.ionaRegistered':registered},['ch1-mind-war']),[voices[index].text],'old successful charters retain the callback');
   assert.deepEqual(heard(voices,{'ch1.ionaFate':fate}),[voices[index].text]);
  }
  assert.deepEqual(heard(voices,{'ch1.ionaFate':'ferry-failed','ch1.ionaRegistered':true}),[voices[2].text]);
  assert.deepEqual(heard(voices,{}),[]);
 }
 // (The telepath-home charter branches went with that mission, merged into 5.1 on 2026-12-03.)
});
// P5 chapter 2: the technomage exodus became 2.1 The Geometry of Shadows, directed by Elric and Ivanova.
test('2.1: Elric asks, his own ship is invulnerable, the captain is the bait, and the one fork is ◇ against ◆',()=>{
 const m=get('ch2-geometry');
 assert.match(m.nodes.request.text,/Elric:/);assert.ok(m.nodes.launch.events.some(e=>/^Commander Susan Ivanova/.test(e.hail?.speaker)));
 const last=m.nodes.launch.enter.find(e=>e.group==='last-mages').ships,elric=last.find(ship=>ship.name==='Elric’s ship');assert.equal(elric.hullId,'technomage');assert.equal(elric.invulnerable,true);
 assert.ok(last.every(ship=>ship.invulnerable||ship.scriptedHullFloor>0),'no technomage is lost, as in the episode');
 assert.equal(m.nodes.bait.lure.prize,'last-mages');
 assert.equal(m.nodes.gift,undefined,'the road and the gift are one choice');assert.deepEqual(m.nodes.navlog.choices.map(c=>[c.id,c.pull]),[['burn','order'],['keep','ambition']]);

 assert.ok(m.nodes.navlog.choices[0].effects.some(e=>e.type==='permit'&&e.permit==='haven'),'erasing the road earns the haven token');
 assert.deepEqual(m.rewards.gearWhen,{flag:'ch2.elricGift',equals:'tool'},'the tool is the outfit');assert.equal(m.rewards.credits,320);
});
test('1.1 opening scene loads one governor and does not repeat it on ticks',()=>{
 // The catalogue before the co-op policy; prize lists need the policy.
 const raw=defs.map(({rewards:{pool:_pool,poolFrom:_from,gearWhen:_when,...rewards},...definition})=>({...definition,rewards}));
 const region=createRegion(),world=region.get('epsilon');addPilot(world,'pilot','pilot');const pilot=world.pilots.get('pilot');
 Object.assign(pilot,{docked:true,portId:'station',legalId:'pilot'});
 const state=initializeMissionSystem(region,raw);state.year=2258;
 assert.ok(missionOrder(region,pilot,{action:'accept',missionId:'ch1-firing-line'},raw));const run=state.runs.at(-1);
 assert.equal(run.node,'charter');assert.equal(pilot.account.missionCargo,undefined);
 assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,choiceId:'carry'},raw));
 assert.equal(run.node,'governor');assert.equal(pilot.account.missionCargo.id,'berth-governor');
 const cargo=structuredClone(pilot.account.missionCargo),generation=run.cargo['berth-governor'].generation;
 for(let i=0;i<5;i++)advanceMissionSystem(region,.1,raw);
 assert.deepEqual(pilot.account.missionCargo,cargo);assert.deepEqual(Object.keys(run.cargo),['berth-governor']);assert.equal(run.cargo['berth-governor'].generation,generation);
});
