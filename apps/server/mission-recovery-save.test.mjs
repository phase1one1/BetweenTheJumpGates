import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from '../../packages/sim/mission-system.mjs';
import {boardPirate,advanceBoarding} from '../../packages/sim/boarding.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';

const definition={id:'recovery-save-test',version:1,brief:testBrief,kind:'arc',title:'Recovery',contact:{name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A courier needs help.',stakes:'The shipment can be lost.',requirements:{},start:'escort',rewards:{credits:0},nodes:{
  escort:{title:'Cover',text:'Cover the courier.',enter:[{type:'spawn',group:'courier',systemId:'epsilon',position:[0,0,800],ships:[{hullId:'cargo',role:'freighter',disabled:true}],hostile:false}],objective:{type:'escort',group:'courier',systemId:'epsilon',destination:[0,0,1800],radius:250,minSurvivors:1},onSuccess:'success',onDisabled:'recover',onFailure:'failure'},
  recover:{title:'Recover',text:'Collect the case.',objective:{type:'recover',group:'courier',cargo:{id:'case',name:'Case',quantity:1}},onSuccess:'deliver',onFailure:'failure'},
  deliver:{title:'Deliver',text:'Bring the case in.',objective:{type:'deliver',cargo:'case',systemId:'epsilon',portId:'station'},onSuccess:'success',onFailure:'failure'}
}};
test('recovery checkpoint rolls back and its exact carrier and receipt survive save reopen',()=>{
 const name='mission-recovery-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
 let save=openSortieSave(name),region=createRegion();
 const join=id=>{assert.ok(save.join(region,id,key,id,'meridian-courier'));return locate(region,id).pilots.get(id);};
 try{
  let pilot=join('first');Object.assign(pilot,{docked:true,portId:'station'});initializeMissionSystem(region,[definition]);
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id},[definition],()=>save.commit(region)));
  advanceMissionSystem(region,.1,[definition],()=>save.commit(region));let run=region.missionGraph.runs[0];assert.equal(run.node,'recover');
  let world=region.get('epsilon'),ship=world.traffic.find(row=>row.id===run.groups.courier.ids[0]);Object.assign(pilot,{docked:false,portId:null,x:ship.x,y:ship.y,z:ship.z,speed:0});
  boardPirate(world,pilot,{action:'plunder',targetId:ship.id},0);assert.equal(ship.boardingState,'boarding');
  assert.throws(()=>advanceBoarding(world,()=>{throw Error('checkpoint failed');},4000),/checkpoint failed/);
  run=region.missionGraph.runs[0];assert.equal(run.cargo.case,undefined);assert.equal(pilot.account.missionCargo,undefined);assert.equal(ship.boardingState,'disabled');
  boardPirate(world,pilot,{action:'plunder',targetId:ship.id},5000);advanceBoarding(world,()=>save.commit(region),9000);
  assert.equal(pilot.account.missionCargo.id,'case');assert.equal(run.recoveryReceipts.length,1);
  save.leave(region,pilot.id);save.close();save=openSortieSave(name);region=createRegion();save.restore(region);pilot=join('returned');run=region.missionGraph.runs[0];world=region.get('epsilon');ship=world.traffic.find(row=>row.id===run.groups.courier.ids[0]);
  assert.equal(pilot.account.missionCargo.carrier,key);assert.equal(run.cargo.case.carrier,key);assert.equal(run.recoveryReceipts.length,1);assert.equal(ship.boardingState,'recovered');
  advanceMissionSystem(region,.1,[definition],()=>save.commit(region));assert.equal(run.node,'deliver');
  Object.assign(pilot,{docked:true,portId:'station'});advanceMissionSystem(region,.1,[definition],()=>save.commit(region));assert.equal(run.stage,'success');assert.equal(pilot.account.missionCargo,undefined);
 }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
});
