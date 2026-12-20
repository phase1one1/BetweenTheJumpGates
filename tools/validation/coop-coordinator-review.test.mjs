// Independent coordinator adversarial fixtures, not browser flight or fun evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachMissionEngine} from '../../apps/server/mission-engine.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';

function definition(id,{bonus=false,finish={kind:'atCompletion'}}={}){
 return {id,version:2,policyVersion:2,brief:testBrief,kind:'contract',concurrencyKey:id,resources:{reads:['site:epsilon:station'],writes:[]},
  completion:{success:{wait:finish},failure:{kind:'atCompletion'}},title:'Review '+id,
  contact:{name:'Review dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Controlled review.',stakes:'Review terms.',requirements:{},start:'choice',rewards:{credits:40},
  nodes:{choice:{title:'Decision',text:'Respond.',objective:{type:'choice'},choices:[{id:'go',label:'Proceed',consequence:'Work begins.',next:'wait',...(bonus&&{effects:[{type:'credits',scope:'actor',amount:20}]})}]},
   wait:{title:'Wait',text:'Wait for completion.',objective:{type:'wait',seconds:1},onSuccess:'success',onFailure:'failure',timeout:30}}};
}
function fixture(definitions){
 const region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);const pilots=[];
 for(let i=0;i<4;i++){addPilot(world,'p'+i,'Review '+i);const p=world.pilots.get('p'+i);p.legalId='review-seat-'+i;Object.assign(p,{docked:true,portId:'station',speed:0});pilots.push(p);}
 region.missionOnline=new Set(pilots.slice(0,3).map(p=>p.legalId));initializeMissionSystem(region,definitions);
 const engine=attachMissionEngine({region,onMessage(){}},definitions);
 const state=()=>region.missionGraph;
 const accept=(pilot,id)=>{assert.equal(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:state().worldRevision},definitions),true,state().notice);return state().runs.at(-1).id;};
 const run=id=>state().runs.find(r=>r.id===id);
 const order=(pilot,id,action,extra={})=>missionOrder(region,pilot,{action,runId:id,runRevision:run(id).revision,...extra},definitions);
 const step=dt=>advanceMissionSystem(region,dt,definitions);
 return {region,world,pilots,state,accept,run,order,step,definitions,engine};
}

test('coordinator: unrelated arc admission does not stale a choice, while same-run change does',()=>{
 const c=fixture([definition('one'),definition('two')]),a=c.accept(c.pilots[0],'one'),revision=c.run(a).revision;
 const b=c.accept(c.pilots[1],'two');assert.equal(c.run(a).revision,revision);
 assert.equal(missionOrder(c.region,c.pilots[0],{action:'choose',runId:a,runRevision:revision,choiceId:'go'},c.definitions),true);
 assert.equal(missionOrder(c.region,c.pilots[0],{action:'choose',runId:a,runRevision:revision,choiceId:'go'},c.definitions),false);
 assert.equal(c.run(a).node,'wait');assert.equal(c.run(b).node,'choice');
});

test('coordinator: passive audience cannot act or qualify; lease body is excluded from new admission',()=>{
 const c=fixture([definition('one'),definition('two')]),a=c.accept(c.pilots[0],'one');
 assert.equal(c.order(c.pilots[2],a,'choose',{choiceId:'go'}),false);
 c.region.missionOnline.delete(c.pilots[2].legalId);const b=c.accept(c.pilots[1],'two');
 assert.ok(c.run(a).rewardV2.slots[c.pilots[2].legalId]);assert.equal(c.run(b).rewardV2.slots[c.pilots[2].legalId],undefined);
 assert.equal(c.order(c.pilots[0],a,'choose',{choiceId:'go'}),true);c.step(1.1);
 assert.equal(c.run(a).stage,'success');assert.equal(c.pilots[1].account.credits,160);assert.equal(c.pilots[1].account.missionReceipts,undefined);
 assert.equal(c.pilots[2].account.credits,120);c.region.missionOnline.add(c.pilots[2].legalId);c.engine.admit(c.pilots[2]);
 assert.equal(c.pilots[2].account.credits,160);assert.equal(c.pilots[2].account.sharedMissionReceipts.length,1);
 assert.equal(c.pilots[2].account.missionReceipts,undefined);
});

test('coordinator: terminal reconciliation includes last-frame authenticated arrivals but excludes first post-finish arrival',()=>{
 const c=fixture([definition('one')]),a=c.accept(c.pilots[0],'one');
 c.region.missionOnline.add(c.pilots[3].legalId);assert.equal(c.order(c.pilots[0],a,'choose',{choiceId:'go'}),true);c.step(1.1);
 assert.equal(c.run(a).rewardV2.frozen.claims[c.pilots[3].legalId].credits,40);assert.equal(c.pilots[3].account.credits,160);
 addPilot(c.world,'late','After finish');const late=c.world.pilots.get('late');late.legalId='after-finish';c.region.missionOnline.add(late.legalId);c.step(.1);
 assert.equal(c.run(a).rewardV2.slots[late.legalId],undefined);assert.equal(late.account.credits,120);
});

test('coordinator: track switch keeps commitments and independent clocks; completed selection stays selected',()=>{
 const c=fixture([definition('one'),definition('two')]),a=c.accept(c.pilots[0],'one'),b=c.accept(c.pilots[1],'two');
 assert.equal(c.order(c.pilots[0],b,'helpAndTrack'),true);assert.ok(c.run(a).members.some(m=>m.id===c.pilots[0].legalId));
 assert.equal(c.order(c.pilots[0],a,'choose',{choiceId:'go'}),true);assert.equal(c.order(c.pilots[1],b,'choose',{choiceId:'go'}),true);c.step(1.1);
 const view=missionSystemView(c.region,c.pilots[0],c.definitions);assert.equal(view.trackedRunId,b);assert.equal(view.active.runId,b);assert.equal(view.active.status,'success');
 assert.equal(c.pilots[0].account.sharedMissionReceipts.length,2);assert.equal(c.pilots[0].account.credits,200);
 const json=JSON.stringify(view);for(const r of [c.run(a),c.run(b)]){assert.ok(!json.includes(r.rewardV2.seed));for(const slot of Object.values(r.rewardV2.slots))assert.ok(!json.includes(slot.nonce));}
 assert.ok(!json.includes('review-seat-'));
});

test('coordinator: an earned actor adjustment survives leaving help, without conferring worker qualification',()=>{
 const c=fixture([definition('one',{bonus:true})]),a=c.accept(c.pilots[0],'one');assert.equal(c.order(c.pilots[1],a,'helpAndTrack'),true);
 assert.equal(c.order(c.pilots[0],a,'choose',{choiceId:'go'}),true);assert.equal(c.order(c.pilots[0],a,'leave'),true);c.step(1.1);
 assert.equal(c.run(a).stage,'success');assert.equal(c.pilots[0].account.credits,180);assert.equal(c.pilots[1].account.credits,160);
 assert.equal(c.pilots[0].account.missionReceipts,undefined);assert.equal(c.pilots[0].account.sharedMissionReceipts.length,1);
});
