// Save compatibility of the contract level (owner 2026-11-28: version 7 saves keep working). The saved shape from before levels existed is built by
// taking a real accepted run and stripping what is new (member.level, account.contractLevel) and adding the retired spawn fields (`strength`),
// then a JSON round trip like the save does. The new code must load it, show it, spawn from it, tick it and settle it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {runOpposition,memberBaseCredits,scaledCredits,committedLevel,levelOfAccount} from './combat-rank-scaling.mjs';
import {combatRanks} from './pilot-record.mjs';
import {definitions as sweepDefinitions,place,prepare,newRegion} from './mission-autoplay-support.mjs';

const contracts=[2258,2259,2260].flatMap(year=>generateMissionContracts('compat',year,0));
const strip=value=>{
  if(Array.isArray(value))return value.forEach(strip);
  if(value&&typeof value==='object'){
    if(value.hullId&&value.role==='attacker'){value.strength=.5;delete value.tier;}// the pre-crew-tier spawn spec
    Object.values(value).forEach(strip);
  }
};
function oldSave(definition,kills){
  const region=newRegion(),{contact}=definition,world=region.get(contact.systemId);
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';
  if(kills)pilot.account.combatRecord={kills};
  const definitions=[...sweepDefinitions,definition];
  prepare(region,definition,pilot);
  place(region,pilot,contact.systemId,{portId:contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  // back to the saved shape: no committed level on the member, no account level, retired spawn fields on the stored definition, then a JSON round trip.
  const run=region.missionGraph.runs.at(-1);
  delete run.members[0].level;
  strip(run.definitionSnapshot.nodes);
  delete pilot.account.contractLevel;
  region.missionGraph=JSON.parse(JSON.stringify(region.missionGraph));
  return {region,pilot,definitions,run:()=>region.missionGraph.runs.at(-1)};
}

test('an old run with no level falls back to its rank floor and an old account starts at its rank floor',()=>{
  const intercept=contracts.find(definition=>definition.contract.variant==='intercept');
  const game=oldSave(intercept,combatRanks[2].kills);
  const run=game.run();
  assert.equal(run.members[0].level,undefined);
  assert.equal(committedLevel(run),4,'Veteran floor');
  assert.equal(levelOfAccount(game.pilot.account),4);
  assert.equal(memberBaseCredits(run,run.members[0]),scaledCredits(intercept,run.rewardCredits,4));
  const view=missionSystemView(game.region,game.pilot,game.definitions);
  assert.ok(view);
});
test('a convoy run saved before levels spawns its later ambush from the stored definition and rank',()=>{
  const convoy=contracts.find(definition=>definition.contract.variant==='convoy');
  assert.ok(convoy);
  const game=oldSave(convoy,combatRanks[1].kills),run=game.run();
  const group=JSON.stringify(run.definitionSnapshot.nodes).match(/"group":"(ambush\d)"/)[1];
  const specs=runOpposition(run,group,{hullId:'starfury',name:'Raider',role:'attacker',strength:.5});
  assert.ok(specs.length>=1&&specs.every(spec=>spec.hullId&&spec.tier),'specs carry hull and crew tier');
});
test('an old intercept run ticks to its timeout and settles: the account gains a level field from its floor, the result screen shows it',()=>{
  const intercept=contracts.find(definition=>definition.contract.variant==='intercept');
  const game=oldSave(intercept,combatRanks[3].kills);
  advanceMissionSystem(game.region,intercept.nodes.intercept.timeout+5,game.definitions);
  const run=game.run();
  assert.equal(run.stage,'failure');
  assert.equal(game.pilot.account.contractLevel,6,'an Ace stays at its floor after a failure');
  assert.equal(game.pilot.account.missionResult.contractLevel,undefined,'no change to show at the floor');
});
