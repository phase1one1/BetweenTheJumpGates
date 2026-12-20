import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {advanceShots,fireMount} from './flight-combat.mjs';
import {configureDuels,disconnectDuel,duelView,requestDuel,tickDuels} from './pilot-duels.mjs';
import {legalOrder} from './space-law.mjs';
import {combatRecord} from './pilot-record.mjs';

function flight(){
  const world=createWorld('new_harbor'),region=new Map([[world.systemId,world]]);
  world.targets=[];
  const pilots=['Ada','Bran','Caro','Dara'].map((name,i)=>{
    addPilot(world,name,name);
    return Object.assign(world.pilots.get(name),{x:3200+(i>=2?500*i:0),y:230,z:2800+i*80,yaw:0,pitch:0,roll:0});
  });
  const [a,b,c,d]=pilots;
  const challenge=(p,t,requestId)=>requestDuel(region,p,{action:'challenge',targetId:t.id,requestId});
  const order=(p,action,credits)=>{const pair=duelView(region,p);return pair && requestDuel(region,p,{duelId:pair.id,revision:pair.revision,action,credits});};
  const fire=(p,group='primary')=>{p.capacitor=100;p.energyCooldown=p.kineticCooldown=0;fireMount(world,p,group,1/30);};
  return {region,world,a,b,c,d,challenge,order,fire};
}

test('two independent pairs only admit weapons from their own consenting opponent',()=>{
  const {world,region,a,b,c,d,challenge,order,fire}=flight();
  legalOrder(world,a,{action:'declare',target:b.id});legalOrder(world,b,{action:'declare',target:a.id});
  fire(a);assert.equal(b.shield,b.maxShield);
  assert.equal(challenge(a,b,'first'),true);
  assert.equal(challenge(c,b,'busy'),false);assert.equal(order(a,'accept'),false);
  fire(a);assert.equal(b.shield,b.maxShield);assert.equal(order(b,'accept'),true);
  assert.equal(challenge(c,d,'second'),true);assert.equal(order(d,'accept'),true);
  d.x=a.x;d.z=a.z+40;
  fire(a);assert.equal(d.shield,d.maxShield);assert.ok(b.shield<b.maxShield);
  fire(a,'secondary');const before=b.shield;
  assert.ok(order(b,'surrender'));assert.ok(challenge(a,b,'rematch'));assert.ok(order(b,'accept'));
  for(let i=0;i<14;i++)advanceShots(world,1/30);
  assert.equal(b.shield,before);assert.equal(duelView(region,d).opponentId,c.id);
});

test('distant wing pilots can consent while flight state and retry checks still apply',()=>{
  const {region,a,b,challenge,order}=flight();
  b.x+=10000;
  b.docked=true;assert.equal(challenge(a,b,'berth'),false);b.docked=false;
  assert.ok(challenge(a,b,'one'));
  b.x-=20000;assert.equal(tickDuels(region),false);
  assert.equal(order(a,'accept'),false);
  b.disabled=true;assert.equal(order(b,'accept'),false);b.disabled=false;
  assert.ok(order(b,'decline'));assert.equal(challenge(a,b,'one'),false);
  assert.ok(challenge(a,b,'two'));assert.ok(order(b,'accept'));
  b.account.credits=119;const pair=duelView(region,b),request={action:'surrender',duelId:pair.id,revision:pair.revision};
  assert.ok(requestDuel(region,b,request));assert.equal(requestDuel(region,b,request),false);
  assert.equal(a.account.credits,131);assert.equal(b.account.credits,108);
});

test('a pending challenge or its acceptance requires both pilots to stay in the same system',()=>{
  const {region,world,a,b,challenge,order}=flight();
  const remote=createWorld('riftwatch');region.set(remote.systemId,remote);
  assert.ok(challenge(a,b,'departure'));
  world.pilots.delete(b.id);remote.pilots.set(b.id,b);
  assert.equal(order(b,'accept'),false);
  assert.equal(tickDuels(region),true);
  assert.equal(challenge(a,b,'remote'),false);
  assert.deepEqual([a.account.credits,b.account.credits],[120,120]);
});

test('a jump already underway settles the standard prize before a delayed surrender acceptance',()=>{
  const {a,b,challenge,order}=flight();assert.ok(challenge(a,b,'gate'));assert.ok(order(b,'accept'));
  assert.ok(order(b,'offer-surrender',20));b.jump={};
  assert.equal(order(a,'accept-surrender'),false);
  assert.equal(a.account.lastDuel.reason,'jump');assert.equal(a.account.lastDuel.credits,12);
  assert.equal(b.account.credits,108);
});

test('disconnect, jump and dock forfeits settle once; disabling a ship leaves surrender and defeat available',()=>{
  for(const event of ['disconnect','jump','landing','defeat']){
    const {region,a,b,challenge,order,fire}=flight();assert.ok(challenge(a,b,event));assert.ok(order(b,'accept'));
    b.disabled=true;assert.equal(tickDuels(region),false);assert.equal(duelView(region,b).status,'active');
    if(event==='disconnect')assert.ok(disconnectDuel(region,b));
    else if(event==='jump'){b.jump={};assert.ok(tickDuels(region));}
    else if(event==='landing'){b.docked=true;assert.ok(tickDuels(region));}
    else{Object.assign(b,{shield:0,armor:0,hull:1});fire(a);assert.ok(b.trainingRecoverySeconds>0);}
    assert.equal(tickDuels(region),false);assert.equal(disconnectDuel(region,b),false);
    assert.equal(a.account.credits,132);assert.equal(b.account.credits,108);
    assert.deepEqual([a.account.lastDuel.won,b.account.lastDuel.reason],[true,event]);
    assert.deepEqual([combatRecord(a.account).duelWins,combatRecord(b.account).duelLosses,combatRecord(a.account).kills],[1,1,0]);
  }
});

test('an optional surrender premium adds to current ten percent only after the opposing pilot accepts the exact revision',()=>{
  const {region,a,b,challenge,order}=flight();assert.ok(challenge(a,b,'offer'));assert.ok(order(b,'accept'));
  assert.equal(order(b,'offer-surrender',109),false);
  assert.ok(order(b,'offer-surrender',25));const old=duelView(region,a);
  assert.equal(order(b,'accept-surrender'),false);assert.ok(order(a,'reject-surrender'));
  assert.ok(order(b,'offer-surrender',30));assert.equal(requestDuel(region,a,{action:'accept-surrender',duelId:old.id,revision:old.revision}),false);
  b.account.credits=22;assert.equal(order(a,'accept-surrender'),false);
  b.account.credits=100;
  b.account.lastDuel={won:true};
  a.account.combatRecord={kills:6};
  configureDuels(region,()=>{throw new Error('checkpoint refused');});
  assert.throws(()=>order(a,'accept-surrender'),/checkpoint refused/);
  assert.deepEqual([a.account.credits,b.account.credits],[120,100]);assert.ok(duelView(region,a));assert.equal(a.account.lastDuel,undefined);
  assert.deepEqual(a.account.combatRecord,{kills:6});assert.equal(b.account.combatRecord,undefined);
  let checkpoint;configureDuels(region,()=>{checkpoint=[a.account.lastDuel,b.account.lastDuel,a.account.credits,b.account.credits];});
  assert.ok(order(a,'accept-surrender'));assert.equal(checkpoint[0].credits,40);assert.equal(checkpoint[1].extra,30);
  assert.deepEqual(checkpoint.slice(2),[160,60]);assert.equal(disconnectDuel(region,b),false);
  assert.deepEqual([combatRecord(b.account).duelWins,combatRecord(b.account).duelLosses],[1,1]);
});
