import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {flightLoadouts,getFittingOutfit} from './flight-content.mjs';
import {factoryFamily,factoryPartId,coreSlots} from './factory-parts.mjs';
import {dealerOutfits} from './ship-shop.mjs';
import {playerFleetHulls} from './prize-hulls.mjs';
import equipment from './flight-equipment.json' with {type:'json'};

const artDir=new URL('../../apps/client/public/',import.meta.url);
const fileExists=path=>fs.existsSync(new URL(path,artDir));
const hullIds=[...new Set(flightLoadouts.map(fit=>fit.hullId))];
const componentIds=['coilgun','missileRack','houseEmitter','precisionEmitter','heavyParticle','closeEscort','mage_mirage','mage_veil','mage_probe','mage_repair','humanBridge','rangerNeutronHead','rangerFusionHead','rangerScreen'];

test('every Test-mode dealer item, for every hull, has artwork that exists on disk',()=>{
  const seen=new Set();
  for(const hullId of hullIds){
    for(const item of dealerOutfits({hullId},{testMode:true})){
      assert.ok(item.art,item.id+' has no art path ('+hullId+')');
      assert.match(item.art,/^outfit-art\/[\w-]+\.webp$/,item.id);
      assert.ok(fileExists(item.art),item.id+' art file missing: '+item.art);
      if(item.uniqueArt)assert.ok(fileExists(item.uniqueArt),item.id+' unique art file missing: '+item.uniqueArt);
      seen.add(item.id);
    }
  }
  for(const id of componentIds)assert.ok(seen.has(id),id+' is not offered in Test mode');
});

test('the fourteen injected component items carry art on their composed definition',()=>{
  for(const id of componentIds){
    const item=getFittingOutfit(id);
    assert.equal(item?.art,'outfit-art/'+id+'.webp',id);
    assert.ok(fileExists(item.art),id);
    // The six factory guns have Unique grades (and signature images) since 2026-11-27; the mage tools and bridge/head parts have none.
    if(['coilgun','missileRack','houseEmitter','precisionEmitter','heavyParticle','closeEscort'].includes(id)){
      assert.equal(item.uniqueArt,'outfit-art/'+id+'-signature.webp',id);
      assert.ok(fileExists(item.uniqueArt),id+' signature art missing');
    }else assert.equal(item.uniqueArt,undefined,id+' has no Unique grade and no signature image');
  }
});

test('every factory part has art from its hull\u2019s design family',()=>{
  const expected={meridian:'human',kestrel:'human',frontier:'human',aurora:'human',lantern:'human',gantry:'human',swift:'human',
    frazi:'human',sentri:'centauri',sky_serpent:'drazi',flyer:'minbari',nial:'minbari','white-star':'minbari',caravan:'human','vorlon-fighter':'minbari','shadow-fighter':'minbari',technomage:'human','sun-hawk':'drazi'};
  for(const [id,[,,,,family]] of Object.entries(playerFleetHulls))expected[id]=family;
  assert.deepEqual([...hullIds].sort(),Object.keys(expected).sort());
  for(const hullId of hullIds){
    assert.equal(factoryFamily(equipment,hullId),expected[hullId],hullId);
    for(const slot of coreSlots){
      const part=getFittingOutfit(factoryPartId(hullId,slot));
      assert.equal(part.art,'outfit-art/factory-'+slot+'-'+expected[hullId]+'.webp',part.id);
      assert.ok(fileExists(part.art),part.id+' art file missing');
    }
  }
});
