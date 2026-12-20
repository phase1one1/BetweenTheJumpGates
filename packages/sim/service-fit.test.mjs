import test from 'node:test';import assert from 'node:assert/strict';
import {createWorld,addPilot} from './flight.mjs';
import {serviceOrder} from './port-services.mjs';
import {activateMageTool} from './mage-tools.mjs';
import {flightLoadouts} from './flight-content.mjs';
import {serviceFitEarned,serviceFitRequirement,serviceFitSource,serviceFitIds} from './service-fit.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

const grants={'mage-service-fit':{haven:true},'vorlon-service-fit':{compact:'vorlon'},'shadow-service-fit':{compact:'shadow'}};
function docked(patrons){
  const world=createWorld();addPilot(world,'a','A');const p=world.pilots.get('a');
  Object.assign(p,{docked:true,portId:'station'});p.account.credits=2000;if(patrons)p.account.patrons=patrons;
  return p;
}
// P5 chapter 2: the credential contracts are gone; the haven token comes from 2.1 and the compacts from the compact scenes, each as a
// `permit` effect on the choice that takes it.
test('the service-fit table matches the story scenes that grant each permit',()=>{
  for(const id of serviceFitIds){
    const source=serviceFitSource(id),mission=missionDefinitions.find(m=>m.id===source.missionId);
    assert.ok(mission,id+' names a real story scene');
    const granted=Object.values(mission.nodes).flatMap(node=>(node.choices??[]).flatMap(choice=>choice.effects??[])).filter(effect=>effect.type==='permit').map(effect=>effect.permit);
    assert.deepEqual(granted,[source.permit]);
    assert.equal(mission.title,source.mission);
    assert.ok(serviceFitRequirement(id).includes(mission.title));
  }
  assert.equal(serviceFitEarned({patrons:{earned:['mage-service-fit']}},'mage-service-fit'),false,'the old earned record no longer counts');
  assert.equal(serviceFitEarned({},'unknown-fit'),false);
});
test('every loadout gated by requiredEarned is gated by a known service fit',()=>{
  const gated=flightLoadouts.filter(fit=>fit.requiredEarned);
  assert.equal(gated.length,15);
  for(const fit of gated)assert.ok(serviceFitIds.includes(fit.requiredEarned),fit.id);
});
test('a pilot with the matching permit buys and fits each service loadout; one without cannot',()=>{
  for(const [fit,patrons] of Object.entries(grants)){
    const without=docked();serviceOrder(without,{id:1,action:'refit',loadoutId:fit});
    assert.notEqual(without.loadoutId,fit,fit+' closed without the permit');
    assert.equal(without.account.credits,2000);assert.equal(without.account.receipt,serviceFitRequirement(fit));
    for(const [other,otherPatrons] of Object.entries(grants))if(other!==fit){
      const wrong=docked(structuredClone(otherPatrons));serviceOrder(wrong,{id:1,action:'refit',loadoutId:fit});
      assert.notEqual(wrong.loadoutId,fit,fit+' closed to the '+other+' permit');
    }
    const held=docked(structuredClone(patrons));serviceOrder(held,{id:1,action:'refit',loadoutId:fit});
    assert.equal(held.loadoutId,fit,fit+' fitted with the permit');assert.ok(held.account.credits<2000,'the refit price was charged');
  }
});
test('a mage tool activates only for a pilot holding the haven authorization',()=>{
  for(const kind of ['mirage','veil','probe','repair']){
    const world=createWorld();addPilot(world,'a','A');const p=world.pilots.get('a');p.loadoutId='mage-'+kind;p.docked=false;
    if(kind==='repair')p.hull=20;
    for(const patrons of [{},{compact:'vorlon'},{compact:'shadow'},{earned:['mage-service-fit']}]){p.account.patrons=patrons;assert.equal(activateMageTool(p,1000),false,kind+' '+JSON.stringify(patrons));}
    p.account.patrons={haven:true};assert.equal(activateMageTool(p,1000),true,kind);
  }
});
test('in Test mode a refit costs nothing but still needs the permit',()=>{
  const world=createWorld();world.testMode=true;addPilot(world,'a','A');const p=world.pilots.get('a');
  Object.assign(p,{docked:true,portId:'station'});p.account.credits=10;
  serviceOrder(p,{id:1,action:'refit',loadoutId:'mage-service-fit'},world);
  assert.notEqual(p.loadoutId,'mage-service-fit');assert.equal(p.account.receipt,serviceFitRequirement('mage-service-fit'));
  p.account.patrons={haven:true};
  serviceOrder(p,{id:2,action:'refit',loadoutId:'mage-service-fit'},world);
  assert.equal(p.loadoutId,'mage-service-fit');assert.equal(p.account.credits,10);
});
