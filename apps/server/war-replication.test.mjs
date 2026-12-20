// Faction consequences P5: the war chip data and the effective market prices replicate per pilot, to the owner only, and only on change.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {attachMissionEngine} from './mission-engine.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {applyMissionEffect} from '../../packages/sim/mission-scenarios.mjs';
// E10: missions no longer move war or relief; the war view follows the canon envelope by year.

function setup(){
 const region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);
 addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');pilot.legalId='seat-p';
 addPilot(world,'q','Other');const other=world.pilots.get('q');other.legalId='seat-q';
 const engine=attachMissionEngine({region,onMessage(){}},[]);
 const project=(who,systemId='epsilon')=>{const snapshot={systemId};engine.project(who??pilot,snapshot);return snapshot;};
 let n=0;
 const apply=effect=>applyMissionEffect(region,region.missionGraph,{id:'run-secret',actor:'seat-p',receipts:[],members:[{id:'seat-p'}],groups:{}},effect,'war:'+ ++n);
 return {region,pilot,other,engine,project,apply};
}

test('the war view is sent on change only, per pilot, and the whole map is replaced',()=>{
 const {region,pilot,other,engine,project,apply}=setup();
 region.missionGraph.year=2260;
 const first=project();
 assert.equal(first.warEconomy.epsilon.war,1,'2260 band 0-3, midpoint 1');
 assert.equal(first.warEconomy.epsilon.label,'Tense');
 assert.ok(first.warEconomy.epsilon.shortage.length>0);
 assert.ok(first.warEconomy.epsilon.shortage.every(item=>item.pct>=10&&typeof item.name==='string'&&typeof item.id==='string'));
 assert.equal(Object.hasOwn(project(),'warEconomy'),false,'unchanged: not sent');
 assert.equal(Object.hasOwn(project(),'warEconomy'),false);
 assert.ok(project(other).warEconomy,'another pilot has an independent cache and gets its own first packet');
 assert.equal(Object.hasOwn(project(other),'warEconomy'),false);
 // A year change re-sends: the canon envelope row of the new year applies.
 region.missionGraph.year=2261;
 const later=project();assert.ok(later.warEconomy,'a new year re-sends');
 region.missionGraph.year=2260;
 assert.deepEqual(project().warEconomy.epsilon,first.warEconomy.epsilon,'back to 2260 the same view comes back');
 // The berths a pilot has seen add their systems, and quiet or unmodelled systems stay out of the map.
 pilot.account.portIntel={a:{systemId:'narn'},b:{systemId:'centauri_prime'},c:{systemId:'zhadum'}};
 const wider=project().warEconomy;
 assert.deepEqual(Object.keys(wider),['epsilon','narn']);
 assert.equal(wider.narn.war,2,'2260 narn band 1-3, midpoint 2');
 // A system that goes quiet disappears: the map is replaced, not merged (Epsilon is quiet in 2258).
 region.missionGraph.year=2258;
 assert.deepEqual(Object.keys(project().warEconomy),['narn']);
 // A rejoin clears the cache.
 engine.admit(pilot);
 assert.deepEqual(Object.keys(project().warEconomy),['narn']);
 assert.equal(Object.hasOwn(project(),'warEconomy'),false);
 // Nothing about runs, actors or raw relief numbers is in the view.
 assert.doesNotMatch(JSON.stringify(wider),/run-secret|seat-p|actor|"relief"|ledger/);
 assert.doesNotMatch(JSON.stringify(project(other).warEconomy??{}),/run-secret|seat-p|actor|"relief"|ledger/);
 void apply;
});

test('marketPrices carries the effective multiplier map, and the old missionPrices still flow through it',()=>{
 const {region,project,apply}=setup();
 region.missionGraph.year=2258;
 assert.deepEqual(project().marketPrices,{},'Epsilon 2258 is quiet: exactly the old empty map');
 apply({type:'price',systemId:'epsilon',commodityId:'machine-spares',multiplier:1.2});
 assert.deepEqual(project().marketPrices,{'machine-spares':1.2});
 region.missionGraph.year=2260;
 const war=project().marketPrices;
 assert.equal(war['machine-spares'],1.32,'mission 1.2 times war 1.1 (sensitivity .5, intensity 1)');
 assert.equal(war['medical-supplies'],1.2);
 assert.equal(region.get('epsilon').missionPrices['machine-spares'],1.2,'the mission layer itself is untouched');
 // The effective map for the pilot's own system only.
 const narn=project(undefined,'narn').marketPrices;
 assert.equal(narn['medical-supplies'],1.4,'narn 2260 intensity 2');
});

test('the intensity-3 stock flag reaches the pilot as missionStock through the existing policy',()=>{
 const {region,project}=setup();
 region.missionGraph.year=2259;region.missionGraph.flags={'canon.gorashShadowStrike':true};
 const stock=project(undefined,'gorash').missionStock;
 assert.equal(stock.outfits.railgun,0);assert.equal(stock.outfits.heavyLauncher,0);
 assert.deepEqual(project(undefined,'epsilon').missionStock,{outfits:{},hulls:{}});
});
