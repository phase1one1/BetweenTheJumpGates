import {testBrief} from './test-brief.mjs';
import assert from'node:assert/strict';
import{test}from'node:test';
import{createRegion}from'./regional.mjs';
import{addPilot}from'./flight.mjs';
import{initializeMissionSystem,missionOrder,missionSystemView}from'./mission-system.mjs';
import{validateMissionDefinitions}from'./mission-graph.mjs';
import{legacyMissionDefinitions as missionDefinitions}from'./fixtures/mission-catalog-pre-canon.mjs';

const authored=(id,node,choice)=>missionDefinitions.find(d=>d.id===id).nodes[node].choices.find(c=>c.id===choice);
function definition(when,requirement){return{id:'requirement-review',version:1,brief:testBrief,kind:'arc',title:'A human prerequisite',contact:{name:'Contact',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A prior decision provides one approach.',stakes:'An unconditional alternative remains available.',requirements:{},start:'respond',rewards:{credits:0},nodes:{respond:{title:'Choose an approach',text:'The contact explains what each approach needs.',objective:{type:'choice'},choices:[{id:'guarded',label:'Use earlier support',consequence:'The earlier resource is used.',next:'success',when,...(requirement!==undefined&&{requirement})},{id:'fallback',label:'Use another approach',consequence:'A different route is available.',next:'success'}]}}};}
function context(config){const region=createRegion(),world=region.get('epsilon');addPilot(world,'pilot','Pilot');const pilot=world.pilots.get('pilot');Object.assign(pilot,{docked:true,portId:'station'});initializeMissionSystem(region,[config]);assert.ok(missionOrder(region,pilot,{action:'accept',missionId:config.id},[config]));return{region,pilot,config};}
const action=c=>missionSystemView(c.region,c.pilot,[c.config]).active.actions.find(action=>action.choiceId==='guarded');

test('E06 guard explains the undeclared delivery needed instead of concealing the earlier lawful decision',()=>{
 const requirement='Requires delivering the undeclared copy to independent counsel in “Comms down, Babylon 5”. Registering the full record provides a lawful case instead of this independent evidence chain.';
 const c=context(definition(authored('campaign-nightwatch','door','sources').when,requirement));Object.assign(c.region.missionGraph.flags,{'rusk-record':'official','rusk-evidence-survived':true});assert.equal(action(c).enabled,false);assert.equal(action(c).reason,requirement);
 c.region.missionGraph.flags['rusk-record']='independent';c.region.missionGraph.flags['rusk-evidence-survived']=false;assert.equal(action(c).enabled,false);
 c.region.missionGraph.flags['rusk-evidence-survived']=true;assert.equal(action(c).enabled,true);assert.equal(action(c).reason,undefined);
});

test('all conditions and a lost character retain a concrete requirement without exposing flag names',()=>{
 const requirement='Requires Iona to have survived “A consultation at Medlab” and your assurance that her next decision remains hers.';
 const c=context(definition(authored('campaign-patients','triage','iona').when,requirement));Object.assign(c.region.missionGraph.flags,{'iona-alive':false,'iona-trust':true});assert.equal(action(c).enabled,false);assert.equal(action(c).reason,requirement);assert.ok(!action(c).reason.includes('iona-alive'));
 c.region.missionGraph.flags['iona-alive']=true;c.region.missionGraph.flags['iona-trust']=false;assert.equal(action(c).enabled,false);
 c.region.missionGraph.flags['iona-trust']=true;assert.equal(action(c).enabled,true);
});

test('an any prerequisite discloses both available sources and enables either one',()=>{
 const requirement='Requires a community guarantee or a published wage agreement.';
 const c=context(definition({any:[{flag:'community',equals:true},{flag:'wages',equals:true}]},requirement));assert.equal(action(c).reason,requirement);assert.equal(action(c).enabled,false);
 c.region.missionGraph.flags.wages=true;assert.equal(action(c).enabled,true);assert.equal(action(c).reason,undefined);
});

test('old pinned definitions keep the generic fallback when the current catalog gains a requirement',()=>{
 const c=context(definition({flag:'support',equals:true}));c.config=structuredClone(c.config);c.config.version=2;c.config.nodes.respond.choices[0].requirement='Requires the earlier community guarantee.';
 assert.equal(action(c).enabled,false);assert.equal(action(c).reason,'The required earlier outcome has not occurred.');
});

test('requirement text rejects empty, untrimmed, oversized, control-containing and nontext metadata',()=>{
 for(const requirement of ['', ' Leading space', 'Trailing space ', 'x'.repeat(301), 'Line\nbreak', 'Hidden\u0085control', 4, null])assert.throws(()=>validateMissionDefinitions([definition({flag:'support',equals:true},requirement)]),/Mission configuration/);
 assert.equal(validateMissionDefinitions([definition({flag:'support',equals:true},'Requires the earlier guarantee.')]).length,1);
});
import{advanceMissionSystem}from'./mission-system.mjs';
import{findMissionEntities}from'./mission-scenarios.mjs';

test('every authored guarded choice has a concrete bounded requirement without internal flag names',()=>{
 const guarded=[];
 const flags=when=>when.flag?[when.flag]:[...(when.all??when.any??[])].flatMap(flags);
 for(const story of missionDefinitions)for(const [nodeId,node] of Object.entries(story.nodes))for(const choice of node.choices??[])if(choice.when){guarded.push(story.id+'/'+nodeId+'/'+choice.id);assert.equal(typeof choice.requirement,'string',story.id+'/'+choice.id);assert.ok(choice.requirement.length>20&&choice.requirement.length<=300);for(const flag of flags(choice.when))assert.ok(!choice.requirement.includes(flag),'Internal condition leaked into player text: '+flag);}
 assert.deepEqual(guarded.sort(),['campaign-sanctuary/terms/workers','campaign-nightwatch/door/sources','campaign-patients/triage/iona','campaign-giants/window/network','techno-mage-exodus/home/reference','techno-mage-kindness/reply/family','telepath-home/charter/mutual','culture-house/deeds/narn'].sort());assert.ok(authored('campaign-nightwatch','door','sources').requirement.includes('Orders after midnight'));
});

function forwardingProtection(success,oldPinned=false){
 const region=createRegion(),world=region.get('new_harbor');addPilot(world,'mage-pilot','Pilot');const pilot=world.pilots.get('mage-pilot');Object.assign(pilot,{docked:true,portId:'harbor',x:0,y:0,z:540});
 const definitions=structuredClone(missionDefinitions),exodus=definitions.find(d=>d.id==='techno-mage-exodus');
 if(oldPinned){exodus.version=1;const reference=exodus.nodes.home.choices.find(c=>c.id==='reference');reference.when.all=reference.when.all.filter(when=>!when.completed);delete reference.requirement;}
 const state=initializeMissionSystem(region,definitions);state.year=2259;state.resolved.push('techno-mage-promise');state.flags['mage-promise']='honest';
 assert.ok(missionOrder(region,pilot,{action:'accept',missionId:'techno-mage-audience'},definitions));let run=state.runs.at(-1);assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,choiceId:'protect'},definitions));
 if(success){
  Object.assign(pilot,{docked:false,x:1600,y:120,z:2100});advanceMissionSystem(region,.1,definitions);assert.equal(run.node,'disable');
  for(const ship of findMissionEntities(region,run,'audience-stalker'))Object.assign(ship,{disabled:true,hull:Math.max(1,ship.maxHull*.08),shield:0});advanceMissionSystem(region,.1,definitions);assert.equal(run.node,'reply');
  Object.assign(pilot,{docked:true,portId:'harbor',x:0,y:0,z:540});advanceMissionSystem(region,.1,definitions);assert.equal(run.stage,'success');
 }else{assert.ok(missionOrder(region,pilot,{action:'abandon',runId:run.id},definitions));assert.equal(run.stage,'failure');}
 assert.ok(missionOrder(region,pilot,{action:'accept',missionId:'techno-mage-exodus'},definitions));run=state.runs.at(-1);
 return{region,pilot,state,run};
}

test('successful forwarding protection earns the network reference while intent followed by abandonment does not',()=>{
 for(const success of [false,true]){
  const c=forwardingProtection(success);assert.equal(c.state.flags['mage-audience'],'consent');assert.equal(c.state.completed.includes('techno-mage-audience'),success);
  const active=missionSystemView(c.region,c.pilot,missionDefinitions).active,reference=active.actions.find(a=>a.choiceId==='reference');assert.equal(reference.enabled,success);
  if(!success){assert.ok(reference.reason.includes('successfully protecting'));assert.ok(active.actions.some(a=>a.action==='choose'&&a.choiceId!=='reference'&&a.enabled),'A failed protection still leaves a playable alternative.');}
 }
});

test('the new forwarding success condition does not rewrite an already pinned older operation',()=>{
 const c=forwardingProtection(false,true);assert.equal(c.run.definitionSnapshot.version,1);assert.equal(missionDefinitions.find(d=>d.id==='techno-mage-exodus').version,2);
 const reference=missionSystemView(c.region,c.pilot,missionDefinitions).active.actions.find(a=>a.choiceId==='reference');assert.equal(reference.enabled,true,'The older active definition retains its original guard.');assert.equal(c.run.definitionSnapshot.nodes.home.choices.find(c=>c.id==='reference').when.all.some(when=>when.completed),false);
});
