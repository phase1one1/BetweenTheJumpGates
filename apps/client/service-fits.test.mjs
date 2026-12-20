import test from 'node:test';
import assert from 'node:assert/strict';
import {describeLoadout,flightLoadouts} from '../../packages/sim/flight-content.mjs';
import {serviceFitRequirement} from '../../packages/sim/service-fit.mjs';
import {createWorld,addPilot} from '../../packages/sim/flight.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {refitOrder,serviceFitOffers,serviceFitSummary,serviceLoadoutsFor} from './service-fits.mjs';

const pilotOf=(loadoutId,account={})=>({loadoutId,account:{credits:1000,patrons:{},hardwareMounts:{},items:[],...account}});
const ids=offers=>offers.map(offer=>offer.id);

test('the offers per hull are the service loadouts of that hull, and a hull with none gets none',()=>{
  assert.deepEqual(ids(serviceFitOffers(pilotOf('meridian-courier'),{refitPrice:40})),
    ['vorlon-service-fit','shadow-service-fit','mage-service-fit','mage-mirage','mage-veil','mage-probe','mage-repair']);
  assert.deepEqual(ids(serviceFitOffers(pilotOf('kestrel-interceptor'),{refitPrice:40})),
    ['mage-kestrel-mirage','mage-kestrel-veil','mage-kestrel-probe','mage-kestrel-repair']);
  assert.deepEqual(ids(serviceFitOffers(pilotOf('frontier-hauler'),{refitPrice:40})),
    ['mage-frontier-mirage','mage-frontier-veil','mage-frontier-probe','mage-frontier-repair']);
  assert.deepEqual(serviceFitOffers(pilotOf('swift-standard'),{refitPrice:40}),[]);
  assert.deepEqual(serviceFitOffers(pilotOf('white-star-ranger'),{refitPrice:40}),[]);
  assert.deepEqual(serviceFitOffers(undefined),[]);
  // Every gated loadout is listed for exactly its own hull.
  const gated=flightLoadouts.filter(fit=>fit.requiredEarned);
  assert.equal(gated.length,15);
  for(const hullId of new Set(gated.map(fit=>fit.hullId)))
    assert.deepEqual(serviceLoadoutsFor(hullId).map(fit=>fit.id),gated.filter(fit=>fit.hullId===hullId).map(fit=>fit.id));
});

test('without the permit a fit is locked and says which story scene opens it; the permit opens only its own fits',()=>{
  const none=serviceFitOffers(pilotOf('meridian-courier'),{refitPrice:40});
  for(const offer of none){
    assert.equal(offer.locked,true,offer.id);assert.equal(offer.available,false,offer.id);
    const gate=flightLoadouts.find(fit=>fit.id===offer.id).requiredEarned;
    assert.equal(offer.requirement,serviceFitRequirement(gate));assert.equal(offer.reason,offer.requirement);
  }
  assert.match(none.find(offer=>offer.id==='mage-service-fit').requirement,/The Geometry of Shadows/);
  assert.match(none.find(offer=>offer.id==='vorlon-service-fit').requirement,/Who are you\?/);
  const state=patrons=>Object.fromEntries(serviceFitOffers(pilotOf('meridian-courier',{patrons}),{refitPrice:40}).map(offer=>[offer.id,offer.locked?'locked':offer.available?'available':'blocked']));
  const haven=state({haven:true});
  assert.equal(haven['mage-service-fit'],'available');assert.equal(haven['mage-veil'],'available');
  assert.equal(haven['vorlon-service-fit'],'locked');assert.equal(haven['shadow-service-fit'],'locked');
  assert.equal(state({compact:'vorlon'})['vorlon-service-fit'],'available');
  assert.equal(state({compact:'vorlon'})['shadow-service-fit'],'locked');
  assert.equal(state({compact:'shadow'})['shadow-service-fit'],'available');
  assert.equal(state({compact:'shadow'})['mage-service-fit'],'locked');
  // The old "earned" record no longer counts.
  assert.equal(state({earned:['mage-service-fit']})['mage-service-fit'],'locked');
});

test('an available offer names its price, parts and changes; the order is the existing refit order',()=>{
  const [offer]=serviceFitOffers(pilotOf('meridian-courier',{patrons:{haven:true}}),{refitPrice:40}).filter(entry=>entry.id==='mage-mirage');
  assert.equal(offer.available,true);assert.equal(offer.price,40);assert.equal(offer.priceText,'40 cr');
  assert.deepEqual(refitOrder(offer),{action:'refit',loadoutId:'mage-mirage'});
  assert.ok(offer.parts.some(part=>part.id==='mage_mirage'&&part.slot==='Mage tool'));
  assert.ok(offer.parts.every(part=>!/factory/i.test(part.name)),'factory parts are not listed');
  assert.ok(offer.changes.some(line=>/^Primary weapon · .+ → /.test(line)),offer.changes.join(' | '));
  assert.ok(offer.changes.some(line=>/Mage tool · empty → /.test(line)));
  // Courier fit parts that are already fitted do not appear as changes.
  assert.ok(offer.changes.every(line=>!/Drive|Reactor|Thrusters/.test(line)));
});

test('Test mode refits are free; a berth without refits offers none; credits and ship state block the button with a reason',()=>{
  const held={patrons:{haven:true}};
  const free=serviceFitOffers(pilotOf('meridian-courier',{...held,credits:0}),{refitPrice:40,testMode:true}).find(offer=>offer.id==='mage-veil');
  assert.equal(free.price,0);assert.equal(free.priceText,'0 cr · Test mode');assert.equal(free.available,true);
  const noService=serviceFitOffers(pilotOf('meridian-courier',held),{}).find(offer=>offer.id==='mage-veil');
  assert.equal(noService.available,false);assert.match(noService.reason,/no refits/i);
  const broke=serviceFitOffers(pilotOf('meridian-courier',{...held,credits:15}),{refitPrice:40}).find(offer=>offer.id==='mage-veil');
  assert.equal(broke.available,false);assert.equal(broke.reason,'Need 25 cr more.');
  const shipKey=pilot=>pilot.account.activeShipId??'ship-'+(pilot.legalId||pilot.id);
  const issued=pilotOf('meridian-courier',held);issued.id='p1';issued.account.factoryIssued={[shipKey(issued)]:1};
  const blocked=serviceFitOffers(issued,{refitPrice:40}).find(offer=>offer.id==='mage-veil');
  if(blocked.available)assert.fail('factory-issued ship should close refits (check the ship key helper)');
  assert.match(blocked.reason,/factory weapon/);
  const weapon=pilotOf('meridian-courier',{...held,activeRetrofit:{itemId:'x'}});
  assert.match(serviceFitOffers(weapon,{refitPrice:40}).find(offer=>offer.id==='mage-veil').reason,/retrofit weapon/);
});

test('the installed fit is marked and the summary counts what can be installed',()=>{
  const fitted=pilotOf('mage-service-fit',{patrons:{haven:true}});
  const offers=serviceFitOffers(fitted,{refitPrice:40});
  const installed=offers.find(offer=>offer.id==='mage-service-fit');
  assert.equal(installed.installed,true);assert.equal(installed.available,false);assert.deepEqual(installed.changes,[]);
  assert.equal(offers.find(offer=>offer.id==='mage-veil').available,true);
  assert.equal(serviceFitSummary(offers),'Service fits · 4 available · View');
  assert.equal(serviceFitSummary(serviceFitOffers(pilotOf('meridian-courier'),{refitPrice:40})),'Service fits · locked · View');
  // The offered fit is a real loadout of this hull.
  for(const offer of offers)assert.equal(describeLoadout(offer.id).hullId,'meridian');
});

test('the order the panel sends is accepted by the server: permit installs, no permit refuses, Test mode charges nothing',()=>{
  const docked=(patrons,testMode=false)=>{
    const world=createWorld();world.testMode=testMode;addPilot(world,'a','A');const p=world.pilots.get('a');
    Object.assign(p,{docked:true,portId:'station'});p.account.credits=2000;if(patrons)p.account.patrons=patrons;
    return {p,world};
  };
  const {p}=docked({haven:true});
  const [offer]=serviceFitOffers(p,{refitPrice:40}).filter(entry=>entry.id==='mage-service-fit');
  serviceOrder(p,{id:1,...refitOrder(offer)});
  assert.equal(p.loadoutId,'mage-service-fit');assert.equal(p.account.credits,2000-40);
  const locked=docked();
  serviceOrder(locked.p,{id:1,...refitOrder(offer)});
  assert.notEqual(locked.p.loadoutId,'mage-service-fit');assert.equal(locked.p.account.receipt,serviceFitRequirement('mage-service-fit'));
  const test=docked({haven:true},true);
  serviceOrder(test.p,{id:1,...refitOrder(offer)},test.world);
  assert.equal(test.p.loadoutId,'mage-service-fit',test.p.account.receipt);assert.equal(test.p.account.credits,2000,'Test mode refit is free');
  const testLocked=docked(undefined,true);
  serviceOrder(testLocked.p,{id:1,...refitOrder(offer)},testLocked.world);
  assert.notEqual(testLocked.p.loadoutId,'mage-service-fit','Test mode does not open the permit gate');
});
