import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
const make=(objective,rewards={credits:0})=>({id:'credential-test',version:1,brief:testBrief,kind:'contract',title:'Test',contact:{name:'Contact',role:'Agent',systemId:'epsilon',portId:'station'},premise:'Test terms',stakes:'Test risk',requirements:{},start:'work',rewards,nodes:{work:{title:'Work',text:'Work',objective,onSuccess:'success'}}});
function fixture(def){const region=createRegion(),world=region.get('epsilon');for(const id of ['a','b']){addPilot(world,id,id);Object.assign(world.pilots.get(id),{legalId:id,docked:true,portId:'station'});}initializeMissionSystem(region,[def]);return {region,world,a:world.pilots.get('a'),b:world.pilots.get('b'),defs:[def]};}
const order=(c,p,o)=>missionOrder(c.region,p,o,c.defs);
const step=(c,commit)=>advanceMissionSystem(c.region,.1,c.defs,commit);
const supply=id=>({type:'supply',commodityId:id,quantity:2,systemId:'epsilon',portId:'surface'});
test('supply validation rejects unknown, unsafe quantities and nested inventory objectives',()=>{
 for(const objective of [{...supply('fake')},{...supply('ore'),quantity:0},{...supply('ore'),quantity:101},{...supply('ore'),portId:'fake'},{type:'all',objectives:[supply('ore')]}])assert.throws(()=>validateMissionDefinitions([make(objective)]),/Mission configuration/);
 for(const permits of [['vorlon','shadow'],['haven','haven'],['unknown']])assert.throws(()=>validateMissionDefinitions([make({type:'wait',seconds:1},{credits:0,permits})]),/invalid personal permits/);
});
for(const [id,field] of [['ore','ore'],['pressure-seals','crates'],['tungsten-concentrate','commodityCargo']])test('supply consumes one present carrier once: '+id,()=>{
 const c=fixture(make(supply(id)));if(field==='commodityCargo')c.a.account.commodityCargo={[id]:2};else c.a.account[field]=2;
 assert.ok(order(c,c.a,{action:'accept',missionId:'credential-test'}));const run=c.region.missionGraph.runs[0];
 assert.match(missionSystemView(c.region,c.a,c.defs).active.objectives[0].progress,/2 \/ 2/);step(c);assert.equal(run.stage,'active');
 c.a.portId='surface';step(c,()=>{throw Error('checkpoint');});assert.equal(c.region.missionGraph.runs[0].stage,'active');assert.equal(field==='commodityCargo'?c.a.account.commodityCargo[id]:c.a.account[field],2);
 step(c);assert.equal(c.region.missionGraph.runs[0].stage,'success');assert.equal(field==='commodityCargo'?c.a.account.commodityCargo[id]:c.a.account[field],0);step(c);assert.equal(c.region.missionGraph.runs[0].stage,'success');
});
test('compact requires each joiner consent and preserves opposing compact at settlement',()=>{
 const c=fixture(make({type:'wait',seconds:1},{credits:0,permits:['vorlon']}));c.b.account.patrons={compact:'shadow'};
 assert.ok(order(c,c.a,{action:'accept',missionId:'credential-test'}));const run=c.region.missionGraph.runs[0];
 assert.equal(missionSystemView(c.region,c.b,c.defs).active.actions[0].enabled,false);assert.equal(order(c,c.b,{action:'join',runId:run.id}),false);
 c.a.account.patrons={compact:'shadow'};advanceMissionSystem(c.region,2,c.defs);assert.equal(c.a.account.patrons.compact,'shadow');assert.match(c.a.account.missionResult.permitWarning,/not granted/);assert.match(c.a.account.missionReceipts.at(-1).permitWarning,/not granted/);assert.equal(c.a.account.missionReceipts.at(-1).permitsGranted,undefined);assert.deepEqual(c.a.account.missionResult.permits,[]);
});
test('credential contract repeats for a later pilot and haven is independent',()=>{
 const c=fixture(make({type:'wait',seconds:1},{credits:0,permits:['haven']}));c.a.account.patrons={compact:'shadow'};
 assert.ok(order(c,c.a,{action:'accept',missionId:'credential-test'}));advanceMissionSystem(c.region,2,c.defs);assert.equal(c.a.account.patrons.haven,true);
 assert.ok(order(c,c.b,{action:'accept',missionId:'credential-test'}));advanceMissionSystem(c.region,2,c.defs);assert.equal(c.b.account.patrons.haven,true);assert.equal(c.region.missionGraph.contractEpoch,2);
});
test('split and remote inventory cannot satisfy a supply; viewer sees only their hold',()=>{
 const c=fixture(make(supply('ore')));c.a.account.ore=1;c.b.account.ore=1;
 assert.ok(order(c,c.a,{action:'accept',missionId:'credential-test'}));const run=c.region.missionGraph.runs[0];assert.ok(order(c,c.b,{action:'join',runId:run.id}));
 c.a.portId=c.b.portId='surface';step(c);assert.equal(run.stage,'active');assert.match(missionSystemView(c.region,c.a,c.defs).active.objectives[0].progress,/1 \/ 2/);
 c.b.account.ore=2;c.b.portId='station';step(c);assert.equal(run.stage,'active');c.b.portId='surface';step(c);assert.equal(run.stage,'success');assert.equal(c.a.account.ore,1);assert.equal(c.b.account.ore,0);
});
test('offline participant retains unpaid settlement and receives haven once on reconnect',()=>{
 const c=fixture(make({type:'wait',seconds:1},{credits:0,permits:['haven']}));assert.ok(order(c,c.a,{action:'accept',missionId:'credential-test'}));const run=c.region.missionGraph.runs[0];assert.ok(order(c,c.b,{action:'join',runId:run.id}));
 c.world.pilots.delete('b');advanceMissionSystem(c.region,2,c.defs);assert.equal(run.members.find(m=>m.id==='b').paid,false);assert.equal(c.b.account.patrons?.haven,undefined);
 const saved=JSON.parse(JSON.stringify(c.region.missionGraph));assert.equal(saved.runs[0].members.find(m=>m.id==='b').paid,false);c.region.missionGraph=saved;c.world.pilots.set('b',c.b);step(c);assert.equal(c.b.account.patrons.haven,true);assert.deepEqual(c.b.account.missionReceipts[0].permitsGranted,['haven']);assert.deepEqual(c.b.account.missionResult.permits,['haven']);assert.equal(c.b.account.missionReceipts.length,1);step(c);assert.equal(c.b.account.missionReceipts.length,1);
});
test('repeated credential cargo IDs remain isolated by run',()=>{
 const def=make({type:'deliver',cargo:'packet',systemId:'epsilon',portId:'surface'});def.nodes.work.enter=[{type:'cargo',id:'packet',name:'Packet',quantity:1}];
 const c=fixture(def);assert.ok(order(c,c.a,{action:'accept',missionId:def.id}));const first=c.region.missionGraph.runs[0];c.a.portId='surface';step(c);assert.equal(first.stage,'success');
 c.a.portId='station';assert.ok(order(c,c.a,{action:'accept',missionId:def.id}));const second=c.region.missionGraph.runs[1];assert.notEqual(first.id,second.id);assert.equal(c.a.account.missionCargo.runId,second.id);c.a.portId='surface';step(c);assert.equal(second.stage,'success');assert.equal(c.a.account.missionCargo,undefined);
});
import {authorizedLocation} from './location-access.mjs';
import {testBrief} from './test-brief.mjs';
test('credential grant authorizes only the enrolled pilot and the declared private route',()=>{
 const c=fixture(make({type:'wait',seconds:1},{credits:0,permits:['vorlon']}));assert.ok(order(c,c.a,{action:'accept',missionId:'credential-test'}));advanceMissionSystem(c.region,2,c.defs);
 assert.deepEqual(c.a.account.missionReceipts.at(-1).permitsGranted,['vorlon']);assert.deepEqual(c.a.account.missionResult.permits,['vorlon']);assert.equal(authorizedLocation(c.a.account,'vorlon'),true);assert.equal(authorizedLocation(c.a.account,'shadow'),false);assert.equal(authorizedLocation(c.a.account,'haven'),false);assert.equal(authorizedLocation(c.b.account,'vorlon'),false);
});
test('abandoning a supply leaves the actual hold intact and pays no success reward',()=>{
 const c=fixture(make(supply('ore'),{credits:45}));c.a.account.ore=2;const before=c.a.account.credits;
 assert.ok(order(c,c.a,{action:'accept',missionId:'credential-test'}));const run=c.region.missionGraph.runs[0];
 assert.ok(order(c,c.a,{action:'abandon',runId:run.id}));assert.equal(run.stage,'failure');assert.equal(c.a.account.ore,2);assert.equal(c.a.account.credits,before);
});
