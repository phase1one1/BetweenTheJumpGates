import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,joinRegion} from '../../packages/sim/regional.mjs';
import {createExchange} from './exchange.mjs';
import {createTradeRequests} from './trade-requests.mjs';

function berth(ids=['a','b','c']){
  const region=createRegion();
  for(const id of ids)joinRegion(region,id,id.toUpperCase());
  let t=5_000_000;
  const clock={now:()=>t,advance:ms=>{t+=ms;}};
  const exchange=createExchange(region);
  const requests=createTradeRequests(region,exchange,{now:clock.now});
  const world=region.get('epsilon');
  const pilot=id=>world.pilots.get(id);
  // The sim's setDocked adds one to dockCount at every landing; the tests do the same by hand.
  const land=(id,portId='station')=>{const p=pilot(id);Object.assign(p,{docked:true,portId});p.dockCount=(p.dockCount??0)+1;};
  const launch=id=>Object.assign(pilot(id),{docked:false,portId:null});
  for(const id of ids)land(id);
  requests.tick();
  return {region,world,exchange,requests,clock,pilot,land,launch};
}
const ask=(rig,from,to)=>{rig.requests.order(from,{action:'request',id:to});return rig.requests.view(to)?.incoming;};

test('a request reaches a captain docked at the same station and accept opens the existing player trade for both',()=>{
  const rig=berth();
  const incoming=ask(rig,'a','b');
  assert.equal(incoming.name,'A');assert.equal(incoming.portId,'station');
  assert.equal(rig.requests.view('a').outgoing.to,'b');
  assert.match(rig.requests.view('a').notice,/Waiting/);
  assert.equal(rig.exchange.view('a'),undefined);
  rig.requests.order('b',{action:'accept',id:incoming.id});
  for(const id of ['a','b']){
    const offer=rig.exchange.view(id);
    assert.equal(offer.kind,'player');assert.equal(offer.from,'a');assert.equal(offer.to,'b');
  }
  assert.match(rig.pilot('b').account.exchangeReceipt,/Trade opened with A/);
  assert.equal(rig.requests.view('a')?.outgoing,undefined);assert.equal(rig.requests.view('b')?.incoming,undefined);
});

test('decline blocks the requester until their next landing and the block survives the target launching and landing',()=>{
  const rig=berth();
  const incoming=ask(rig,'a','b');
  rig.requests.order('b',{action:'decline',id:incoming.id});
  assert.equal(rig.exchange.view('a'),undefined);
  assert.deepEqual(rig.requests.view('a').blocked,['b']);
  assert.match(rig.requests.view('a').notice,/declined/);
  rig.requests.order('a',{action:'request',id:'b'});
  assert.equal(rig.requests.view('b'),undefined,'no second popup');
  assert.match(rig.requests.view('a').notice,/next landing/);
  // The target's own flight changes nothing.
  rig.launch('b');rig.requests.tick();rig.land('b');rig.requests.tick();
  assert.deepEqual(rig.requests.view('a').blocked,['b']);
  // C is a different target.
  assert.ok(ask(rig,'a','c'));rig.requests.order('a',{action:'cancel'});
  // The requester departs and lands again.
  rig.launch('a');rig.requests.tick();
  assert.deepEqual(rig.requests.view('a').blocked,['b'],'departing alone does not clear it');
  rig.land('a');rig.requests.tick();
  assert.equal(rig.requests.view('a')?.blocked?.length??0,0);
  assert.ok(ask(rig,'a','b'),'asking works again after landing');
});

test('validation: same system, both docked at the same station, not self, no pending request, nobody in a trade',()=>{
  const rig=berth();
  const reject=(from,to,pattern)=>{rig.requests.order(from,{action:'request',id:to});assert.match(rig.requests.view(from)?.notice??'',pattern);assert.equal(rig.requests.view(to)?.incoming,undefined);};
  reject('a','a',/yourself/);
  reject('a','nobody',/not available/);
  rig.launch('b');
  reject('a','b',/In flight · can trade when docked at the same station/);
  rig.land('b','surface');
  reject('a','b',/another station/);
  rig.land('b','station');
  rig.launch('a');
  reject('a','b',/Dock at a station/);
  rig.land('a');
  assert.ok(ask(rig,'a','b'));
  rig.requests.order('a',{action:'request',id:'c'});assert.match(rig.requests.view('a').notice,/pending/);
  assert.equal(rig.requests.view('c')?.incoming,undefined,'one outgoing request at a time');
  rig.requests.order('c',{action:'request',id:'b'});assert.match(rig.requests.view('c').notice,/answering another request/);
  rig.requests.order('b',{action:'accept',id:rig.requests.view('b').incoming.id});
  reject('c','a',/already in a trade/);
  reject('a','c',/current trade/);
});

test('a captain in another system is refused',()=>{
  const rig=berth(['a']);
  joinRegion(rig.region,'z','Z');
  const world=rig.region.get('epsilon'),other=rig.region.get('new_harbor');
  const z=world.pilots.get('z');world.pilots.delete('z');other.pilots.set('z',z);
  Object.assign(z,{docked:true,portId:'station'});
  rig.requests.order('a',{action:'request',id:'z'});
  assert.match(rig.requests.view('a').notice,/another system/);
});

test('trade-restricted systems refuse requests',()=>{
  const rig=berth(['a','b']);
  rig.world.tradeRestricted=true;
  rig.requests.order('a',{action:'request',id:'b'});
  assert.match(rig.requests.view('a').notice,/closed/);
});

test('an unanswered request expires after 30 s with a note to the requester, and it is not a block',()=>{
  const rig=berth();
  ask(rig,'a','b');
  rig.clock.advance(29999);rig.requests.tick();
  assert.ok(rig.requests.view('b').incoming);
  rig.clock.advance(1);rig.requests.tick();
  assert.equal(rig.requests.view('b'),undefined);
  assert.match(rig.requests.view('a').notice,/did not answer/);
  assert.equal(rig.requests.view('a').outgoing,undefined);
  assert.deepEqual(rig.requests.view('a').blocked??[],[]);
  assert.ok(ask(rig,'a','b'));
});

test('accepting after expiry or by the wrong captain opens nothing',()=>{
  const rig=berth();
  const incoming=ask(rig,'a','b');
  rig.requests.order('c',{action:'accept',id:incoming.id});
  rig.requests.order('a',{action:'accept',id:incoming.id});
  assert.equal(rig.exchange.view('a'),undefined);
  rig.clock.advance(30000);
  rig.requests.order('b',{action:'accept',id:incoming.id});
  assert.equal(rig.exchange.view('a'),undefined);assert.equal(rig.exchange.view('b'),undefined);
  assert.match(rig.requests.view('b').notice,/no longer open/);
});

test('either captain leaving the berth withdraws the request and the popup',()=>{
  for(const mover of ['a','b']){
    const rig=berth();
    ask(rig,'a','b');
    rig.launch(mover);rig.requests.tick();
    assert.equal(rig.requests.view('b')?.incoming,undefined);
    assert.equal(rig.requests.view('a').outgoing,undefined);
    assert.match(rig.requests.view('a').notice,/no longer at your berth|Dock/);
  }
});

test('the requester can withdraw; the target popup disappears and nothing is blocked',()=>{
  const rig=berth();
  ask(rig,'a','b');
  rig.requests.order('a',{action:'cancel'});
  assert.equal(rig.requests.view('b'),undefined);
  assert.deepEqual(rig.requests.view('a').blocked??[],[]);
  assert.ok(ask(rig,'a','b'));
});

test('disconnect clears requests and blocks naming the captain',()=>{
  const rig=berth();
  rig.requests.order('b',{action:'decline',id:ask(rig,'a','b').id});
  assert.deepEqual(rig.requests.view('a').blocked,['b']);
  rig.requests.leave('b');
  assert.deepEqual(rig.requests.view('a').blocked??[],[],'a block naming a departed target is cleared');
  const incoming=ask(rig,'a','c');
  rig.requests.leave('a');
  assert.equal(rig.requests.view('c')?.incoming,undefined);
  assert.ok(incoming);
  assert.match(rig.requests.view('c').notice,/disconnected/);
  // The requester's own blocks are cleared as well.
  rig.requests.order('b',{action:'decline',id:ask(rig,'c','b').id});
  assert.deepEqual(rig.requests.view('c').blocked,['b']);
  rig.requests.leave('c');
  assert.equal(rig.requests.view('c')?.blocked?.length??0,0);
});

test('malformed orders are ignored',()=>{
  const rig=berth();
  for(const bad of [undefined,null,'x',{},{action:7},{action:'request'},{action:'request',id:{}},{action:'request',id:'x'.repeat(200)},{action:'accept'},{action:'bogus',id:'b'}])
    assert.doesNotThrow(()=>rig.requests.order('a',bad));
  assert.equal(rig.requests.view('b'),undefined);
});
