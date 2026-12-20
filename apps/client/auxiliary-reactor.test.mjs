import assert from 'node:assert/strict';
import test from 'node:test';
import {describeLoadout,getFittingOutfit,replacementFit} from '../../packages/sim/flight-content.mjs';
import {auxiliaryReactorSlot as auxiliary} from '../../packages/sim/systems-stock.mjs';
import {cardModel} from './outfit-card-model.mjs';
import {compatibleWithOutfitterSlot} from './outfitter-fit-filter.mjs';
import {installPlan} from './outfitter-install-plan.mjs';
import {unfitPlan} from './outfitter-slot-actions.mjs';

const capital=describeLoadout('omega-fleet');
const core=getFittingOutfit('fusionReactor');
const reactor={id:'owned-core',outfitId:core.id,name:core.name,template:'hardware'};

test('reactor filtering and installation route to the selected bay',()=>{
  const pilot={account:{items:[reactor]}};
  assert.equal(compatibleWithOutfitterSlot(capital,pilot,reactor,'reactor'),true);
  assert.equal(compatibleWithOutfitterSlot(capital,pilot,reactor,auxiliary),true);
  assert.equal(compatibleWithOutfitterSlot(capital,pilot,reactor,'auxiliary'),false);
  assert.equal(compatibleWithOutfitterSlot(capital,pilot,{id:'omegaFactoryReactor'},auxiliary),false);
  assert.deepEqual(installPlan(capital,reactor),{kind:'dialog',reason:'pick'});
  assert.deepEqual(installPlan(capital,reactor,'reactor'),{kind:'direct',mountId:'reactor'});
  assert.deepEqual(installPlan(capital,reactor,auxiliary),{kind:'direct',mountId:auxiliary});
  const fitted=replacementFit(capital,core.id,auxiliary);
  pilot.account.hardwareMounts={[auxiliary]:{itemId:reactor.id,mount:auxiliary}};
  assert.equal(unfitPlan(pilot,fitted,auxiliary).kind,'item');
  assert.equal(unfitPlan(pilot,fitted,'reactor').kind,'core');
});

test('auxiliary reactor card displays installed or projected output and main-only signatures',()=>{
  const main=replacementFit(capital,'houseReactor');
  const elite=getFittingOutfit('houseReactor_e');
  const projected=cardModel(elite,{fit:main,mountId:auxiliary});
  const fitted=replacementFit(main,elite.id,auxiliary);
  assert.equal(projected.slot,'Auxiliary reactor');
  assert.equal(projected.massKg,elite.massKg);
  assert.equal(projected.stats[0].text,'14.25 MW');
  assert.equal(projected.stats[1].value,fitted.drive.reactorAvailableW/1e6);
  assert.equal(projected.comparison.fit.after,fitted.massKg);
  assert.match(projected.ident,/50% of the upgrade’s bonus output/);
  assert.equal(projected.signature,'Signature activates in the main reactor bay.');
  const installed=cardModel(elite,{fit:fitted,mountId:auxiliary,installed:true});
  assert.deepEqual(installed.stats,projected.stats);
  assert.equal(cardModel(core,{fit:fitted,mountId:'reactor'}).stats[0].value,
    replacementFit(fitted,core.id,'reactor').drive.reactorAvailableW/1e6);
});
