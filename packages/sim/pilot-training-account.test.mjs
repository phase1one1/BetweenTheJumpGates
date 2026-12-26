import assert from 'node:assert/strict';
import test from 'node:test';
import {awardTrainingXp,changeTrainingAllocation,trainingView} from './pilot-training-account.mjs';
import {pilotTrainingXpForLevel} from './pilot-training.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {describeLoadout,resolvePilotLoadout} from './flight-content.mjs';
import {serviceOrder} from './port-services.mjs';
import {grantChapterReset} from './pilot-training-resets.mjs';

function trainingBerth(){
  const world=createWorld('epsilon');world.testMode=true;
  addPilot(world,'c','Captain','meridian-courier');
  const pilot=world.pilots.get('c');pilot.docked=true;pilot.portId='station';
  const account=pilot.account;awardTrainingXp(account,5000);
  let id=0;
  const order=(action,fields)=>serviceOrder(pilot,{id:++id,action,...fields,expectedShipId:account.activeShipId,
    expectedShipGeneration:account.activeShipGeneration,expectedRevision:account.activeRetrofit?.revision??0},world);
  return {pilot,account,order};
}

function trainToMax(pilot,skillId){
  for(let revision=0;revision<5;revision++)assert.ok(changeTrainingAllocation(pilot,{revision,action:'train',skillId}).ok);
  assert.equal(changeTrainingAllocation(pilot,{revision:5,action:'train',skillId}).ok,false);
  assert.ok(grantChapterReset(pilot.account,3));
}

test('single ranks refresh cargo immediately and protect freight and reservations on reset',()=>{
  const {pilot,account}=trainingBerth(),original=pilot.cargoCapacity;
  trainToMax(pilot,'cargo-1');
  assert.ok(pilot.cargoCapacity>original);
  account.crates=original-1;account.missionCargo={quantity:1};account.tradeEscrow={ore:1};
  const before=structuredClone(account),capacity=pilot.cargoCapacity;
  const refund={revision:5,action:'reset'};
  assert.match(changeTrainingAllocation(pilot,refund).reason,/Free 1 hold unit/);
  assert.deepEqual(account,before);assert.equal(pilot.cargoCapacity,capacity);
  delete account.tradeEscrow;
  assert.ok(changeTrainingAllocation(pilot,refund).ok);
  assert.equal(pilot.cargoCapacity,original);
});

test('loaded retrofit ammunition blocks a mass refund on the active or parked ship',()=>{
  const {pilot,account,order}=trainingBerth();
  trainToMax(pilot,'mass-1');
  order('installRetrofit',{optionId:'gun'});
  order('buyOutfit',{outfitId:'railgun',mountId:'retrofit-port'});
  order('buyOutfit',{outfitId:'railgun',mountId:'flank'});
  order('buyOutfit',{outfitId:'portMarines'});
  const limit=describeLoadout(pilot.loadoutId).hull.outfitMassKg;
  assert.ok(resolvePilotLoadout(pilot).massKg<=limit);
  order('rearm',{quantity:20,mountId:'retrofit-port'});
  const loaded=resolvePilotLoadout(pilot),refund={revision:5,action:'reset'};
  assert.ok(loaded.massKg>limit&&loaded.massKg<=loaded.hull.outfitMassKg);
  const refusal=changeTrainingAllocation(pilot,refund);
  assert.ok(refusal.reason.includes(loaded.hull.name)&&refusal.reason.includes('kg'));
  order('buyFleetHull',{hullId:'aurora'});
  order('switchHull',{shipId:account.parkedShips[0].id});
  assert.equal(pilot.hullId,'aurora');
  const before=structuredClone(account);
  assert.match(changeTrainingAllocation(pilot,refund).reason,/parked/);
  assert.deepEqual(account,before);
  account.parkedShips[0].mountAmmo['retrofit-port']=0;
  assert.ok(changeTrainingAllocation(pilot,refund).ok);
});

test('legacy accounts start at zero XP and accumulation saturates at the safe integer limit',()=>{
  const account={};
  assert.equal(trainingView(account).xp,0);
  assert.equal(awardTrainingXp(account,10),10);
  assert.equal(awardTrainingXp(account,Number.NaN),0);
  assert.equal(awardTrainingXp(account,5000),5000);
  assert.equal(awardTrainingXp(account,1),1);
  assert.equal(trainingView(account).xp,5011);
  account.training.xp=Number.MAX_SAFE_INTEGER-2;
  assert.equal(awardTrainingXp(account,100),2);
  assert.equal(trainingView(account).xp,Number.MAX_SAFE_INTEGER);
  assert.equal(awardTrainingXp(account,1),0);
});

test('training in flight spends only one earned point and rejects stale or forged allocations',()=>{
  const pilot={account:{},docked:false};
  awardTrainingXp(pilot.account,75);
  const request={revision:0,action:'train',skillId:'beam-1'};
  for(const invalid of [null,{revision:0,ranks:{'beam-1':1}},{...request,ranks:{}},{...request,skillId:'beam-2'},{...request,skillId:'__proto__'}]){
    assert.equal(changeTrainingAllocation(pilot,invalid).ok,false);
  }
  assert.deepEqual(changeTrainingAllocation(pilot,request),{ok:true,revision:1});
  assert.equal(changeTrainingAllocation(pilot,request).ok,false);
  assert.equal(changeTrainingAllocation(pilot,{...request,revision:1}).ok,false);
  assert.equal(changeTrainingAllocation(pilot,{revision:1,action:'reset'}).ok,false);
  assert.equal(changeTrainingAllocation(pilot,{revision:1,ranks:{}}).ok,false);
  assert.deepEqual(trainingView(pilot.account).ranks,{'beam-1':1});
  grantChapterReset(pilot.account,3);
  grantChapterReset(pilot.account,5);
  awardTrainingXp(pilot.account,1);
  assert.equal(trainingView(pilot.account).resets,2);
  const reset={revision:1,action:'reset'};
  assert.equal(changeTrainingAllocation(pilot,{...reset,skillId:'beam-1'}).ok,false);
  assert.equal(changeTrainingAllocation(pilot,reset).ok,true);
  assert.equal(changeTrainingAllocation(pilot,reset).ok,false);
  assert.equal(changeTrainingAllocation(pilot,{...reset,revision:2}).ok,false);
  assert.equal(trainingView(pilot.account).resets,1);
  assert.equal(trainingView(pilot.account).xp,76);
  assert.deepEqual(trainingView(pilot.account).ranks,{});
  assert.ok(changeTrainingAllocation(pilot,{...request,revision:2,skillId:'gun-1'}).ok);
  assert.deepEqual(pilot.account.training.resetChapters,[3,5]);
});
test('below the level limit any port resets skills for free, as often as asked, and leaves banked resets alone',()=>{
  const {pilot}=trainingBerth();
  pilot.account.training.xp=pilotTrainingXpForLevel(5);
  grantChapterReset(pilot.account,3);
  for(let revision=0;revision<4;revision+=2){
    assert.ok(changeTrainingAllocation(pilot,{revision,action:'train',skillId:'beam-1'}).ok);
    assert.equal(changeTrainingAllocation(pilot,{revision:revision+1,action:'reset'},{activeTechnique:true}).ok,false);
    assert.ok(changeTrainingAllocation(pilot,{revision:revision+1,action:'reset'}).ok);
    assert.deepEqual(trainingView(pilot.account).ranks,{});
    assert.equal(trainingView(pilot.account).resets,1);
  }
  assert.ok(changeTrainingAllocation(pilot,{revision:4,action:'train',skillId:'beam-1'}).ok);
  pilot.account.training.resets=0;pilot.docked=false;
  assert.match(changeTrainingAllocation(pilot,{revision:5,action:'reset'}).reason,/Dock/);
});
test('flight retraining preserves cooldowns and blocks unsafe states',()=>{
  const pilot={docked:false,hull:100,account:{training:{xp:3510,revision:0,ranks:{'active-1':1},cooldowns:{secondWind:24}}}};
  grantChapterReset(pilot.account,3);
  const request={revision:0,action:'reset'};
  for(const condition of [{jump:{phase:'charging'}},{jump:{phase:'hyperspace'},hyper:{}}]){
    const copy=structuredClone(pilot);
    assert.equal(changeTrainingAllocation({...copy,...condition},request).ok,true,'a jump is no bar');
  }
  for(const condition of [{disabled:true},{hull:0},{trainingRecoverySeconds:1}]){
    assert.equal(changeTrainingAllocation({...pilot,...condition},request).ok,false);
    assert.equal(pilot.account.training.revision,0);
  }
  assert.equal(changeTrainingAllocation(pilot,request,{activeTechnique:true}).ok,false);
  assert.equal(changeTrainingAllocation(pilot,request).ok,true);
  assert.equal(pilot.account.training.cooldowns.secondWind,24);
  assert.deepEqual(pilot.account.training.ranks,{});
});
