import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {rm} from 'node:fs/promises';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {advanceBountyHunters} from '../../packages/sim/bounty-hunters.mjs';
import {moveAlertTraffic} from '../../packages/sim/flight-traffic.mjs';

test('a saved warrant flight follows its pilot across a seat change and reserves distinct later prize IDs',async()=>{
  const name='warrant-'+randomUUID().slice(0,18),key=saveSeatKey('a'.repeat(64));
  let save=openSortieSave(name),region=createRegion();
  try{
    save.join(region,'old-seat',key,'Pilot','meridian-courier');
    let world=region.get('epsilon'),pilot=world.pilots.get('old-seat');
    Object.assign(pilot,{x:4800,y:100,z:2100});
    pilot.account.localHeat={epsilon:3};
    advanceBountyHunters(world,45,moveAlertTraffic,()=>0);
    const first=world.raiders[0].id;
    save.commit(region);
    await save.close();
    save=openSortieSave(name);region=createRegion();save.restore(region);
    world=region.get('epsilon');
    advanceBountyHunters(world,.05,moveAlertTraffic);
    save.join(region,'new-seat',key,'Pilot','meridian-courier');
    pilot=world.pilots.get('new-seat');
    advanceBountyHunters(world,.05,moveAlertTraffic);
    assert.equal(world.raiders[0].aggressor,'new-seat');
    assert.equal(world.raiders[0].id,first);
    assert.equal(pilot.account.bountyChecks.epsilon,180);
    world.raiders[0].withdrawal='approach';
    advanceBountyHunters(world,180,moveAlertTraffic,()=>0);
    assert.notEqual(world.raiders[1].id,first);
  }finally{
    await save.close();
    await rm(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});
  }
});
