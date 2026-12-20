import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {legacyMissionDefinitions as missionDefinitions} from './fixtures/mission-catalog-pre-canon.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {testBrief} from './test-brief.mjs';

function story(id,requirements={}){
 return {id,version:1,brief:testBrief,kind:'arc',title:'Review '+id,contact:{name:'Review captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'An actual review case.',stakes:'No invented progress.',requirements,start:'decision',rewards:{credits:10},nodes:{decision:{title:'Choose a route',text:'Choose one declared response.',objective:{type:'choice'},choices:[{id:'go',label:'Go',consequence:'Earn ten credits once.',next:'success'}]}}};
}

test('independent review: stale crew decisions cannot overwrite the newer outcome or duplicate reward',()=>{
 const config=story('stale'),region=createRegion(),world=region.get('epsilon');
 for(const id of ['first','second']){addPilot(world,id,id);Object.assign(world.pilots.get(id),{docked:true,portId:'station',legalId:id});}
 const first=world.pilots.get('first'),second=world.pilots.get('second');
 initializeMissionSystem(region,[config]);assert.ok(missionOrder(region,first,{action:'accept',missionId:config.id},[config]));
 const run=region.missionGraph.runs[0];assert.ok(missionOrder(region,second,{action:'join',runId:run.id},[config]));
 const revision=region.missionGraph.revision;
 assert.ok(missionOrder(region,second,{action:'choose',runId:run.id,choiceId:'go',revision},[config]));
 assert.equal(missionOrder(region,first,{action:'choose',runId:run.id,choiceId:'go',revision},[config]),false);
 for(let i=0;i<10;i++)advanceMissionSystem(region,.1,[config]);
 assert.equal(first.account.credits,130);assert.equal(second.account.credits,130);
 assert.equal(first.account.missionReceipts.length,1);assert.equal(second.account.missionReceipts.length,1);
});

test('independent review: every contract deck across eras and many seeds validates and keeps scans uncommon',()=>{
 let offers=0,scans=0;const destinations=new Set();
 for(const year of [2258,2259,2260,2261,2262])for(let seed=0;seed<4;seed++)for(let epoch=0;epoch<6;epoch++){
  const deck=generateMissionContracts('review-'+seed,year,epoch);validateMissionDefinitions([...missionDefinitions,...deck]);
  assert.equal(new Set(deck.map(d=>d.id)).size,deck.length);
  for(const def of deck){offers++;destinations.add(def.contact.systemId);for(const node of Object.values(def.nodes))if(node.objective.type==='scan')scans++;}
 }
 assert.ok(destinations.size>=4);assert.ok(scans/offers<.1);
});

test('independent review: procedural observation after ancient departure does not routinely spawn Shadow crews',()=>{
 const deck=generateMissionContracts('postwar',2262,3),observation=deck.find(def=>def.id.startsWith('contract-observation'));
 assert.ok(observation);
 const hulls=Object.values(observation.nodes).flatMap(node=>(node.enter??[]).filter(effect=>effect.type==='spawn').flatMap(effect=>effect.ships.map(ship=>ship.hullId)));
 assert.ok(hulls.every(hull=>!hull.startsWith('shadow-')),'Use civilian salvage or another era-appropriate unknown after the ancient departure.');
});

test('independent review: mutually dependent mission prerequisites are rejected instead of hiding every lead',()=>{
 assert.throws(()=>validateMissionDefinitions([story('one',{resolved:['two']}),story('two',{resolved:['one']})]),/Mission configuration/);
});

test('independent review: failed settlement rolls back gear and licenses, then offline full-mass reward arrives once',()=>{
 const definition=story('durable-equipment');definition.rewards={credits:10,rewardFamily:'thrusters',odds:{Regular:0,Rare:100,Unique:0},licenses:[{vendor:'narn',level:2}]};
 const region=createRegion(),world=region.get('epsilon');attachRewardLedger(region,Buffer.alloc(32,43));
 for(const id of ['carrier','offline']){addPilot(world,id,id);Object.assign(world.pilots.get(id),{docked:true,portId:'station',legalId:id});}
 const carrier=world.pilots.get('carrier'),offline=world.pilots.get('offline');offline.account.items=[{id:'ballast',category:'outfit',massKg:100000}];
 initializeMissionSystem(region,[definition]);assert.ok(missionOrder(region,carrier,{action:'accept',missionId:definition.id},[definition]));
 const runId=region.missionGraph.runs[0].id;assert.ok(missionOrder(region,offline,{action:'join',runId},[definition]));world.pilots.delete(offline.id);
 let attemptedItem;
 assert.equal(missionOrder(region,carrier,{action:'choose',runId,choiceId:'go'},[definition],()=>{attemptedItem=carrier.account.items[0].id;throw Error('Save rejected');}),false);
 assert.equal(region.missionGraph.runs[0].stage,'active');assert.equal(carrier.account.credits,120);assert.equal(carrier.account.items,undefined);assert.equal(carrier.account.missionLicenses,undefined);assert.equal(carrier.account.rewardLedger,undefined);
 assert.ok(missionOrder(region,carrier,{action:'choose',runId,choiceId:'go'},[definition]));
 assert.equal(carrier.account.items.length,1);assert.equal(carrier.account.items[0].id,attemptedItem,'Retry must retain the same privately drawn reward, not reroll.');
 assert.equal(carrier.account.missionLicenses.narn,2);assert.equal(carrier.account.credits,130);
 world.pilots.set(offline.id,offline);for(let i=0;i<3;i++)advanceMissionSystem(region,.1,[definition]);
 assert.equal(offline.account.credits,130);assert.equal(offline.account.missionLicenses.narn,2);assert.equal(offline.account.missionReceipts.length,1);assert.equal(offline.account.rewardLedger.pending.length,1);
 const reserved=offline.account.rewardLedger.pending[0];assert.equal(reserved.destination,'station');assert.notEqual(reserved.item.id,carrier.account.items[0].id);
 offline.account.items=[];world.claimLoot(offline);world.claimLoot(offline);advanceMissionSystem(region,.1,[definition]);
 assert.equal(offline.account.items.length,1);assert.equal(offline.account.items[0].id,reserved.item.id);assert.equal(offline.account.rewardLedger.pending.length,0);assert.equal(offline.account.credits,130);
});
