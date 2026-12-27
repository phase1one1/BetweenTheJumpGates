// The Liaison's Ledger for the pilot it is written for: hunted at the highest level, barred from Earth-held ports, met at a safe harbour.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView,openOfferBy} from './mission-system.mjs';
import {psiDockingDenied,psiHeatOf,psiRecord,psiTierOf} from './psi-heat.mjs';
import {newRegion,place} from './mission-autoplay-support.mjs';

const ID='corps-stand-down',at=missionDefinitions.find(row=>row.id===ID).contact;
function hunted(heat){
  const region=newRegion(),world=region.get('epsilon');addPilot(world,'p','P');const pilot=world.pilots.get('p');pilot.legalId='seat';
  const state=initializeMissionSystem(region,missionDefinitions);Object.assign(state,{year:2259,resolved:['ch1-mind-war']});
  Object.assign(psiRecord(pilot.account),{heat,yearSeen:2259});pilot.account.credits=1000;
  place(region,pilot,at.systemId,{portId:at.portId});
  const run=()=>state.runs.at(-1),order=fields=>missionOrder(region,pilot,fields,missionDefinitions);
  return {region,pilot,state,run,offer:()=>missionSystemView(region,pilot,missionDefinitions).offers.find(row=>row.id===ID),
    accept:()=>order({action:'accept',missionId:ID,offerRevision:state.worldRevision}),choose:choiceId=>order({action:'choose',runId:run().id,runRevision:run().revision,choiceId})};
}

test('the pilot who is offered the job may dock where Roke meets them, and is told so by hail while it is open',()=>{
  const c=hunted(85);
  assert.equal(psiDockingDenied(c.pilot.account,{systemId:at.systemId,year:2259,flags:{}}).denied,false);
  assert.equal(psiDockingDenied(c.pilot.account,{systemId:'proxima',year:2259,flags:{}}).denied,true,'her office is closed to them');
  assert.equal(c.offer()?.eligible,true,c.offer()?.blockedReason);assert.ok(c.offer().resident,'somebody in the port has it');
  assert.equal(openOfferBy(c.region,c.pilot,missionDefinitions,'Tamsin Roke')?.portId,at.portId);
  assert.equal(openOfferBy(hunted(50).region,hunted(50).pilot,missionDefinitions,'Tamsin Roke'),undefined);
});

test('refusing both forms leaves the offer open; signing one closes it and ends the pursuit from any level',()=>{
  const c=hunted(99);
  assert.ok(c.accept(),c.state.notice);assert.ok(c.choose('decline'),c.state.notice);
  assert.ok(psiTierOf(c.pilot.account)>=4,'refusing lowers nothing');assert.equal(c.offer()?.eligible,true,c.offer()?.blockedReason);
  assert.ok(c.accept(),c.state.notice);assert.ok(c.choose('audit'),c.state.notice);
  assert.ok(psiHeatOf(c.pilot.account)<=59);assert.ok(psiTierOf(c.pilot.account)<3,'nobody hunts them now');
  Object.assign(psiRecord(c.pilot.account),{heat:90});assert.ok(!c.offer()?.eligible,'signed once');
});
