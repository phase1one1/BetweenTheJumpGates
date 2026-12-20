// Boarding credits scale with hull class and champions (owner decision 2026-11-27). Real spawn paths, real content.
import test from 'node:test';
import assert from 'node:assert/strict';
import {BOARDING_CHANNEL_MS,BOARDING_CREDIT_BONUS,BOARDING_CREDIT_CHAMPION,BOARDING_CREDIT_CLASS,advanceBoarding,boardPirate,
  boardingCreditClass,boardingCreditMinimum,boardingCredits,isChampionPrize} from './boarding.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {collectPrizes} from './boarding-credits.fixture.mjs';

const prizes=collectPrizes();
const mean=list=>list.reduce((a,b)=>a+b,0)/list.length;
const group=(champion,cls)=>prizes.filter(({ship})=>isChampionPrize(ship)===champion && boardingCreditClass(ship)===cls).map(({ship})=>boardingCredits(ship));

test('the real spawn paths produce prizes in every class, with champions',()=>{
  assert.ok(prizes.length>100,'collected '+prizes.length);
  for(const cls of Object.keys(BOARDING_CREDIT_CLASS))assert.ok(group(false,cls).length>0,'ordinary '+cls+' prizes exist');
  assert.ok(prizes.some(({ship})=>ship.championKey),'authored prize champions are present');
  assert.ok(prizes.some(({ship})=>ship.captainTier==='champion'),'drawn champion captains are present');
});

test('no real spawn path ever pays 0 credits on a successful board, even with an empty purse',()=>{
  for(const {label,ship} of prizes){
    const credits=boardingCredits(ship);
    assert.ok(Number.isInteger(credits) && credits>=boardingCreditMinimum(ship) && credits>0,label+' '+ship.id+' paid '+credits);
    for(const purse of [0,undefined,-5]){
      const broke={...ship,creditStock:purse,cargoStock:purse===undefined?0:ship.cargoStock};
      assert.ok(boardingCredits(broke)>=boardingCreditMinimum(ship),label+' '+ship.id+' with purse '+purse);
    }
  }
});

test('payouts rise with hull class and champions pay clearly more',()=>{
  const classes=Object.keys(BOARDING_CREDIT_CLASS);
  for(const champion of [false,true]){
    const means=classes.map(cls=>group(champion,cls)).map(list=>list.length?mean(list):undefined);
    const present=means.filter(value=>value!==undefined);
    for(let i=1;i<present.length;i++)assert.ok(present[i]>present[i-1],(champion?'champion':'ordinary')+' class means '+present);
  }
  for(const cls of classes){
    const ordinary=group(false,cls),champion=group(true,cls);
    if(ordinary.length && champion.length)assert.ok(mean(champion)>=2*mean(ordinary),cls+' champion mean '+mean(champion)+' vs '+mean(ordinary));
  }
});

test('payout bands: floor is the class bonus, a typical fighter board beats a 180 cr hardpoint retrofit, nothing trivialises missions',()=>{
  for(const {ship} of prizes){
    const floor=BOARDING_CREDIT_BONUS*BOARDING_CREDIT_CLASS[boardingCreditClass(ship)]*(isChampionPrize(ship)?BOARDING_CREDIT_CHAMPION:1);
    const credits=boardingCredits(ship);
    assert.ok(credits>=floor-1,ship.id+' under floor');
    assert.ok(credits<=3000,ship.id+' pays '+credits+', above the cap of 3000 (the best mission pays 1000)');
  }
  const fighters=group(false,'light');
  assert.ok(mean(fighters)>=100 && mean(fighters)<=180,'ordinary light mean '+mean(fighters));
  for(const cls of Object.keys(BOARDING_CREDIT_CLASS)){
    const ordinary=group(false,cls);
    if(ordinary.length)assert.ok(mean(ordinary)<=1000,cls+' ordinary mean '+mean(ordinary));
  }
});

test('a real boarding pays the new amount, shares it across a party including a docked member, and shows it on the manifest',()=>{
  const world=createWorld('new_harbor');
  world.randomPrize=()=>0;
  const target=world.targets.find(ship=>ship.championKey);
  for(const [id,name] of [['a','Ada'],['b','Ben'],['c','Cy']])addPilot(world,id,name);
  const [a,b,c]=['a','b','c'].map(id=>world.pilots.get(id));
  Object.assign(a,{x:target.x,y:target.y,z:target.z-55,speed:12,docked:false});
  Object.assign(c,{docked:true});
  Object.assign(target,{hull:target.maxHull*.05,disabled:true,boardingState:'disabled'});
  const expected=boardingCredits(target);
  assert.ok(expected>=boardingCreditMinimum(target) && isChampionPrize(target));
  const before=[a,b,c].map(p=>p.account.credits);
  world.sealLoot=()=>undefined;
  boardPirate(world,a,{action:'plunder',targetId:target.id},0);
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'plundered');
  const paid=[a,b,c].map((p,i)=>p.account.credits-before[i]);
  assert.equal(paid.reduce((x,y)=>x+y,0),expected,'the whole purse is paid out exactly once');
  assert.ok(Math.max(...paid)-Math.min(...paid)<=1,'shares differ by at most one credit '+paid);
  assert.ok(paid.every(value=>value>0),'every member, including the docked one, is paid');
  assert.deepEqual(target.prizeManifest.map(entry=>entry.credits).sort(),[...paid].sort(),'the manifest shows each share');
  assert.equal(target.creditStock,0);
  assert.match(a.account.receipt,new RegExp(String(paid[0])+' cr'));
});
