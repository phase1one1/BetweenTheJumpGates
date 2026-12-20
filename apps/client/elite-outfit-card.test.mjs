import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {describeLoadout,getFittingOutfit} from '../../packages/sim/flight-content.mjs';
import {eliteDesign} from '../../packages/sim/elite-uniques.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {beaconProfile} from '../../packages/sim/hyperspace-beacons.mjs';
import {mageToolProfileForOutfit} from '../../packages/sim/mage-tools.mjs';
import {equipmentArtSelection} from './equipment-art.js';
import {cardModel,tileModel,properties} from './outfit-card-model.mjs';
import {describeWeapon} from '../../packages/sim/catalog-presentation.mjs';

test('Distant Bell shows separate splash and shield-only radii on both surfaces',()=>{
  const outfit=getFittingOutfit('heavyLauncher_e');
  const summary=describeWeapon(outfit.weapon).stats.find(row=>row.label==='Blast and EMP').value;
  assert.match(summary,/352.*650.*EMP.*880.*1,?300.*allies/);
  assert.ok(properties({kind:'weapon',outfit}).includes(summary));
});

const provenance=JSON.parse(readFileSync(new URL('../../assets/source/outfitter-art-provenance.json',import.meta.url),'utf8'));

test('all approved Elite catalogue entries use their own verified art',()=>{
  const entries=provenance.assets.filter(asset=>asset.kind==='elite-unique-outfit');
  assert.equal(entries.length,59);
  for(const entry of entries){
    const design=eliteDesign(entry.baseOutfitId);
    assert.equal(design.name,entry.name,entry.baseOutfitId);
    const selection=equipmentArtSelection(entry.baseOutfitId,{eliteId:design.id});
    assert.equal(selection.asset,'outfit-art/'+entry.file);
    assert.equal(selection.grade,'Elite Unique');
    assert.equal(readFileSync(new URL('public/'+selection.asset,import.meta.url)).subarray(8,12).toString(),'WEBP');
  }
});

test('ship tracking outfits show their own artwork, selected fire and grade-specific signatures',()=>{
  const fit=describeLoadout('vorchan-fleet');
  for(const [id,unique,elite] of [['lumenTurret','Kiln','Violet Hour'],['gridTurret','Long Reach','Linebreaker']]){
    const base=getFittingOutfit(id);
    assert.equal(base.art,'outfit-art/'+id+'.webp');
    assert.equal(base.uniqueArt,'outfit-art/'+id+'-signature.webp');
    const regular=cardModel({id},{fit});
    assert.match(regular.ident,/selected ship/);
    const named=cardModel(hardwareInstance(hardwareGrades().find(g=>g.id===id+'_u'),'locker-'+id),{fit});
    const promoted=cardModel({id:id+'_e'},{fit});
    assert.ok(named.name.includes(unique),named.name);
    if(unique==='Kiln')assert.ok(named.boosts.includes('+60% armor damage'));
    assert.match(named.signature,/Signature/);
    assert.equal(promoted.name,elite);
    assert.notEqual(promoted.signature,named.signature);
    assert.equal(promoted.signature,'Signature · '+eliteDesign(id).signature.text);
    assert.equal(promoted.ident,regular.ident);
  }
});

test('Elite and ordinary Unique cards retain distinct name, fit, and signature',()=>{
  const fit=describeLoadout('meridian-courier');
  const pilot={loadoutId:fit.id,account:{items:[],training:{ranks:{'shield-1':1}}}};
  const option={fit,pilot,testMode:true};
  const design=eliteDesign('compactScreen');
  assert.ok(getFittingOutfit(design.id),'the real fit resolver recognises the Elite hardware');
  const elite=cardModel({id:design.id},option);
  assert.equal(elite.name,'Orion Surge Cage');
  assert.equal(elite.gradeLabel,'Elite Unique');
  assert.equal(elite.type,'Elite Unique shield');
  assert.deepEqual(elite.boosts,[design.boost]);
  assert.equal(elite.tradeoff,design.tradeoff);
  assert.equal(elite.signature,'Signature · '+design.signature.text);
  assert.equal(elite.skillInteraction,design.skills);
  assert.ok(elite.training?.rows.some(row=>row.coreKey==='shield'&&row.effective>row.fitted));

  const base=getFittingOutfit('compactScreen');
  const ordinary=cardModel({id:'compactScreen_u'},option);
  assert.equal(ordinary.gradeLabel,'Unique');
  assert.notEqual(ordinary.signature,elite.signature);
  assert.equal(ordinary.tradeoff,undefined);
  assert.equal(equipmentArtSelection(base.id,{base}).asset,base.art);
  assert.equal(equipmentArtSelection(base.id,{base,modifiedId:'compactScreen_u'}).asset,base.uniqueArt);
});

test('an Elite auxiliary with the ordinary template shows its own name, line and art',()=>{
  const design=eliteDesign('focus');
  const item={id:'outfit-1',category:'auxiliary',template:'focus',eliteId:design.id,rarity:'Elite Unique'};
  const card=cardModel(item);
  assert.equal(card.type,'Elite Unique auxiliary');
  assert.match(tileModel(item).title,/^Broadside Focus Sleeve · Elite Unique$/);
  assert.equal(card.signature,'Signature · '+design.signature.text);
  assert.equal(equipmentArtSelection(item.template,item).asset,design.art);
});

test('Farpost and Elite mage stats use their actual runtime profiles',()=>{
  const farpost=cardModel({id:'navBeaconLauncher_e'});
  const kit=beaconProfile('navBeaconLauncher_e');
  assert.deepEqual(Object.fromEntries(farpost.stats.map(row=>[row.key,row.value])),{range:kit.rangeM/1000,carry:kit.max,cycle:kit.cooldownSeconds});
  const probe=cardModel({id:'mage_probe_e'});
  assert.equal(probe.name,'Peering Hand Drone');
  const tool=mageToolProfileForOutfit('mage_probe_e');
  assert.deepEqual(Object.fromEntries(probe.stats.map(row=>[row.key,row.value])),{charges:tool.charges,cooldown:tool.cooldownMs/1000,duration:tool.durationMs/1000});
  assert.doesNotMatch(probe.ident??'',/not yet active/i);
});
