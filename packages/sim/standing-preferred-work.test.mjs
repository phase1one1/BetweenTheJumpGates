import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,removePilot,tick} from './flight.mjs';
import {createRegion} from './regional.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {portById,serviceOrder} from './port-services.mjs';
import {hiredContacts} from './hired-contacts.mjs';
import {hireQuote} from './hired-crew.mjs';
import {commercialContext} from './commercial-terms.mjs';
import {place} from './mission-autoplay-support.mjs';

function setup(){
  const region=createRegion(),definitions=[...missionDefinitions,...generateMissionContracts('contracts-test',2258,0,{flags:{}})];
  initializeMissionSystem(region,definitions);
  const world=region.get('epsilon');addPilot(world,'p','Captain');const pilot=world.pilots.get('p');
  pilot.legalId='seat:p';pilot.account.credits=5000;place(region,pilot,'epsilon',{portId:'station'});
  return {region,definitions,world,pilot};
}
test('veteran crew is quoted at +75, persists after standing falls and relaunch preserves damage',()=>{
  const {world,pilot}=setup(),account=pilot.account,hangar=portById.get('station').services.hangar;
  account.missionStanding={civilian:74};
  assert.equal(hireQuote(pilot,hangar,'kestrel',commercialContext(account,'station','epsilon',world)).captainTier,'standard');
  account.missionStanding.civilian=75;
  const quote=hireQuote(pilot,hangar,'kestrel',commercialContext(account,'station','epsilon',world));
  assert.equal(quote.captainTier,'veteran');const before=account.credits;
  serviceOrder(pilot,{id:1,action:'hireHull',hullId:'kestrel',quoteDue:quote.due,quoteRate:quote.rate,quoteCaptainTier:quote.captainTier},world);
  assert.equal(before-account.credits,quote.due);assert.equal(account.hires[0].captainTier,'veteran');
  assert.match(account.receipt,/veteran crew/);
  account.missionStanding.civilian=0;pilot.docked=false;pilot.portId=null;tick(world,1/30);
  let ship=hiredContacts(world)[0];assert.equal(ship.captainTier,'veteran');ship.hull-=10;tick(world,1/30);
  const saved=structuredClone(account.hires);const damaged=saved[0].condition.hull;
  removePilot(world,pilot.id);addPilot(world,pilot.id,'Captain');const rejoined=world.pilots.get(pilot.id);
  rejoined.account.hires=saved;tick(world,1/30);ship=hiredContacts(world)[0];
  assert.equal(ship.captainTier,'veteran');assert.equal(ship.hull,damaged);
  const legacy=structuredClone(saved);delete legacy[0].captainTier;removePilot(world,pilot.id);addPilot(world,pilot.id,'Captain');
  world.pilots.get(pilot.id).account.hires=legacy;tick(world,1/30);assert.equal(hiredContacts(world)[0].captainTier,'standard');
});
test('generated faction favour requires 3, 1 or 0 prior jobs by issuer standing without bypassing rank',()=>{
  const {region,pilot,definitions}=setup();
  const def=definitions.find(d=>d.contract?.favour&&d.contact.portId==='station');assert.ok(def);
  const issuer=def.contract.issuer.id,faction=def.contract.issuer.standing,account=pilot.account;
  const row=()=>missionSystemView(region,pilot,definitions).offers.find(r=>r.id===def.id);
  for(const [standing,done,eligible] of [[39,1,false],[39,3,true],[40,0,false],[40,1,true],[74,0,false],[75,0,true]]){
    account.missionStanding={[faction]:standing};account.contractsDone={[issuer]:done};
    assert.equal(row().eligible,eligible,`${standing}/${done}: ${row().blockedReason}`);
  }
  assert.match(row().contract.standingNote,/prior issuer work waived/);
  account.missionStanding[faction]=40;account.contractsDone[issuer]=1;
  assert.match(row().contract.standingNote,/requires 1 prior issuer contract/);
  def.requirements.rank=99;account.missionStanding[faction]=75;account.contractsDone[issuer]=0;
  assert.equal(row().eligible,false);assert.match(row().blockedReason,/combat rank/);
  assert.equal(missionOrder(region,pilot,{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},definitions),false);
});
