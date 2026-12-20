import {testBrief} from '../../packages/sim/test-brief.mjs';
import assert from'node:assert/strict';
import{test}from'node:test';
import{randomBytes}from'node:crypto';
import{rmSync}from'node:fs';
import{openSortieSave,saveSeatKey}from'./sortie-save.mjs';
import{createRegion,locate}from'../../packages/sim/regional.mjs';
import{initializeMissionSystem,missionOrder,advanceMissionSystem}from'../../packages/sim/mission-system.mjs';
import{legacyMissionDefinitions as missionDefinitions}from'../../packages/sim/fixtures/mission-catalog-pre-canon.mjs';

test('actual E03 remote-coordinator pickup and local custody survive checkpoint retry and saved reopen',()=>{
 const name='physical-pickup-'+randomBytes(6).toString('hex'),leadKey=saveSeatKey(randomBytes(32).toString('hex')),wingKey=saveSeatKey(randomBytes(32).toString('hex'));
 let save=openSortieSave(name),region=createRegion();
 const join=(id,key)=>{assert.ok(save.join(region,id,key,id,'meridian-courier'));return locate(region,id).pilots.get(id);};
 try{
  let lead=join('coordinator',leadKey),wing=join('collector',wingKey);for(const p of [lead,wing])Object.assign(p,{docked:true,portId:'station'});
  initializeMissionSystem(region,missionDefinitions).resolved.push('campaign-passenger');
  const commit=()=>save.commit(region);assert.ok(missionOrder(region,lead,{action:'accept',missionId:'campaign-orders'},missionDefinitions,commit));let run=region.missionGraph.runs[0];assert.ok(missionOrder(region,wing,{action:'join',runId:run.id},missionDefinitions,commit));
  region.get('epsilon').pilots.delete(wing.id);region.get('new_harbor').pilots.set(wing.id,wing);Object.assign(wing,{docked:true,portId:'harbor',x:0,y:0,z:540});
  advanceMissionSystem(region,.1,missionDefinitions,()=>{throw Error('checkpoint unavailable');});assert.equal(region.missionGraph.runs[0].node,'collect');assert.equal(lead.account.missionCargo,undefined);assert.equal(wing.account.missionCargo,undefined);
  advanceMissionSystem(region,.1,missionDefinitions,commit);run=region.missionGraph.runs[0];assert.equal(run.node,'news');assert.equal(run.pickup.actor,wingKey);assert.equal(run.pickup.portId,'harbor');assert.equal(run.cargo['orders-record'].carrier,wingKey);assert.equal(lead.account.missionCargo,undefined);assert.equal(wing.account.missionCargo.id,'orders-record');
  save.leave(region,lead.id);save.leave(region,wing.id);save.close();save=openSortieSave(name);region=createRegion();save.restore(region);lead=join('returned-owner',leadKey);wing=join('returned-collector',wingKey);run=region.missionGraph.runs[0];
  assert.equal(locate(region,lead.id).systemId,'epsilon');assert.equal(locate(region,wing.id).systemId,'new_harbor');assert.equal(lead.account.missionCargo,undefined);assert.equal(wing.account.missionCargo.carrier,wingKey);assert.equal(run.pickup.actor,wingKey);assert.equal(run.cargo['orders-record'].carrier,wingKey);
  advanceMissionSystem(region,.1,missionDefinitions,commit);assert.equal(wing.account.missionCargo.id,'orders-record');assert.equal(lead.account.missionCargo,undefined);
 }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
});

test('an older pinned run without pickup metadata infers the proven dock berth after saved reopen',()=>{
 const definition={id:'old-physical-pickup',version:1,brief:testBrief,kind:'arc',title:'Older collection',contact:{name:'Issuer',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Collect a physical packet at Harbor.',stakes:'The collector needs one hold unit.',requirements:{},start:'collect',rewards:{credits:10},nodes:{
 collect:{title:'Dock at Harbor',text:'The clerk has the packet.',objective:{type:'dock',systemId:'new_harbor',portId:'harbor'},onSuccess:'authorize'},
 authorize:{title:'Authorize collection',text:'A joined captain can sign; the local ship receives it.',objective:{type:'choice'},choices:[{id:'take',label:'Collect',consequence:'The docked collector loads one packet.',next:'return',effects:[{type:'cargo',id:'packet',name:'Packet',quantity:1}]}]},
 return:{title:'Return physically',text:'The carrier returns.',objective:{type:'deliver',cargo:'packet',systemId:'epsilon',portId:'station'},onSuccess:'success',onFailure:'failure'}
 }};
 const name='old-pickup-'+randomBytes(6).toString('hex'),leadKey=saveSeatKey(randomBytes(32).toString('hex')),wingKey=saveSeatKey(randomBytes(32).toString('hex'));let save=openSortieSave(name),region=createRegion();
 const join=(id,key)=>{assert.ok(save.join(region,id,key,id,'meridian-courier'));return locate(region,id).pilots.get(id);};
 try{
  let lead=join('old-lead',leadKey),wing=join('old-wing',wingKey);for(const p of [lead,wing])Object.assign(p,{docked:true,portId:'station'});initializeMissionSystem(region,[definition]);missionOrder(region,lead,{action:'accept',missionId:definition.id},[definition]);let run=region.missionGraph.runs[0];missionOrder(region,wing,{action:'join',runId:run.id},[definition]);region.get('epsilon').pilots.delete(wing.id);region.get('new_harbor').pilots.set(wing.id,wing);Object.assign(wing,{docked:true,portId:'harbor'});advanceMissionSystem(region,.1,[definition]);assert.equal(run.node,'authorize');delete run.pickup;for(const event of run.history)delete event.completed;
  save.leave(region,lead.id);save.leave(region,wing.id);save.close();save=openSortieSave(name);region=createRegion();save.restore(region);lead=join('new-lead',leadKey);wing=join('new-wing',wingKey);run=region.missionGraph.runs[0];
  const replacement=structuredClone(definition);replacement.version=2;replacement.nodes.authorize.choices[0].id='new-choice';
  assert.ok(missionOrder(region,lead,{action:'choose',runId:run.id,choiceId:'take'},[replacement],()=>save.commit(region)));assert.equal(lead.account.missionCargo,undefined);assert.equal(wing.account.missionCargo.id,'packet');assert.equal(run.cargo.packet.carrier,wingKey);assert.equal(run.definitionSnapshot.version,1);
 }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
});
