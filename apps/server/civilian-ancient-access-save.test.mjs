import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from '../../packages/sim/mission-system.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';
const definition={id:'isolated-credential',version:1,brief:testBrief,kind:'contract',title:'Credential',contact:{name:'Test',role:'Agent',systemId:'epsilon',portId:'station'},premise:'Verification.',stakes:'A personal haven token.',requirements:{},start:'supply',rewards:{credits:0,permits:['haven']},nodes:{supply:{title:'Supply',text:'Supply ore.',objective:{type:'supply',commodityId:'ore',quantity:2,systemId:'epsilon',portId:'surface'},onSuccess:'success'}}};
test('isolated SQLite restart preserves pinned supply, rollback and offline permit settlement exactly once',()=>{
 const name='civilian-access-'+randomBytes(6).toString('hex'),aKey=saveSeatKey(randomBytes(32).toString('hex')),bKey=saveSeatKey(randomBytes(32).toString('hex'));
 let save=openSortieSave(name),region=createRegion();
 const join=(id,key)=>{assert.ok(save.join(region,id,key,id,'meridian-courier'));const p=locate(region,id).pilots.get(id);Object.assign(p,{docked:true,portId:'station'});return p;};
 try{
  let a=join('a',aKey),b=join('b',bKey);a.account.ore=2;initializeMissionSystem(region,[definition]);
  assert.ok(missionOrder(region,a,{action:'accept',missionId:definition.id},[definition],()=>save.commit(region)));let run=region.missionGraph.runs[0];assert.ok(missionOrder(region,b,{action:'join',runId:run.id},[definition],()=>save.commit(region)));
  save.leave(region,b.id);locate(region,b.id).pilots.delete(b.id);save.commit(region);save.leave(region,a.id);save.close();
  save=openSortieSave(name);region=createRegion();save.restore(region);a=join('a2',aKey);run=region.missionGraph.runs[0];const changed=structuredClone(definition);changed.version=2;changed.nodes.supply.objective.quantity=3;
  assert.equal(run.definitionSnapshot.version,1);assert.equal(a.account.ore,2);a.portId='surface';advanceMissionSystem(region,.1,[changed],()=>{throw Error('checkpoint failed');});assert.equal(region.missionGraph.runs[0].stage,'active');assert.equal(a.account.ore,2);
  advanceMissionSystem(region,.1,[changed],()=>save.commit(region));assert.equal(a.account.ore,0);assert.equal(a.account.patrons.haven,true);assert.equal(region.missionGraph.runs[0].members.find(m=>m.id!==a.legalId).paid,false);
  save.leave(region,a.id);save.close();save=openSortieSave(name);region=createRegion();save.restore(region);b=join('b2',bKey);advanceMissionSystem(region,.1,[changed],()=>save.commit(region));assert.equal(b.account.patrons.haven,true);assert.equal(b.account.missionReceipts.length,1);assert.deepEqual(b.account.missionReceipts[0].permitsGranted,['haven']);advanceMissionSystem(region,.1,[changed],()=>save.commit(region));assert.equal(b.account.missionReceipts.length,1);
 }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
});
