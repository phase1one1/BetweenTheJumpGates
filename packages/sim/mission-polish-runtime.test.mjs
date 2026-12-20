import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {testBrief} from './test-brief.mjs';

const spawn=(group,hostile=false)=>({type:'spawn',group,systemId:'epsilon',position:[2000,0,2000],ships:[{hullId:'starfury',role:'test'}],hostile});
function definition(){return {id:'polish-test',version:1,brief:testBrief,kind:'campaign',title:'Test',contact:{name:'A',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Test premise',stakes:'Test stakes',requirements:{},start:'work',rewards:{credits:80,failureCredits:5},nodes:{work:{title:'Protect',text:'Complete both tasks.',alert:'The carrier is under attack.',enter:[spawn('ward'),spawn('foes',true),{type:'cargo',id:'case',name:'Case',quantity:1}],objective:{type:'all',objectives:[{type:'deliver',cargo:'case',systemId:'epsilon',portId:'surface'},{type:'destroy',group:'foes'}]},failWhen:{groupDestroyed:'ward'},onSuccess:'success',onFailure:'failure'}}};}
function setup(def=definition()){
 const region=createRegion(),world=region.get('epsilon');addPilot(world,'lead','Lead');addPilot(world,'wing','Wing');
 for(const pilot of world.pilots.values())Object.assign(pilot,{docked:true,portId:'station',legalId:pilot.id});
 initializeMissionSystem(region,[def]);const lead=world.pilots.get('lead');assert.ok(missionOrder(region,lead,{action:'accept',missionId:def.id},[def]));
 return {region,world,lead,wing:world.pilots.get('wing'),def,run:region.missionGraph.runs[0]};
}
const step=(c,commit)=>advanceMissionSystem(c.region,.1,[c.def],commit);
const ship=(c,group)=>c.world.traffic.find(s=>s.missionGroup===group);
const destroy=s=>{s.hull=0;s.destroyed=true;};

test('failure predicate and alert validation reject invalid text and unavailable groups on any incoming path',()=>{
 const base=definition();assert.doesNotThrow(()=>validateMissionDefinitions([base]));
 for(const change of [d=>delete d.nodes.work.onFailure,d=>d.nodes.work.failWhen={groupDestroyed:'unknown'},d=>d.nodes.work.failWhen={not:{groupDisabled:'unknown'}},d=>d.nodes.work.failWhen={dance:true},...['',' leading','trailing ','x\ny','x'.repeat(241)].map(alert=>d=>{d.nodes.work.alert=alert;})]){
  const d=structuredClone(base);change(d);assert.throws(()=>validateMissionDefinitions([d]),/Mission configuration/);
 }
 const d=definition();d.start='start';d.nodes.start={title:'Select',text:'Choose a path',objective:{type:'choice'},choices:[{id:'yes',label:'Yes',consequence:'Spawn.',next:'work',effects:[spawn('ward')]},{id:'no',label:'No',consequence:'No spawn.',next:'work'}]};
 d.nodes.work.enter=d.nodes.work.enter.filter(e=>e.group!=='ward');assert.throws(()=>validateMissionDefinitions([d]),/failure predicate group unavailable/);
});

test('survival is checked while delivery remains pending and loss wins a simultaneous complete objective',()=>{
 for(const tie of [false,true]){
  const d=definition();d.nodes.work.branches=[{when:{yearAtLeast:2258},next:'success',effects:[{type:'flag',key:'success-branch',value:true}]}];
  const c=setup(d);step(c);assert.equal(c.run.stage,'active');assert.equal(c.lead.account.missionCargo.id,'case');
  if(tie){destroy(ship(c,'foes'));Object.assign(c.lead,{docked:true,portId:'surface'});}
  destroy(ship(c,'ward'));step(c);assert.equal(c.run.stage,'failure');assert.equal(c.lead.account.credits,125);assert.equal(c.lead.account.missionCargo,undefined);assert.equal(c.region.missionGraph.flags['success-branch'],undefined);
  step(c);assert.equal(c.lead.account.credits,125);assert.equal(c.lead.account.missionReceipts.length,1);
 }
});

test('surviving carrier allows ordinary simultaneous delivery and destruction success',()=>{
 const c=setup();destroy(ship(c,'foes'));step(c);assert.equal(c.run.stage,'active');
 Object.assign(c.lead,{docked:true,portId:'surface'});step(c);assert.equal(c.run.stage,'success');assert.equal(c.lead.account.credits,200);assert.equal(c.lead.account.missionCargo,undefined);
});

test('failure also interrupts choice stages and alert follows only the current phase',()=>{
 const d=definition();d.nodes.work.objective={type:'choice'};delete d.nodes.work.onSuccess;d.nodes.work.choices=[{id:'ok',label:'Proceed',consequence:'Continue.',next:'next'}];d.nodes.next={title:'Next',text:'Continue.',objective:{type:'wait',seconds:30},onSuccess:'success'};
 const c=setup(d);assert.equal(missionSystemView(c.region,c.lead,[d]).active.alert,d.nodes.work.alert);
 assert.ok(missionOrder(c.region,c.lead,{action:'choose',runId:c.run.id,choiceId:'ok'},[d]));assert.equal('alert' in missionSystemView(c.region,c.lead,[d]).active,false);
 const other=setup(d);destroy(ship(other,'ward'));step(other);assert.equal(other.run.stage,'failure');assert.equal(missionSystemView(other.region,other.lead,[d]).active,null);
});

test('failure transition rolls back on commit failure and pays once on retry',()=>{
 const c=setup();destroy(ship(c,'ward'));step(c,()=>{throw Error('save unavailable');});
 assert.equal(c.region.missionGraph.runs[0].stage,'active');assert.equal(c.world.pilots.get('lead').account.credits,120);assert.ok(c.world.pilots.get('lead').account.missionCargo);
 step(c);assert.equal(c.region.missionGraph.runs[0].stage,'failure');assert.equal(c.world.pilots.get('lead').account.credits,125);step(c);assert.equal(c.world.pilots.get('lead').account.missionReceipts.length,1);
});

test('a choice arriving before the next tick cannot bypass loss, including after a failed commit',()=>{
 const d=definition();d.nodes.work.objective={type:'choice'};delete d.nodes.work.onSuccess;d.nodes.work.choices=[{id:'ok',label:'Proceed',consequence:'Continue.',next:'success',effects:[{type:'flag',key:'chosen',value:true}]}];
 const c=setup(d);destroy(ship(c,'ward'));
 const order={action:'choose',runId:c.run.id,choiceId:'ok'};
 assert.equal(missionOrder(c.region,c.lead,order,[d],()=>{throw Error('offline');}),false);
 assert.equal(c.region.missionGraph.runs[0].stage,'active');assert.equal(c.world.pilots.get('lead').account.credits,120);assert.equal(c.region.missionGraph.flags.chosen,undefined);
 assert.equal(missionOrder(c.region,c.world.pilots.get('lead'),order,[d]),true);
 assert.equal(c.region.missionGraph.runs[0].stage,'failure');assert.equal(c.region.missionGraph.flags.chosen,undefined);assert.equal(c.world.pilots.get('lead').account.credits,125);
});

test('nested objective hints use separate physical destinations and do not mutate saved state or inventory',()=>{
 const d=definition();d.nodes.work.objective={type:'all',objectives:[{type:'deliver',cargo:'case',systemId:'epsilon',portId:'surface'},{type:'any',objectives:[{type:'destroy',group:'foes'},{type:'wait',seconds:30}]}]};
 const c=setup(d),before=structuredClone({graph:c.region.missionGraph,account:c.lead.account});
 const rows=missionSystemView(c.region,c.lead,[d]).active.objectives;
 assert.deepEqual(rows.map(r=>r.objectiveType),['deliver','destroy','wait']);assert.equal(new Set(rows.map(r=>r.id)).size,3);
 assert.equal(rows[0].systemId,'epsilon');assert.equal(rows[0].siteId,'surface');assert.equal(rows[1].systemId,'epsilon');assert.equal(rows[1].targetId,ship(c,'foes').id);assert.equal('systemId' in rows[2],false);
 assert.deepEqual({graph:c.region.missionGraph,account:c.lead.account},before);
 destroy(ship(c,'foes'));const updated=missionSystemView(c.region,c.lead,[d]).active.objectives;assert.equal(updated[1].status,'complete');assert.equal('systemId' in updated[1],false);
});

test('destroy and scan guidance retains a disabled living target but never selects a wreck',()=>{
 for(const type of ['destroy','scan']){
  const d=definition();d.nodes.work.objective=type==='destroy'?{type,group:'foes'}:{type,group:'foes',systemId:'epsilon',radius:200,duration:3};
  const c=setup(d),foe=ship(c,'foes');foe.disabled=true;
  let row=missionSystemView(c.region,c.lead,[d]).active.objectives[0];assert.equal(row.targetId,foe.id);assert.equal(row.systemId,'epsilon');
  destroy(foe);row=missionSystemView(c.region,c.lead,[d]).active.objectives[0];assert.equal('targetId' in row,false);assert.equal('systemId' in row,false);
 }
});
