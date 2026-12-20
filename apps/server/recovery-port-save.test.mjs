import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {confirmRecovery,tick} from '../../packages/sim/flight.mjs';
import {recoverFromNpcDefeat} from '../../packages/sim/flight-combat.mjs';
import {recoveryReadySeconds} from '../../packages/sim/pilot-defeat.mjs';

test('paid recovery survives receipt restart and reopens docked without another deductible',()=>{
 const name='recovery-berth-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));let save=openSortieSave(name),region=createRegion();
 const join=id=>{assert.ok(save.join(region,id,key,'Pilot','meridian-courier'));return locate(region,id).pilots.get(id);};
 try{
  let pilot=join('original'),world=locate(region,pilot.id);Object.assign(pilot,{x:0,y:0,z:190,docked:false,hull:0});pilot.account.credits=120;pilot.account.crates=2;const ammo=pilot.ammo;recoverFromNpcDefeat(world,pilot);pilot.trainingRecoverySeconds=recoveryReadySeconds;assert.equal(pilot.account.credits,108);
  save.leave(region,pilot.id);save.close();save=openSortieSave(name);region=createRegion();save.restore(region);pilot=join('receipt-rejoined');world=locate(region,pilot.id);assert.equal(pilot.trainingRecoverySeconds,recoveryReadySeconds);assert.ok(confirmRecovery(world,pilot.id,1));save.commit(region);save.leave(region,pilot.id);save.close();
  save=openSortieSave(name);region=createRegion();save.restore(region);pilot=join('berthed-rejoined');world=locate(region,pilot.id);assert.equal(pilot.docked,true);assert.equal(pilot.portId,'station');assert.equal(pilot.trainingRecoverySeconds,0);assert.equal(pilot.account.credits,108);assert.equal(pilot.account.recoveryDeductible,12);assert.equal(pilot.account.shipGeneration,1);assert.equal(pilot.account.crates,2);assert.equal(pilot.ammo,ammo);assert.equal(pilot.hull,pilot.maxHull);assert.equal(confirmRecovery(world,pilot.id,1),false);tick(world,.1);assert.equal(pilot.docked,true);
 }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
});
