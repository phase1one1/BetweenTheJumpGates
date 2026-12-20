import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot,tick} from './flight.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {ensureStandingPatrols} from './fleet-ops.mjs';
import {launchRaider} from './raider-encounters.mjs';
import {setSceneHold} from './scene-hold.mjs';
import {patrolOrder,patrolPose} from './patrol-response.mjs';
import {dispatchFor,patrolOffer,requestPatrol,takePatrolNotice} from './patrol-dispatch.mjs';
import {TICK_HZ} from './tick-rate.mjs';
import {seedSimRandom} from './sim-random.mjs';

const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const step=w=>tick(w,1/TICK_HZ);
const services=q=>q?.choices.map(c=>c.service);
function flight(score=40,id='sol',year=2258){
  const w=createWorld(id);
  seedSimRandom(w,44);
  stampWorldWar(w,year,{},false);
  ensureStandingPatrols(w);
  addPilot(w,'p','First');
  const p=w.pilots.get('p');
  Object.assign(p,{x:9000,y:5000,z:12000,ammo:0,hull:p.maxHull-15});
  Object.assign(p.account,{credits:500,missionStanding:{earth:score}});
  const contact={kind:'port',id:w.sites.find(site=>site.kind==='port').id};
  const waves=w.fleetWaves.filter(wave=>wave.standing&&!wave.retired);
  const ships=waves.flatMap(wave=>wave.members.slice(1));
  const hail=(c=contact)=>patrolOffer(w,p,c);
  const call=(service,q=hail())=>requestPatrol(w,p,{kind:q.kind,id:q.id,action:'patrol',token:q.token,service});
  return {w,p,hail,call,contact,ships};
}
function near(c,p,d=280){
  Object.assign(c,{x:p.x+d,y:p.y,z:p.z,returningToRoute:true});
}

test('live port and fleet reports use the local authority and personal band boundaries',()=>{
  const {w,p,hail,ships}=flight(14);
  assert.equal(hail(),undefined);
  p.account.missionStanding.earth=15;
  assert.deepEqual(services(hail()),[]);
  launchRaider(w,p);
  assert.match(hail({kind:'traffic',id:ships[0].id}).line,/1 outlaw contact/);
  assert.equal(hail({kind:'traffic',id:w.raiders[0].id}),undefined);
  w.raiders[0].missionEntity=true;
  assert.match(hail().line,/0 outlaw/);
  w.raiders[0].destroyed=true;
  for(const [standing,expected] of [[39,[]],[40,['defend','repair','supply']],[74,['defend','repair','supply']],
    [75,['defend','escort','repair','supply']]]){
    p.account.missionStanding.earth=standing;
    assert.deepEqual(services(hail()),expected);
  }
  const occupied=flight(100,'narn',2260);
  occupied.p.account.missionStanding={narn:80};
  assert.equal(occupied.hail(),undefined);
  occupied.p.account.missionStanding={centauri:40};
  assert.match(occupied.hail().name,/Centauri/);
  assert.equal(flight(100,'epsilon').hail(),undefined);
});

test('a distant emergency response closes under power, fights a real attacker and releases without duplicating ships',()=>{
  const {w,p,ships,call}=flight();
  for(const [i,c] of ships.entries())near(c,p,5200+400*i);
  launchRaider(w,p);
  assert.match(call('defend').line,/inbound/);
  const ship=dispatchFor(w,p).ships[0],before=gap(ship,p);
  step(w);
  assert.equal(ship.npcTarget,w.raiders[0].id);
  assert.ok(gap(ship,p)>before-50);
  for(let i=0;i<2*TICK_HZ;i++)step(w);
  assert.ok(gap(ship,p)<before);
  w.raiders[0].destroyed=true;
  step(w);
  assert.equal(patrolOrder(w,ship)?.mode,'defend');
  assert.ok(!ship.npcTarget);
  assert.ok(w.fleetWaves.flatMap(g=>g.members).includes(ship));
  w.tick=dispatchFor(w,p).until;
  step(w);
  assert.ok(!patrolOrder(w,ship));
  assert.match(takePatrolNotice(p).line,/Time limit/);
});

test('escort screens the way to the gate beyond automatic range and duration, with a second available hull at distinguished',()=>{
  for(const score of [89,90]){
    const {w,p,ships,call}=flight(score);
    assert.match(call('escort').line,/gate/);
    const job=dispatchFor(w,p);
    assert.equal(job.ships.length,score===90?2:1);
    assert.ok(job.ships.every(c=>ships.includes(c)));
    w.tick+=40*TICK_HZ;
    step(w);
    const [ship]=job.ships,pose=patrolPose(patrolOrder(w,ship));
    assert.ok(gap(w.gate,pose)<gap(w.gate,p));
    if(score===90){
      p.account.missionStanding.earth=89;
      step(w);
      assert.equal(job.ships.length,1);
    }
    Object.assign(p,{x:w.gate.x,y:w.gate.y,z:w.gate.z});
    step(w);
    assert.equal(dispatchFor(w,p),undefined);
    assert.ok(!patrolOrder(w,ship));
    assert.match(takePatrolNotice(p).line,/Protected/);
  }
});

test('one available ship cannot be borrowed by two pilots or held after a release, disconnect or quick rejoin',()=>{
  const {w,p,hail,call,ships,contact}=flight(90);
  for(const c of ships.slice(1))c.assistTarget='mission';
  p.legalId='seat';
  addPilot(w,'b','Second');
  const b=w.pilots.get('b');
  Object.assign(b,{x:p.x+500,y:p.y,z:p.z});
  b.account.missionStanding={earth:90};
  const quote=hail();
  assert.match(call('escort',quote).line,/inbound/);
  assert.equal(call('escort',quote),undefined);
  assert.equal(dispatchFor(w,p).ships.length,1);
  assert.match(patrolOffer(w,b,contact).line,/No patrol/);
  assert.match(call('release').line,/released/);
  assert.match(hail().line,/Next call/);
  assert.ok(services(patrolOffer(w,b,contact)).includes('escort'));
  w.tick+=100*TICK_HZ;
  call('escort');
  w.pilots.delete(p.id);
  step(w);
  assert.ok(!dispatchFor(w,p));
  b.legalId='seat';
  assert.match(patrolOffer(w,b,contact).line,/Next call/);
});

test('paid services wait for a slow, safe rendezvous, charge the quote once and consume the available field kit',()=>{
  for(const service of ['repair','supply']){
    const {w,p,ships,hail,call}=flight();
    for(const c of ships.slice(1))c.assistTarget='mission';
    const quote=hail(),choice=quote.choices.find(c=>c.service===service);
    const price=Number(choice.label.match(/(\d+) cr/)[1]),balance=p.account.credits;
    assert.match(call(service,quote).line,/on arrival/);
    const [ship]=dispatchFor(w,p).ships;
    step(w);
    assert.equal(p.account.credits,balance);
    near(ship,p);p.speed=100;
    step(w);
    assert.equal(p.account.credits,balance);
    p.speed=0;p.shieldDelay=1;
    step(w);
    assert.equal(p.account.credits,balance);
    p.shieldDelay=0;
    step(w);
    assert.equal(p.account.credits,balance-price);
    if(service==='repair')assert.equal(p.hull,p.maxHull);
    else assert.ok(p.ammo>0);
    assert.match(takePatrolNotice(p).line,/paid/);
    assert.equal(takePatrolNotice(p),undefined);
    assert.equal(call(service,quote),undefined);
    step(w);
    assert.equal(p.account.credits,balance-price);
    w.tick+=95*TICK_HZ;
    assert.match(hail().line,/depleted/);
    w.tick+=30*TICK_HZ;
    assert.ok(services(hail()).includes(service==='repair'?'supply':'repair'));
  }
});

test('revocation, combat duty, loss of funds and mission holds cancel a paid request without a charge',()=>{
  for(const reason of ['alert','orders','hold','funds','disabled','docked','jump','standing','closed','other ship']){
    const {w,p,call}=flight();
    call('repair');
    const [ship]=dispatchFor(w,p).ships,damaged=p.hull;
    near(ship,p);
    if(reason==='alert')p.account.attackedFactions={earth:60};
    if(reason==='orders')ship.assistTarget='mission';
    if(reason==='hold')setSceneHold(w,{pilots:new Set([p.id]),ships:new Set()});
    if(reason==='funds')p.account.credits=0;
    if(reason==='disabled')ship.disabled=true;
    if(reason==='docked')p.docked=true;
    if(reason==='jump')p.jump={phase:'departing'};
    if(reason==='standing')p.account.missionStanding.earth=39;
    if(reason==='closed')w.dockingClosed=true;
    if(reason==='other ship')p.account.shipGeneration=1;
    const balance=p.account.credits;
    step(w);
    assert.equal(dispatchFor(w,p),undefined,reason);
    assert.equal(p.hull,damaged,reason);
    assert.equal(p.account.credits,balance,reason);
  }
});

test('a stale offer, changed magazine, unearned request and insufficient funds never buy a dispatch',()=>{
  const {w,p,hail,call}=flight();
  assert.match(call('escort').line,/changed/);
  const expired=hail();
  w.tick+=35*TICK_HZ;
  assert.match(call('repair',expired).line,/changed/);
  const stale=hail();
  p.ammo=999;
  assert.match(call('supply',stale).line,/Hail again/);
  p.account.credits=0;
  assert.match(call('repair').line,/Insufficient/);
  assert.ok(!dispatchFor(w,p));
});
