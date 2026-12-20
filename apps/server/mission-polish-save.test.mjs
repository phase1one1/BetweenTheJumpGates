import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';

function definition(modern){return {id:'save-polish',version:modern?2:1,brief:testBrief,kind:'campaign',title:'Saved rescue',contact:{name:'A',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Rescue.',stakes:'A carrier may be lost.',requirements:{},start:'work',rewards:{credits:80,failureCredits:5},nodes:{work:{title:'Defend',text:'Defend the carrier.',objective:{type:'wait',seconds:20},onSuccess:'success',onFailure:'failure',enter:[{type:'spawn',group:'ward',systemId:'epsilon',position:[2000,0,2000],ships:[{hullId:'starfury',role:'ward'}]}],...(modern&&{alert:'Carrier under attack.',failWhen:{groupDestroyed:'ward'}})}}};}

test('serialized old and new pinned operations retain their own failure and alert policy across catalog changes',()=>{
 for(const modern of [false,true]){
  const name='mission-polish-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let save=openSortieSave(name),region=createRegion();const original=definition(modern),replacement=definition(!modern);replacement.version=modern?3:2;
  const join=id=>{assert.ok(save.join(region,id,key,'Carrier','meridian-courier'));return locate(region,id).pilots.get(id);};
  try{
   let pilot=join('first');Object.assign(pilot,{docked:true,portId:'station'});initializeMissionSystem(region,[original]);
   assert.ok(missionOrder(region,pilot,{action:'accept',missionId:original.id},[original],()=>save.commit(region)));
   save.leave(region,pilot.id);save.close();save=openSortieSave(name);region=createRegion();save.restore(region);pilot=join('rejoined');
   const run=region.missionGraph.runs[0];assert.equal(run.definitionSnapshot.version,original.version);
   const active=missionSystemView(region,pilot,[replacement]).active;assert.equal(active.alert,modern?'Carrier under attack.':undefined);
   const ward=region.get('epsilon').traffic.find(ship=>ship.missionGroup==='ward');ward.hull=0;ward.destroyed=true;
   advanceMissionSystem(region,.1,[replacement],()=>save.commit(region));assert.equal(run.stage,modern?'failure':'active');
   if(!modern){advanceMissionSystem(region,20,[replacement],()=>save.commit(region));assert.equal(run.stage,'success');}
   const expected=modern?125:200;assert.equal(pilot.account.credits,expected);
   save.leave(region,pilot.id);save.close();save=openSortieSave(name);region=createRegion();save.restore(region);pilot=join('again');
   advanceMissionSystem(region,.1,[replacement],()=>save.commit(region));assert.equal(pilot.account.credits,expected);assert.equal(pilot.account.missionReceipts.length,1);
  }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
 }
});
