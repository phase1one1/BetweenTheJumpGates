import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {applyMissionEffect,findMissionEntities} from './mission-scenarios.mjs';
import {advanceBoarding,boardPirate,boardingFields,resolvePrizeDamage,BOARDING_RADIUS} from './boarding.mjs';

// Owner report: "Send boarding team" did nothing on a disabled mission raider. Mission-spawned ships never
// carried `boardingAttempts`, so the server's attempt check compared 1 with NaN and refused the order silently.
function disabledMissionRaider(){
  const region=createRegion(),world=region.get('narn');world.traffic=[];world.ambientTraffic=[];world.targets=[];
  world.randomPrize=()=>0;
  addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');
  const run={id:'board',stage:'active',title:'Board',members:[{id:'p'}],groups:{},receipts:[]};
  applyMissionEffect(region,{},run,{type:'spawn',group:'raiders',systemId:'narn',position:[0,0,0],ships:[{hullId:'frazi',name:'Relief-route raider',role:'attacker'}],hostile:true},'r');
  const raider=findMissionEntities(region,run,'raiders')[0];
  const before=raider.hull;raider.hull=raider.maxHull*.03;
  assert.ok(resolvePrizeDamage(world,raider,before),'the hit disables the raider');
  Object.assign(pilot,{x:raider.x,y:raider.y,z:raider.z-60,speed:7,docked:false});
  return {world,pilot,raider};
}

test('a disabled mission raider accepts the boarding order the client sends',()=>{
  const {world,pilot,raider}=disabledMissionRaider();
  const fields=boardingFields(raider);
  assert.equal(fields.boardingState,'disabled');
  const attempt=(fields.boardingAttempts??0)+1; // what space-law.js sends
  boardPirate(world,pilot,{action:'plunder',targetId:raider.id,attempt});
  assert.equal(raider.boardingState,'boarding','the boarding channel opens');
  assert.equal(raider.boardingPilotId,pilot.id);
});

test('a mission raider completes boarding and its attempt counter stays a number',()=>{
  const {world,pilot,raider}=disabledMissionRaider();
  boardPirate(world,pilot,{action:'plunder',targetId:raider.id,attempt:1});
  advanceBoarding(world,undefined,Date.now()+10000);
  assert.equal(raider.boardingState,'plundered');
  assert.equal(raider.boardingAttempts,1);
});

test('a refused boarding order says why instead of doing nothing',()=>{
  const {world,pilot,raider}=disabledMissionRaider();
  pilot.speed=30;
  boardPirate(world,pilot,{action:'plunder',targetId:raider.id,attempt:1});
  assert.equal(raider.boardingState,'disabled');
  assert.match(pilot.account.lawNotice,/Slow to 12 m\/s/);
  pilot.speed=5;pilot.z=raider.z-400;
  boardPirate(world,pilot,{action:'plunder',targetId:raider.id,attempt:1});
  assert.match(pilot.account.lawNotice,new RegExp('Close to '+BOARDING_RADIUS+' m'));
});

// Storyboard C7: a story boarding target spawned with `boardingRetry` (3.2 Ledger Nine, real content) repels a failed team instead of
// scuttling, and the pilot may try again after the pause; a ship without the field still scuttles on a failed roll.
async function ledgerNine(withRetry=true){
  const {missionDefinitions}=await import('../../content/missions/index.mjs');
  const spawn=missionDefinitions.find(d=>d.id==='ch3-ship-of-tears').nodes.intercept.enter.find(effect=>effect.group==='ledger-nine');
  assert.equal(spawn.ships[0].boardingRetry,true,'Ledger Nine carries the retry field');
  const effect=structuredClone(spawn);delete effect.route;if(!withRetry)delete effect.ships[0].boardingRetry;
  const region=createRegion(),world=region.get(effect.systemId);world.traffic=[];world.ambientTraffic=[];world.targets=[];
  addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');
  const run={id:'ledger',stage:'active',title:'Ship of Tears',members:[{id:'p'}],groups:{},receipts:[]};
  applyMissionEffect(region,{},run,effect,'r');
  const ship=findMissionEntities(region,run,'ledger-nine')[0];
  const before=ship.hull;ship.hull=ship.maxHull*.03;assert.ok(resolvePrizeDamage(world,ship,before));
  Object.assign(pilot,{x:ship.x,y:ship.y,z:ship.z-60,speed:5,docked:false});
  return {world,pilot,ship};
}
test('a boardingRetry target repels a failed roll and can be boarded on a later attempt',async()=>{
  const {world,pilot,ship}=await ledgerNine();
  world.randomPrize=()=>.999;// the roll fails
  boardPirate(world,pilot,{action:'plunder',targetId:ship.id,attempt:1},1000);
  advanceBoarding(world,undefined,1000+10000);
  assert.equal(ship.boardingState,'repelled');
  assert.ok(!ship.destroyed&&ship.disabled&&ship.hull>0,'the courier is still there, disabled');
  assert.match(pilot.account.lawNotice,/repelled/);
  boardPirate(world,pilot,{action:'plunder',targetId:ship.id,attempt:2},11000+1000);
  assert.equal(ship.boardingState,'repelled','no second team during the pause');
  world.randomPrize=()=>0;// the next roll succeeds
  boardPirate(world,pilot,{action:'plunder',targetId:ship.id,attempt:2},11000+7000);
  assert.equal(ship.boardingState,'boarding');
  advanceBoarding(world,undefined,18000+10000);
  assert.equal(ship.boardingState,'plundered');
  assert.equal(ship.plundered,true);
});
test('without boardingRetry a second failed roll scuttles the target',async()=>{
  const {world,pilot,ship}=await ledgerNine(false);
  world.randomPrize=()=>.999;
  boardPirate(world,pilot,{action:'plunder',targetId:ship.id,attempt:1},1000);
  advanceBoarding(world,undefined,11000);
  assert.equal(ship.boardingState,'repelled');
  boardPirate(world,pilot,{action:'plunder',targetId:ship.id,attempt:2},18000);
  advanceBoarding(world,undefined,28000);
  assert.equal(ship.boardingState,'scuttled');
  assert.equal(ship.destroyed,true);
});
