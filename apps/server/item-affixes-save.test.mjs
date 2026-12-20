import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {unlinkSync} from 'node:fs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {describeLoadout,getFittingOutfit,weapons} from '../../packages/sim/flight-content.mjs';
import {hardwareGrades,hardwareInstance,hardwareInstalled} from '../../packages/sim/hardware-inventory.mjs';
import {poolOf} from '../../packages/sim/item-affixes.mjs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';

const grade=id=>hardwareGrades().find(entry=>entry.id===id);

test('item boosts survive a save and restart; old saves read as legacy Rares and rolled loose Uniques',()=>{
  const name='affix-'+randomBytes(10).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let region=createRegion(),save=openSortieSave(name);
  const join=id=>{assert.ok(save.join(region,id,key,'Affix','meridian-courier'));return locate(region,id).pilots.get(id);};
  try{
    let p=join('first');
    Object.assign(p,{portId:'station',docked:true});p.account.credits=1000;
    const stored=[{key:'damage',value:5,main:true},{key:'fireRate',value:6},{key:'range',value:12.5}];
    const boosted=hardwareInstance(grade('pulseHead_r2'),'saved-boosted',{affixes:stored});
    const legacyRare=hardwareInstance(grade('mediumLauncher_r3'),'saved-old-rare',{mode:'legacy'});delete legacyRare.affixes;delete legacyRare.affixVersion;
    const looseUnique=hardwareInstance(grade('surveyLance_u'),'saved-old-unique',{mode:'legacy'});delete looseUnique.affixes;delete looseUnique.affixVersion;
    const fittedUnique=hardwareInstance(grade('courierScreen_u'),'saved-fitted-unique',{mode:'legacy'});
    p.account.items=[boosted,legacyRare,looseUnique,fittedUnique];
    serviceOrder(p,{id:1,action:'fitItem',itemId:fittedUnique.id},region.get('epsilon'));
    assert.ok(hardwareInstalled(p.account,fittedUnique.id),p.account.receipt);
    delete fittedUnique.affixes;delete fittedUnique.affixVersion;
    serviceOrder(p,{id:2,action:'fitItem',itemId:boosted.id},region.get('epsilon'));
    assert.ok(hardwareInstalled(p.account,boosted.id),p.account.receipt);
    const fitId=p.loadoutId;
    save.leave(region,'first');save.close();region=createRegion();
    save=openSortieSave(name);save.restore(region);
    p=join('second');
    const item=id=>p.account.items.find(entry=>entry.id===id);
    assert.deepEqual(item('saved-boosted').affixes,stored,'a stored boost list is kept as saved');
    assert.equal(item('saved-boosted').outfitId,boosted.outfitId);
    assert.equal(p.loadoutId,fitId);
    const gun=describeLoadout(p.loadoutId).primary,plain=weapons[getFittingOutfit('pulseHead').weapon];
    assert.ok(Math.abs(gun.range-plain.range*1.125)<1e-3,'the fitted boosted gun flies with its range boost: '+gun.range);
    assert.equal(gun.damage,plain.damage+5);
    assert.equal(item('saved-old-rare').affixes.length,1,'a Rare without boosts reads as one boost');
    assert.equal(item('saved-old-rare').outfitId,'mediumLauncher_r3');
    assert.equal(item('saved-old-unique').affixes.length,1+poolOf('surveyLance').length,'a loose Unique rolls from its id');
    assert.deepEqual(item('saved-old-unique'),hardwareInstance(grade('surveyLance_u'),'saved-old-unique'));
    assert.equal(item('saved-fitted-unique').outfitId,'courierScreen_u','a fitted legacy Unique stays main-only until unfitted');
    assert.equal(item('saved-fitted-unique').affixes?.length??1,1);
  }finally{
    save.close();
    unlinkSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
  }
});
