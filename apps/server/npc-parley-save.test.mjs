import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {rm} from 'node:fs/promises';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {launchRaider} from '../../packages/sim/raider-encounters.mjs';
import {negotiateWithdrawal} from '../../packages/sim/npc-parley.mjs';

test('a paid raider and its pilot balance survive a saved host restart together',async()=>{
  const name='parley-'+randomUUID().slice(0,18),key=saveSeatKey('a'.repeat(64));
  let save=openSortieSave(name),region=createRegion();
  try{
    save.join(region,'first',key,'Pilot','meridian-courier');
    const world=region.get('epsilon'),pilot=world.pilots.get('first');
    const balance=pilot.account.credits;
    launchRaider(world,pilot);
    const [ship]=world.raiders;
    const offer=negotiateWithdrawal(world,pilot,{kind:'traffic',id:ship.id}).withdrawalOffer;
    negotiateWithdrawal(world,pilot,{...offer,action:'pay-withdrawal'},Date.now(),()=>save.commit(region));
    await save.close();
    save=openSortieSave(name);region=createRegion();save.restore(region);
    save.join(region,'returned',key,'Pilot','meridian-courier');
    const restored=region.get('epsilon'),payer=restored.pilots.get('returned');
    assert.equal(payer.account.credits,balance-offer.price);
    assert.equal(restored.raiders[0].withdrawal,'approach');
    assert.equal(restored.raiders[0].aggressor,null);
    launchRaider(restored,payer);
    assert.equal(new Set(restored.raiders.map(c=>c.id)).size,2);
  }finally{
    await save.close();
    await rm(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});
  }
});
