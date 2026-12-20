import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {rm} from 'node:fs/promises';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {launchFrontierEncounter} from '../../packages/sim/frontier-encounters.mjs';
import {stepDistress,distressHail} from '../../packages/sim/distress-rescue.mjs';

test('freighter, surviving raiders, advance payment and rescue contract reopen together',async()=>{
  const name='rescue-'+randomUUID().slice(0,18),key=saveSeatKey('f'.repeat(64));
  let save=openSortieSave(name),region=createRegion();
  try{
    save.join(region,'initial',key,'Outrider','meridian-courier');
    const world=region.get('epsilon'),pilot=world.pilots.get('initial');
    pilot.x=8200;
    const event=launchFrontierEncounter(world,pilot,'distress',()=>.3);
    stepDistress(world,event,1/30);
    const order={kind:'traffic',id:event.freighterId,eventId:event.id,action:'rescue-advance'};
    const before=pilot.account.credits;
    distressHail(world,pilot,order,()=>save.commit(region));
    assert.equal(pilot.account.credits,before+20);
    const raider=world.raiders.find(c=>event.attackerIds.includes(c.id));
    raider.hull-=14;save.commit(region);
    await save.close();save=openSortieSave(name);region=createRegion();save.restore(region);
    save.join(region,'reconnected',key,'Outrider','meridian-courier');
    const restored=region.get('epsilon'),returning=restored.pilots.get('reconnected');
    assert.equal(restored.frontierEncounter.id,event.id);
    assert.equal(restored.frontierSequence,1);
    assert.equal(restored.raiders.find(c=>c.id===raider.id).hull,raider.hull);
    assert.equal(restored.raiders.find(c=>c.id===event.freighterId).name,event.rescue.shipName);
    distressHail(restored,returning,order,()=>save.commit(region));
    assert.equal(returning.account.credits,before+20);
  }finally{
    await save.close();
    await rm(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});
  }
});
