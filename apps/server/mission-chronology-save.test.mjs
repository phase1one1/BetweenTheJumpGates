import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from '../../packages/sim/mission-system.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';

function definition(modern){return {id:'era-save',version:modern?2:1,brief:testBrief,kind:'campaign',title:'Saved era',contact:{name:'A',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A test.',stakes:'A test.',requirements:{minYear:2258},...(modern&&{resolutionYear:2259}),start:'work',rewards:{credits:80},nodes:{work:{title:'Work',text:'Work.',objective:{type:'wait',seconds:10},onSuccess:'success',onFailure:'failure'}}};}
test('saved old and new definitions keep their pinned cancellation chronology and pay no success fee after restart',()=>{
 for(const modern of [false,true]){
  const name='chronology-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));let save=openSortieSave(name),region=createRegion();
  const original=definition(modern),replacement=definition(!modern);replacement.version=3;
  const join=id=>{assert.ok(save.join(region,id,key,'Pilot','meridian-courier'));return locate(region,id).pilots.get(id);};
  try{
   let p=join('one');Object.assign(p,{docked:true,portId:'station'});initializeMissionSystem(region,[original]);assert.ok(missionOrder(region,p,{action:'accept',missionId:original.id},[original],()=>save.commit(region)));
   save.leave(region,p.id);save.close();save=openSortieSave(name);region=createRegion();save.restore(region);p=join('two');const run=region.missionGraph.runs[0];
   assert.equal(run.definitionSnapshot.version,original.version);assert.ok(missionOrder(region,p,{action:'abandon',runId:run.id},[replacement],()=>save.commit(region)));
   assert.equal(region.missionGraph.year,modern?2259:2258);assert.equal(run.stage,'failure');assert.equal(p.account.credits,120);
   save.leave(region,p.id);save.close();save=openSortieSave(name);region=createRegion();save.restore(region);p=join('three');advanceMissionSystem(region,.1,[replacement],()=>save.commit(region));
   assert.equal(region.missionGraph.year,modern?2259:2258);assert.equal(p.account.credits,120);assert.equal(p.account.missionReceipts.length,1);assert.equal(region.missionGraph.completed.includes(original.id),false);
  }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
 }
});
