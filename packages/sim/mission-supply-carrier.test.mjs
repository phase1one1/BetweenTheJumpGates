// Regression (owner report 2026-12-05): finishing "Cargo for the Front: medicine for the Narn lanes" left the crates in the owner's hold.
// Real content, real accept and tick. In co-op several enrolled pilots can stand at the berth with the goods; the acceptor's are taken.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {missionDefinitions as authored} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';

const id='convoy-clinic-stock',goods='medical-supplies';
const place=(region,pilot,systemId,portId)=>{
  for(const world of region.values())world.pilots.delete(pilot.id);
  const world=region.get(systemId),site=world.sites.find(entry=>entry.id===portId);
  world.pilots.set(pilot.id,pilot);Object.assign(pilot,{docked:true,portId,x:site.x,y:site.y,z:site.z,speed:0});
};
function setup(){
  const target=authored.find(def=>def.id===id),region=createRegion();attachMissionRewardAdapter(region);region.missionOnline=new Set();
  const home=region.get(target.contact.systemId);
  // The wingmate joins the room first, so a join-order pick would find them before the owner.
  for(const pid of ['wing','owner']){addPilot(home,pid,pid);const p=home.pilots.get(pid);p.legalId='seat-'+pid;region.missionOnline.add(p.legalId);place(region,p,target.contact.systemId,target.contact.portId);p.account.credits=500;}
  const owner=home.pilots.get('owner'),wing=home.pilots.get('wing'),state=initializeMissionSystem(region,authored);
  state.year=2258;state.resolved=authored.filter(def=>def.id!==id).map(def=>def.id);
  owner.account.commodityCargo={[goods]:4};
  assert.ok(missionOrder(region,owner,{action:'accept',missionId:id,offerRevision:state.worldRevision},authored),state.notice);
  const run=state.runs.at(-1);
  assert.ok(missionOrder(region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},authored),state.notice);
  return {region,state,owner,wing,run};
}
const held=pilot=>pilot.account.commodityCargo?.[goods]??0;
test('the acceptor delivers the clinic crates and their hold is emptied',()=>{
  const {region,owner,wing,run}=setup();
  place(region,owner,'narn','narn-port');
  advanceMissionSystem(region,.1,authored);
  assert.equal(run.node,'receipt');assert.equal(held(owner),0);assert.equal(held(wing),0);
});
test('a wingmate holding the same goods at the berth is not taken from instead of the acceptor',()=>{
  const {region,owner,wing,run}=setup();
  wing.account.commodityCargo={[goods]:4};
  place(region,wing,'narn','narn-port');place(region,owner,'narn','narn-port');
  advanceMissionSystem(region,.1,authored);
  assert.equal(run.node,'receipt');
  assert.equal(held(owner),0,'the acceptor\'s crates are the ones delivered');assert.equal(held(wing),4,'the wingmate keeps theirs');
});
