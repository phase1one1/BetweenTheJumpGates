import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachMissionEngine} from '../../apps/server/mission-engine.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';
function def(id){return {id,version:2,policyVersion:2,brief:testBrief,kind:'contract',concurrencyKey:id,resources:{reads:['site:epsilon:station'],writes:[]},completion:{success:{wait:{kind:'atCompletion'}},failure:{kind:'atCompletion'}},title:'Measured '+id,contact:{name:'Dispatch',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Measure.',stakes:'Measure.',requirements:{},start:'wait',rewards:{credits:4},nodes:{wait:{title:'Wait',text:'Wait.',objective:{type:'wait',seconds:500},onSuccess:'success',onFailure:'failure',timeout:1000}}};}
test('four active runs with 100 resolved and pending claims stay bounded and avoid no-op checkpoints',t=>{
 const definitions=Array.from({length:4},(_,i)=>def('measure-'+i)),region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);region.missionOnline=new Set();const pilots=[];
 for(let i=0;i<4;i++){addPilot(world,'p'+i,'Pilot '+i);const p=world.pilots.get('p'+i);p.legalId='seat-'+i;Object.assign(p,{docked:true,portId:'station'});region.missionOnline.add(p.legalId);pilots.push(p);}
 initializeMissionSystem(region,definitions);let commits=0;const engine=attachMissionEngine({region,onMessage(){}},definitions,()=>commits++);
 for(let i=0;i<4;i++)assert.equal(missionOrder(region,pilots[i],{action:'accept',missionId:definitions[i].id,offerRevision:region.missionGraph.worldRevision},definitions),true);
 const active=region.missionGraph.runs[0];const done=structuredClone(active);done.stage='success';done.node='wait';done.rewardV2.frozen={claims:{}};
 for(const p of pilots)done.rewardV2.frozen.claims[p.legalId]={finish:{kind:'atCompletion'},credits:4,cashPaid:true,itemStatus:'none',worker:false,personalDone:true,permitsDone:[]};
 for(let i=0;i<100;i++){const copy=structuredClone(done);copy.id='resolved-'+i;copy.title='Resolved '+i;if(i>=0)for(const p of pilots){copy.rewardV2.frozen.claims[p.legalId].finish={kind:'dock',systemId:'new_harbor',portId:'harbor',fallback:{systemId:'epsilon',portId:'station'}};copy.rewardV2.frozen.claims[p.legalId].cashPaid=false;}region.missionGraph.runs.unshift(copy);}
 const before=commits,times=[];let bytes=0;for(let i=0;i<300;i++){const start=performance.now();advanceMissionSystem(region,1/30,definitions,()=>commits++);if(i%15===0)for(const p of pilots)engine.collect(p);times.push(performance.now()-start);}
 for(const p of pilots){const view=missionSystemView(region,p,definitions);bytes=Math.max(bytes,Buffer.byteLength(JSON.stringify(view)));assert.equal(view.activeRuns.length,4);assert.equal(view.claims.length,100);}
 times.sort((a,b)=>a-b);const p95=times[Math.floor(times.length*.95)],p99=times[Math.floor(times.length*.99)];t.diagnostic('300 mission ticks; four active runs, four pilots, 100 resolved (100 pending): p95 '+p95.toFixed(3)+' ms, p99 '+p99.toFixed(3)+' ms; largest mission projection '+bytes+' bytes; no-op commits '+(commits-before));
 assert.equal(commits,before);assert.ok(p95<=2);assert.ok(bytes<=65536);
});
