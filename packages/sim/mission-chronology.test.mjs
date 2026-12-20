import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {testBrief} from './test-brief.mjs';
import {resolveSystemAuthority} from './system-authority.mjs';

const definition=()=>({id:'era-test',version:2,brief:testBrief,kind:'campaign',title:'Era test',contact:{name:'A',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A test.',stakes:'A test.',requirements:{minYear:2258},resolutionYear:2259,start:'work',rewards:{credits:80,failureCredits:0},nodes:{work:{title:'Work',text:'Work.',objective:{type:'wait',seconds:1},onSuccess:'success',onFailure:'failure'}}});
const next=()=>({...definition(),id:'next-era',version:1,resolutionYear:undefined,requirements:{minYear:2259,resolved:['era-test']}});
function setup(d=definition()){
 const region=createRegion(),world=region.get('epsilon');addPilot(world,'p','Pilot');const p=world.pilots.get('p');Object.assign(p,{docked:true,portId:'station',legalId:'p'});
 const defs=[d,next()];initializeMissionSystem(region,defs);assert.ok(missionOrder(region,p,{action:'accept',missionId:d.id},defs));return {region,p,defs,run:region.missionGraph.runs[0]};
}
test('resolutionYear is campaign-only, integer, bounded and no earlier than minimum year',()=>{
 assert.doesNotThrow(()=>validateMissionDefinitions([definition()]));
 for(const edit of [d=>{d.kind='arc';},d=>{d.kind='contract';},...([2257,2263,2258.5,'2259',null].map(value=>d=>{d.resolutionYear=value;})),d=>{d.requirements.minYear=2260;}]){const d=definition();edit(d);assert.throws(()=>validateMissionDefinitions([d]),/resolution year/);}
});
test('abandonment advances chronology without success, outcomes or success fees and opens the next era',()=>{
 const c=setup(),id=c.run.id;assert.ok(missionOrder(c.region,c.p,{action:'abandon',runId:id},c.defs));
 const s=c.region.missionGraph,run=s.runs[0];assert.equal(s.year,2259);
 const beforeSurrender=resolveSystemAuthority('narn',{year:s.year,flags:s.flags});
 assert.equal(beforeSurrender.authorityFaction,'narn','a year change alone does not start Centauri occupation');assert.equal(beforeSurrender.occupation,null);
 const afterSurrender=resolveSystemAuthority('narn',{year:s.year,flags:{...s.flags,'canon.narnSurrender':true}});
 assert.equal(afterSurrender.authorityFaction,'centauri','the Narn surrender activates Centauri control');assert.equal(afterSurrender.occupation.subject,'narn');
 assert.equal(run.stage,'failure');assert.ok(s.resolved.includes('era-test'));assert.ok(!s.completed.includes('era-test'));assert.deepEqual(s.flags,{});assert.equal(c.p.account.credits,120);assert.equal(c.p.account.missionReceipts.length,1);assert.ok(run.receipts.includes(id+':resolution-year'));assert.ok(missionSystemView(c.region,c.p,c.defs).offers.some(o=>o.id==='next-era'));
 advanceMissionSystem(c.region,.1,c.defs);assert.equal(c.p.account.credits,120);assert.equal(c.p.account.missionReceipts.length,1);
});
test('terminal success and already later worlds apply a monotonic year once',()=>{
 const c=setup();c.region.missionGraph.year=2261;advanceMissionSystem(c.region,1,c.defs);assert.equal(c.region.missionGraph.year,2261);assert.equal(c.run.stage,'success');assert.equal(c.p.account.credits,200);assert.equal(c.run.receipts.filter(x=>x.endsWith(':resolution-year')).length,1);
});
test('failed cancellation checkpoint rolls back the year, era zones, receipts and payment',()=>{
 const c=setup(),independent=c.region.get('epsilon').independentDispatch;
 assert.equal(missionOrder(c.region,c.p,{action:'abandon',runId:c.run.id},c.defs,()=>{throw Error('save failed');}),false);
 assert.equal(c.region.missionGraph.year,2258);assert.equal(c.region.get('epsilon').independentDispatch,independent);assert.equal(c.region.missionGraph.runs[0].stage,'active');assert.equal(c.p.account.credits,120);assert.equal(c.p.account.missionReceipts?.length??0,0);
 assert.ok(missionOrder(c.region,c.p,{action:'abandon',runId:c.run.id},c.defs));assert.equal(c.region.missionGraph.year,2259);assert.equal(c.p.account.missionReceipts.length,1);
});
