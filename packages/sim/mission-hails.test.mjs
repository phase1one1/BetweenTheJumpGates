import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {missionHailsFor,triggerMissionHails} from './mission-hails.mjs';
import {testBrief} from './test-brief.mjs';

const message={id:'customs',speaker:'Patrol cutter',text:'All ships entering this sector are subject to search.',systemId:'epsilon',trigger:{kind:'proximity',group:'patrol',distance:800}};
const definition=()=>({id:'hail-test',version:1,brief:testBrief,kind:'campaign',title:'Test',contact:{name:'Officer',role:'Controller',systemId:'epsilon',portId:'station'},premise:'A patrol calls.',stakes:'A search is possible.',requirements:{},start:'work',rewards:{credits:1},nodes:{work:{title:'Approach',text:'Approach the patrol.',objective:{type:'wait',seconds:500},onSuccess:'success',enter:[{type:'spawn',group:'patrol',systemId:'epsilon',position:[1000,0,0],ships:[{hullId:'starfury',name:'Patrol',role:'patrol'}],hostile:false}],hails:[structuredClone(message)]}}});
function fixture(){const region=createRegion(),world=region.get('epsilon');for(const id of ['lead','wing','outsider']){addPilot(world,id,id);const p=world.pilots.get(id);Object.assign(p,{docked:true,portId:'station',x:0,y:0,z:0,legalId:'seat-'+id});}const defs=[definition()];initializeMissionSystem(region,defs);const lead=world.pilots.get('lead');assert.ok(missionOrder(region,lead,{action:'accept',missionId:'hail-test'},defs));const run=region.missionGraph.runs.at(-1);run.members.push({id:'seat-wing',name:'wing',paid:false});region.missionOnline=new Set(['seat-lead','seat-wing','seat-outsider']);return{region,world,defs,run,lead,wing:world.pilots.get('wing'),outsider:world.pilots.get('outsider')};}
test('proximity hails wait for an actual participant, deliver privately once, expire and do not replay after reconnect',()=>{
 const c=fixture(),{region,run,lead,wing,outsider}=c,node=c.defs[0].nodes.work;lead.docked=false;wing.docked=false;outsider.docked=false;lead.x=-2000;wing.x=-2000;outsider.x=1000;
 assert.equal(triggerMissionHails(region,run,node,undefined,1000),true);assert.equal(run.hailEvents,undefined,'outsider does not trigger');
 lead.x=1000;wing.x=-2000;assert.equal(triggerMissionHails(region,run,node,undefined,1100),true);assert.equal(run.hailEvents.length,1);assert.equal(run.hailEvents[0].audience.length,2);assert.ok(!JSON.stringify(run.hailEvents).includes('"lead"'),'session tokens are not saved in clear text');
 for(const p of [lead,wing])assert.equal(missionHailsFor(region,p,1101)[0].text,message.text);assert.deepEqual(missionHailsFor(region,outsider,1101),[]);assert.equal(missionHailsFor(region,lead,20900).length,1,'a hail stays deliverable for about 20 s');assert.deepEqual(missionHailsFor(region,lead,21200),[]);
 assert.equal(triggerMissionHails(region,run,node,undefined,20000),true);assert.equal(run.hailEvents.length,1);const prior=lead.id;c.world.pilots.delete(prior);lead.id='new-session';c.world.pilots.set(lead.id,lead);assert.deepEqual(missionHailsFor(region,lead,1102),[]);
});
test('wrong system, skipped/destroyed source, offline pilots and save failure do not produce a hail',()=>{
 const c=fixture(),node=c.defs[0].nodes.work;c.lead.docked=false;c.lead.x=1000;c.region.missionOnline.clear();triggerMissionHails(c.region,c.run,node,undefined,1000);assert.equal(c.run.hailEvents,undefined);
 c.region.missionOnline.add('seat-lead');c.run.groups.patrol.systemId='new_harbor';triggerMissionHails(c.region,c.run,node,undefined,1000);assert.equal(c.run.hailEvents,undefined);c.run.groups.patrol.systemId='epsilon';
 const ship=c.world.traffic.find(t=>t.missionGroup==='patrol');ship.destroyed=true;triggerMissionHails(c.region,c.run,node,undefined,1000);assert.equal(c.run.hailEvents,undefined);ship.destroyed=false;
 assert.equal(triggerMissionHails(c.region,c.run,node,()=>{throw Error('save failed');},1000),false);assert.equal(c.region.missionGraph.runs[0].hailEvents,undefined);assert.equal(c.region.missionGraph.runs[0].hailReceipts,undefined);
});
test('presence hail triggers in production tick once and validator rejects malformed or unknown triggers',()=>{
 const c=fixture(),h=c.defs[0].nodes.work.hails[0];h.trigger={kind:'presence'};c.run.definitionSnapshot.nodes.work.hails[0].trigger={kind:'presence'};c.lead.docked=false;
 let writes=0;advanceMissionSystem(c.region,.1,c.defs,()=>writes++);assert.equal(c.run.hailEvents.length,1);advanceMissionSystem(c.region,.1,c.defs,()=>writes++);assert.equal(writes,1);
 for(const mutate of [d=>d.nodes.work.hails[0].trigger={kind:'proximity',group:'missing',distance:800},d=>d.nodes.work.hails[0].text='x\nforged',d=>d.nodes.work.hails[0].urgent='yes',d=>d.nodes.work.hails.push({...d.nodes.work.hails[0]})]){const d=definition();mutate(d);assert.throws(()=>validateMissionDefinitions([d]),/Mission configuration/);}
});
test('serialized receipts survive restart, hails remain private and failed durable commit is fenced',()=>{
 const c=fixture(),node=c.defs[0].nodes.work;c.lead.docked=false;c.lead.x=1000;
 triggerMissionHails(c.region,c.run,node,undefined,1000);const saved=JSON.parse(JSON.stringify(c.region.missionGraph));c.region.missionGraph=saved;const restored=saved.runs[0];
 assert.equal(triggerMissionHails(c.region,restored,node,undefined,1100),true);assert.equal(restored.hailEvents.length,1);assert.deepEqual(Object.keys(missionHailsFor(c.region,c.lead,1100)[0]).sort(),['expiresAt','id','speaker','text']);
 c.lead.docked=true;assert.deepEqual(missionHailsFor(c.region,c.lead,1100),[]);c.lead.docked=false;c.region.missionOnline.delete('seat-lead');assert.deepEqual(missionHailsFor(c.region,c.lead,1100),[]);
 const other=fixture();other.lead.docked=false;other.lead.x=1000;assert.throws(()=>triggerMissionHails(other.region,other.run,other.defs[0].nodes.work,()=>{other.region.storageFatal=true;throw Object.assign(Error('uncertain save'),{storageFatal:true});},1000),/uncertain save/);assert.equal(other.region.storageFatal,true);assert.equal(other.region.missionGraph.runs[0].hailEvents,undefined);
});
test('a presence hail reaches a pilot on a hyperspace lane as the ship passes that system, never sooner and never to another pilot',()=>{
 const c=fixture(),node=c.defs[0].nodes.work;Object.assign(node.hails[0],{systemId:'new_harbor',trigger:{kind:'presence'}});
 Object.assign(c.lead,{docked:false,jump:{phase:'hyperspace'},hyper:{passed:[]}});c.outsider.docked=false;
 triggerMissionHails(c.region,c.run,node,undefined,1000);assert.equal(c.run.hailEvents,undefined,'not before the ship has passed');
 c.lead.hyper.passed.push('new_harbor');triggerMissionHails(c.region,c.run,node,undefined,1100);assert.equal(c.run.hailEvents.length,1);
 c.lead.hyper.passed.push('wayfarer');assert.equal(missionHailsFor(c.region,c.lead,1200)[0].text,message.text,'the line stays up past the next system');
 assert.deepEqual(missionHailsFor(c.region,c.outsider,1200),[]);
 triggerMissionHails(c.region,c.run,node,undefined,1300);assert.equal(c.run.hailEvents.length,1,'delivered once');
 const near=fixture(),work=near.defs[0].nodes.work;work.hails[0].systemId='epsilon';Object.assign(near.lead,{docked:false,x:1000,jump:{phase:'hyperspace'},hyper:{passed:['epsilon']}});
 triggerMissionHails(near.region,near.run,work,undefined,1000);assert.equal(near.run.hailEvents,undefined,'a proximity hail needs the ship there');
});
