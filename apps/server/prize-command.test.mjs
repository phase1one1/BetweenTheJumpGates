import assert from 'node:assert/strict';
import test from 'node:test';
import {dispatchLawOrder,prizeLawContext,projectPrizeLaw} from './law-order.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {openStorageCampaign,saveSeatKey} from './sortie-save.mjs';
import {advanceBoarding,boardPirate,boardingBaseChance,boardingDistance,BOARDING_CHANNEL_MS,BOARDING_RADIUS,resolvePrizeDamage} from '../../packages/sim/boarding.mjs';
import {boardingOdds} from '../../packages/sim/boarding-odds.mjs';
import {addPilot,removePilot} from '../../packages/sim/flight.mjs';
import {member} from '../../packages/sim/fleet-roster.mjs';
import {ensureStandingPatrols} from '../../packages/sim/fleet-ops.mjs';
import {createRegion,locate,regionalState,tickRegion} from '../../packages/sim/regional.mjs';
import {launchRaider} from '../../packages/sim/raider-encounters.mjs';
import {discardPrizeOffer,prizeOfferView} from '../../packages/sim/prize-command.mjs';
import {describePilotFit} from '../../packages/sim/flight-content.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {initializeMissionSystem,missionOrder} from '../../packages/sim/mission-system.mjs';
import {worldClockMs} from '../../packages/sim/tick-rate.mjs';
import {savedShipBlasts} from '../../packages/sim/ship-blast.mjs';

function ready(pilot,target,offset=55){
  Object.assign(pilot,{docked:false,portId:null,x:target.x,y:target.y,z:target.z-offset,speed:0});
}
function disable(world,target){
  const before=target.hull;
  target.hull=target.maxHull*.1;
  assert.equal(resolvePrizeDamage(world,target,before),true);
  return target;
}
function fleetShip(world,hullId,id=hullId){
  const target=Object.assign(member(id,hullId,'Commissioned '+hullId),{x:1300,y:100,z:2900,fleetFaction:'centauri',legalRole:'civilian',armor:4,shield:7});
  world.traffic.push(target);
  return target;
}
function prepare(hullId='maximus',systemId='epsilon'){
  const region=createRegion(),world=region.get(systemId);
  initializeMissionSystem(region,[]);
  addPilot(world,'a','Ada');addPilot(world,'b','Bo');
  const a=world.pilots.get('a'),b=world.pilots.get('b'),target=disable(world,fleetShip(world,hullId));
  ready(a,target);ready(b,target);
  world.randomPrize=()=>0;
  return {region,world,a,b,target};
}
function view({region,world},pilot,prizes=prizeLawContext){
  const state=regionalState(region,pilot.id);
  projectPrizeLaw(state,world,pilot,prizes);
  return state;
}
function send(world,pilot,target,{attempt=(target.boardingAttempts??0)+1,prizes}={}){
  dispatchLawOrder(world,pilot,{action:'hijack',targetId:target.id,attempt},{prizes});
}
function finish(world,commit,prizes=prizeLawContext){
  advanceBoarding(world,commit,worldClockMs(world)+BOARDING_CHANNEL_MS,prizes);
}

test('one wing pod reserves the target and wins its damaged hull without plunder or kill credit',()=>{
  const game=prepare(),{world,a,b,target}=game;
  a.account.training={ranks:{'prize-1':5,'breach-1':5}};
  const state=view(game,a);
  const option=state.hijackOptions[target.id];
  assert.equal(option.gap,2);
  assert.equal(option.chance,boardingOdds(boardingBaseChance(target,a),a.account.training.ranks,0,2).hijack);
  assert.ok(option.portName);
  assert.ok(view(game,b).hijackOptions[target.id].chance<option.chance);
  send(world,a,target);
  assert.equal(target.boardingState,'boarding');
  assert.equal(target.boardingEndsAt-worldClockMs(world),BOARDING_CHANNEL_MS);
  a.account.training.ranks['prize-1']=0;
  assert.equal(view(game,a).hijackOptions[target.id].chance,option.chance,'the pod locks the previewed odds');
  send(world,b,target);
  dispatchLawOrder(world,b,{action:'plunder',targetId:target.id,attempt:1});
  assert.match(b.account.lawNotice,/Already being boarded by Ada/);
  assert.doesNotMatch(b.account.lawNotice,/shared plunder/);
  let rolls=0,commits=0,lootCalls=0;
  world.randomPrize=()=>{rolls++;return option.chance-Number.EPSILON;};
  world.sealLoot=()=>{lootCalls++;};
  const before=[a,b].map(pilot=>pilot.account.credits);
  finish(world,()=>{commits++;});finish(world,()=>{commits++;});send(world,b,target);
  assert.deepEqual([rolls,commits,lootCalls],[1,1,0]);
  assert.equal(target.boardingState,'captured');
  assert.ok(target.destroyed&&target.hijackAttempted&&!target.lootManifest&&!target.prizeManifest);
  assert.deepEqual([a,b].map(pilot=>pilot.account.credits),before);
  assert.equal(a.account.combatRecord,undefined);
  assert.equal(a.account.localHeat.epsilon,1);
  assert.equal(b.account.parkedShips,undefined);
  assert.match(b.account.lawNotice,/Ada captured Commissioned maximus/);
  const [ship]=a.account.parkedShips;
  assert.deepEqual(ship.provenance,{originalName:target.name,hullId:'maximus',faction:'centauri',systemId:'epsilon',year:2258});
  assert.equal(view(game,a).prizeOffer.shipId,ship.id);
  assert.equal(view(game,b).prizeOffer,undefined);
  assert.equal(view(game,a).traffic.some(row=>row.id===target.id),false);
});

test('Take command consumes the exact offer and preserves both ships, freight, passenger and magazines',()=>{
  const {world,a,target}=prepare('omega');
  a.account.crates=2;a.account.commodityCargo={'machine-spares':1};
  a.account.missionCargo={name:'Evacuees',quantity:1};
  a.account.installedItemId='fitted-module';
  a.account.hardwareMounts={shield:{itemId:'fitted-shield',mount:'shield',outfitId:'shield'}};
  Object.assign(a,{hull:47,armor:12,shield:9,ammo:3,capacitor:29,driveDamaged:true});
  Object.assign(target,{capacitor:21,npcSecondaryMounts:[
    {mountId:'port-capital-rack',ammo:0},{mountId:'starboard-capital-rack',ammo:1},
  ]});
  // The Omega's nose can be within the pod envelope when its origin is outside it.
  ready(a,target,BOARDING_RADIUS+45);
  assert.ok(boardingDistance(a,target)<=BOARDING_RADIUS);
  send(world,a,target);finish(world);
  const offer=prizeOfferView(world,a),ship=a.account.parkedShips[0];
  assert.ok(offer&&!offer.reason);
  assert.equal(ship.ammo+Object.values(ship.mountAmmo).reduce((sum,rounds)=>sum+rounds,0),1);
  let commits=0;
  const choose=id=>dispatchLawOrder(world,a,{action:'prizeCommand',shipId:id},{commit:()=>{commits++;}});
  const previousId=a.account.activeShipId;
  choose(previousId);
  assert.equal(a.account.activeShipId,previousId);
  choose(ship.id);choose(ship.id);
  assert.equal(commits,1);
  assert.equal(a.account.activeShipId,ship.id);assert.equal(a.hullId,'omega');
  assert.deepEqual(a.account.activeShipProvenance,ship.provenance);
  assert.deepEqual([a.hull,a.armor,a.shield,a.ammo],[ship.hull,ship.armor,ship.shield,ship.ammo]);
  assert.ok(Math.abs(a.capacitor-21)<1e-9,'the charge survives being stored as a share of the reactor: '+a.capacitor);
  assert.equal(a.disabled,undefined);
  assert.equal(a.driveDamaged,undefined);
  assert.equal(a.account.crates,2);
  assert.equal(a.account.commodityCargo['machine-spares'],1);
  assert.equal(a.account.missionCargo.quantity,1);
  const [previous]=a.account.parkedShips;
  assert.equal(previous.id,previousId);assert.equal(previous.portId,ship.portId);
  assert.deepEqual([previous.hull,previous.armor,previous.shield,previous.ammo,previous.capacitor],[47,12,9,3,29]);
  assert.equal(previous.hardwareMounts.shield.itemId,'fitted-shield');
  assert.equal(previous.installedItemId,'fitted-module');
  assert.equal(previous.driveDamaged,true);
  assert.equal(a.account.installedItemId,undefined);
  assert.equal(prizeOfferView(world,a),undefined);
  // The ordinary docked Shipyard can switch to the old craft and back.
  Object.assign(a,{docked:true,portId:ship.portId});
  assert.equal(previous.portId,'station','Epsilon provided its main Shipyard');
  serviceOrder(a,{action:'switchHull',id:1,shipId:previousId},world);
  assert.equal(a.account.activeShipId,previousId);
  assert.equal(a.account.activeShipProvenance,undefined);
  assert.equal(a.account.installedItemId,'fitted-module');
  serviceOrder(a,{action:'switchHull',id:2,shipId:ship.id},world);
  assert.equal(a.account.activeShipId,ship.id);
  assert.deepEqual(a.account.activeShipProvenance,ship.provenance);
});

test('command is blocked when the original hull, its lifetime, travel or cargo changed',()=>{
  const {world,a,target}=prepare();
  const originalId=a.account.activeShipId;
  send(world,a,target);finish(world);
  const shipId=prizeOfferView(world,a).shipId;
  const command=()=>dispatchLawOrder(world,a,{action:'prizeCommand',shipId});
  a.account.crates=describePilotFit(a,a.account.parkedShips[0].loadoutId).hull.cargoCrates+1;
  assert.match(prizeOfferView(world,a).reason,/larger hold/);command();
  a.account.crates=0;
  a.account.activeShipGeneration++;
  assert.match(prizeOfferView(world,a).reason,/original ship/);command();
  a.account.activeShipGeneration--;
  a.account.shipGeneration=1;
  assert.match(prizeOfferView(world,a).reason,/original ship/);command();
  a.account.shipGeneration=0;
  a.prizeTravelRevision=1;
  assert.match(prizeOfferView(world,a).reason,/original ship/);command();
  assert.equal(a.account.activeShipId,originalId);
  dispatchLawOrder(world,a,{action:'prizePark',shipId});
  assert.equal(prizeOfferView(world,a),undefined);
  assert.equal(a.account.parkedShips[0].id,shipId);
});

test('an interrupted or replaced boarding ship releases the pod without a roll',()=>{
  const {region,world,a,b,target}=prepare();
  let rolls=0;world.randomPrize=()=>{rolls++;return 0;};
  send(world,a,target);
  a.account.activeShipGeneration++;
  finish(world);
  assert.equal(target.boardingState,'disabled');assert.equal(rolls,0);
  assert.equal(target.hijackAttempted,undefined);
  send(world,a,target);
  region.missionOnline=new Set([b.id]);
  finish(world);
  assert.equal(target.boardingState,'disabled');assert.equal(rolls,0);
  send(world,b,target);finish(world);
  assert.equal(rolls,1);assert.equal(b.account.parkedShips.length,1);
  discardPrizeOffer(b);
  assert.equal(prizeOfferView(world,b),undefined);
  assert.equal(b.account.parkedShips.length,1);
});

test('a failed hijack arms the charges once at the exact roll cutoff and leaves boarding as the second attempt',()=>{
  const game=prepare(),{world,a,b,target}=game;
  const {chance}=view(game,a).hijackOptions[target.id];
  let rolls=0,commits=0;world.randomPrize=()=>{rolls++;return chance;};
  send(world,a,target);finish(world,()=>{commits++;});
  assert.equal(target.boardingState,'repelled');
  assert.ok(target.scuttleMs>0);
  assert.equal(savedShipBlasts(world).length,0);
  assert.match(b.account.lawNotice,/prize crew failed/);
  world.tick+=300;
  send(world,b,target);finish(world,()=>{commits++;});
  assert.equal(rolls,1);assert.equal(commits,1);
  assert.equal(a.account.parkedShips,undefined);
  world.randomPrize=()=>.999;
  boardPirate(world,b,{action:'plunder',targetId:target.id,attempt:2});
  finish(world,()=>{commits++;});
  assert.equal(target.boardingState,'scuttled');
  assert.equal(savedShipBlasts(world).length,1);
});

test('synchronous save failures roll back capture and command; capture does not roll again',()=>{
  const {world,a,target}=prepare();
  let rolls=0;
  const failures=[],prizes={...prizeLawContext,onError:error=>failures.push(error.message)};
  world.randomPrize=()=>{rolls++;return rolls===1?0:.99;};
  const fail=()=>{throw Error('write failed');};
  send(world,a,target);finish(world,fail,prizes);
  assert.deepEqual(failures,['write failed']);
  assert.equal(target.boardingState,'disabled');assert.equal(target.hijackAttempted,undefined);
  assert.equal(a.account.parkedShips,undefined);assert.equal(a.account.localHeat,undefined);
  send(world,a,target);finish(world,undefined,prizes);
  assert.equal(rolls,1);
  const shipId=prizeOfferView(world,a).shipId;
  const snapshot=structuredClone(a);
  assert.throws(()=>dispatchLawOrder(world,a,{action:'prizeCommand',shipId},{commit:fail}),/write failed/);
  assert.deepEqual(a,snapshot);
  assert.equal(prizeOfferView(world,a).shipId,shipId);
  dispatchLawOrder(world,a,{action:'prizeCommand',shipId});
  assert.equal(a.account.activeShipId,shipId);
});

test('protected prizes, replay flights, missing yards and stale orders do not launch a pod',()=>{
  const {region,world,a,target}=prepare();
  for(const protection of [{invulnerable:true},{championKey:'award'},{hireOwnerId:'b'},{loaned:true},{protectedCommission:true},
    {trainingDrone:true},{missionEntity:true},{missionCooperativePayload:true},{account:{credits:0}}]){
    Object.assign(target,protection);
    send(world,a,target);
    assert.equal(target.boardingState,'disabled',JSON.stringify(protection));
    for(const field of Object.keys(protection))delete target[field];
  }
  send(world,a,target,{prizes:{...prizeLawContext,replay:true}});
  send(world,a,target,{attempt:999});
  assert.equal(target.boardingState,'disabled');
  for(const node of region.values())node.dockingClosed=true;
  send(world,a,target);
  assert.equal(target.boardingState,'disabled');
  assert.match(a.account.lawNotice,/No permitted shipyard/);
});

test('ordinary traffic, generated raiders and standing navy formations all enter through normal disable logic',()=>{
  const {region,world,a}=prepare();
  seedTraffic(region,world,a);
  const trader=world.fleetWaves.flatMap(wave=>wave.members).find(ship=>ship.kind==='freighter'&&!ship.destroyed);
  const navy=world.fleetWaves.find(wave=>wave.standing).members.find(ship=>ship.kind==='escort');
  const raider=world.raiders[0];
  for(const target of [trader,navy,raider]){
    assert.ok(target?.hullId,'real freighter, patrol and raider from each spawn path');
    disable(world,target);ready(a,target);send(world,a,target);finish(world);
    assert.equal(target.boardingState,'captured',target.name);
    const offer=prizeOfferView(world,a);
    dispatchLawOrder(world,a,{action:'prizePark',shipId:offer.shipId});
  }
  assert.equal(a.account.parkedShips.length,3);
});
function seedTraffic(region,world,pilot){
  ensureStandingPatrols(world);
  for(let i=0;i<12;i++)tickRegion(region,1);
  launchRaider(world,pilot);
}

test('an assigned generated convoy closes the contract and assesses liability before granting its ship',()=>{
  const definition=generateMissionContracts(11).find(entry=>entry.contract.variant==='convoy');
  const region=createRegion(),world=region.get(definition.contact.systemId);
  initializeMissionSystem(region,[definition]);
  attachMissionRewardAdapter(region);
  addPilot(world,'a','Ada');
  const a=world.pilots.get('a');
  Object.assign(a,{docked:true,portId:definition.contact.portId});
  assert.ok(missionOrder(region,a,{action:'accept',missionId:definition.id,offerRevision:0},[definition]),region.missionGraph.notice);
  const [run]=region.missionGraph.runs;
  const target=world.traffic.find(ship=>ship.missionRun===run.id&&ship.missionShipRole==='convoy');
  assert.ok(target);
  disable(world,target);ready(a,target);
  world.randomPrize=()=>0;
  send(world,a,target);
  assert.equal(target.boardingState,'boarding');
  let committed;
  finish(world,()=>{committed={stage:run.stage,parked:a.account.parkedShips.length,heat:a.account.localHeat[world.systemId]};});
  assert.deepEqual(committed,{stage:'failure',parked:1,heat:1});
  assert.match(run.history.at(-1).completed.reason,/betrayed the escort assignment/);
  assert.match(a.account.lawNotice,/escort contract failed/);
});

test('a durable prize survives disconnect and v7 save reopen with its wear and provenance',()=>{
  let payload;
  const key=saveSeatKey('3'.repeat(64));
  const save=openStorageCampaign('memory-capture',{write:serialized=>{payload=JSON.parse(serialized);}});
  const region=createRegion();
  try {
    save.restore(region);initializeMissionSystem(region,[]);
    assert.ok(save.join(region,'a',key,'Ada','meridian-courier'));
    const world=locate(region,'a'),a=world.pilots.get('a'),target=disable(world,fleetShip(world,'maximus'));
    world.randomPrize=()=>0;ready(a,target);send(world,a,target);finish(world,()=>save.commit(region));
    const ship=structuredClone(a.account.parkedShips[0]);
    assert.deepEqual(payload.seats[key].account.parkedShips,[ship]);
    assert.equal(payload.version,7);
    discardPrizeOffer(a);save.leave(region,'a');removePilot(world,'a');
    const reopen=openStorageCampaign('memory-reopen',{saved:payload,write:()=>{}});
    const restored=createRegion();
    try {
      reopen.restore(restored);
      assert.ok(reopen.join(restored,'next',key,'Ada','meridian-courier'));
      const berth=locate(restored,'next'),pilot=berth.pilots.get('next');
      assert.deepEqual(pilot.account.parkedShips,[ship]);
      assert.equal(prizeOfferView(berth,pilot),undefined);
      assert.equal(berth.traffic.find(row=>row.id===target.id)?.boardingState,'captured');
    } finally {reopen.close();}
  } finally {save.close();}
});
