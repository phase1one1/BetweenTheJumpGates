import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {unlinkSync} from 'node:fs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {describeLoadout,resolvePilotLoadout} from '../../packages/sim/flight-content.mjs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';

// A Meridian whose stock hardpoints were both unfitted (flank Guardian out, chin factory Lumen out) round-trips
// through SQLite, and the hull-issued guns come back as ordinary locker items that can be fitted again.
test('a ship with empty stock hardpoints and issued factory items survives SQLite reopen and refits',()=>{
  const name='empty-'+randomBytes(10).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let region=createRegion(),save=openSortieSave(name);
  const join=id=>{assert.ok(save.join(region,id,key,'Empty','meridian-courier'));return locate(region,id).pilots.get(id);};
  const reopen=(id,next)=>{save.leave(region,id);save.close();region=createRegion();save=openSortieSave(name);save.restore(region);return join(next);};
  try{
    let p=join('first'),world=locate(region,'first'),seq=0;
    world.testMode=true;
    Object.assign(p,{docked:true,portId:'station'});p.account.credits=0;
    const order=(action,fields={})=>serviceOrder(p,{id:++seq,action,...fields},world);
    order('buyOutfit',{outfitId:'defenseLaser'});
    const guardian=p.account.hardwareMounts.flank.itemId;
    order('storeItem',{itemId:guardian});
    order('storeFactory',{mountId:'chin'});
    assert.match(p.account.receipt,/hardpoint is empty/);
    let fit=resolvePilotLoadout(p);
    assert.equal(fit.primary,undefined);assert.equal(fit.secondary,undefined);
    assert.deepEqual([fit.weaponGroups.primary.length,fit.weaponGroups.secondary.length],[0,0]);
    assert.equal(p.maxAmmo,0);
    const issued=p.account.items.filter(item=>item.factoryIssue).map(item=>item.outfitId).sort();
    assert.deepEqual(issued,['coilgun','laserHead']);
    const loadoutId=p.loadoutId;
    p=reopen('first','second');
    assert.equal(p.loadoutId,loadoutId,'the empty-hardpoint loadout id is saved verbatim');
    fit=resolvePilotLoadout(p);
    assert.ok(fit,'the saved empty-hardpoint ship resolves');
    assert.equal(fit.weaponGroups.primary.length+fit.weaponGroups.secondary.length,0);
    assert.deepEqual(p.account.items.filter(item=>item.factoryIssue).map(item=>item.outfitId).sort(),['coilgun','laserHead']);
    assert.equal(p.account.factoryIssued[p.account.activeShipId],2);
    // Fit both factory guns back from the locker: the stock fit returns and nothing is duplicated.
    world=locate(region,'second');world.testMode=true;Object.assign(p,{docked:true,portId:'station'});
    for(const item of p.account.items.filter(entry=>entry.factoryIssue))serviceOrder(p,{id:++seq+10,action:'fitItem',itemId:item.id},world);
    assert.equal(p.loadoutId,'meridian-courier');
    p=reopen('second','third');
    assert.equal(p.loadoutId,'meridian-courier');assert.equal(describeLoadout(p.loadoutId).secondary.id,'rail');
    assert.equal(p.account.items.filter(item=>item.outfitId==='coilgun'||item.outfitId==='laserHead').length,2);
  }finally{
    save.close();
    unlinkSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
  }
});
