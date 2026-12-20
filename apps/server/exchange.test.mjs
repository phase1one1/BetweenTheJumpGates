import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,joinRegion} from '../../packages/sim/regional.mjs';
import {createExchange,releaseEscrow} from './exchange.mjs';
import {tick} from '../../packages/sim/flight.mjs';

function crew(commit){
  const region=createRegion();
  for(const id of ['a','b'])joinRegion(region,id,id);
  const w=region.get('epsilon'),a=w.pilots.get('a'),b=w.pilots.get('b'),exchange=createExchange(region,commit);
  const seq={a:0,b:0};
  function send(id,action,fields={}){
    const offer=exchange.view(id);
    exchange.order(id,{action,id:offer?.id,revision:offer?.revision,seq:++seq[id],...fields});
  }
  function open(give){
    assert.equal(exchange.hail('a','pilots','b').ok,true);
    send('b','accept-invite');
    if(give)send('a','revise',{give});
  }
  return {a,b,w,region,exchange,send,open};
}

test('two captains review a revised swap of rolled equipment, credits and ordinary cargo',()=>{
  let writes=0;
  const {a,b,exchange,send,open}=crew(()=>writes++);
  const item={id:'rolled-a',name:'Drive trim governor',template:'drive-speed',rarity:'Rare',baseStat:4,rolledBonus:3,stat:7,tradeable:true};
  const warrant={id:'warrant-b',category:'certificate',template:'swift',tradeable:true};
  a.account.items=[item];a.account.commodityCargo={'machine-spares':1};a.account.ore=1;
  b.account.items=[warrant];b.account.crates=2;
  open({itemIds:[item.id],ore:1,commodities:{'machine-spares':1}});
  send('a','approve');assert.equal(a.account.items[0],item);
  send('b','revise',{give:{itemIds:[warrant.id],credits:30,crates:2}});
  const deal=exchange.view('a');
  assert.equal(deal.revision,4);assert.deepEqual(deal.approvals,{});
  send('a','approve',{revision:1});assert.deepEqual(deal.approvals,{});
  send('b','approve');b.z=400;send('a','approve');assert.equal(writes,0);
  b.z=0;exchange.tick();assert.equal(writes,1);
  assert.deepEqual(a.account.items,[warrant]);assert.deepEqual(b.account.items,[item]);
  assert.deepEqual([a.account.credits,b.account.credits,a.account.crates,b.account.crates,b.account.ore,b.account.commodityCargo['machine-spares']],[150,90,2,0,1,1]);
  assert.equal(exchange.view('a'),undefined);send('a','approve',{id:deal.id,revision:2});assert.equal(writes,1);
});

test('mutual approval brings two drifting ships to rest and settles the approved cargo once',()=>{
  let writes=0;
  const {a,b,w,exchange,send,open}=crew(()=>writes++);
  Object.assign(a,{x:-4100,y:2100,z:1000,yaw:1.5,roll:.7,vx:24,vy:3,vz:-9});
  Object.assign(b,{x:-3200,y:2390,z:1350,yaw:-2,roll:-.3,vx:-4,vy:6,vz:11});
  a.account.ore=1;open({ore:1});send('a','approve');exchange.tick();
  assert.equal(a.tradeHelm,undefined);
  send('b','approve');
  for(let i=0;i<3600 && exchange.view('a');i++){exchange.tick();tick(w,1/30);}
  assert.equal(writes,1);assert.equal(b.account.ore,1);
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<=80);
  assert.ok(a.speed<.05 && b.speed<.05);
  assert.equal(a.tradeHelm,undefined);
});

test('manual flight, incoming damage and revised terms disengage both helms without transferring goods',()=>{
  for(const cause of ['manual','damage','revision']){
    const {a,b,exchange,send,open}=crew();b.z+=1000;a.account.ore=1;
    open({ore:1});send('a','approve');send('b','approve');exchange.tick();
    assert.ok(a.tradeHelm && b.tradeHelm);
    if(cause==='manual')b.input={...b.input,turn:.6};
    if(cause==='damage')a.shieldDelay=1.4;
    if(cause==='revision')send('b','revise',{give:{credits:5}});
    exchange.tick();assert.equal(a.tradeHelm,undefined);assert.equal(b.tradeHelm,undefined);
    assert.deepEqual(exchange.view('a').approvals,{});assert.equal(a.account.ore,1);
  }
});

test('remote cargo waits for a common berth and remote credits settle immediately',()=>{
  const {a,b,w,region,exchange,send,open}=crew();
  const away=region.get('new_harbor');
  w.pilots.delete('b');away.pilots.set('b',b);
  open({credits:7});send('a','approve');send('b','approve');
  assert.equal(b.account.credits,127);
  a.account.ore=1;open({ore:1});send('a','approve');send('b','approve');
  exchange.tick();assert.equal(exchange.view('a').rendezvous,'waiting');assert.equal(b.tradeHelm,undefined);
  Object.assign(a,{docked:true,portId:'station'});
  away.pilots.delete('b');w.pilots.set('b',b);
  exchange.tick();assert.equal(b.tradeHelm,undefined);assert.equal(a.account.ore,1);
  Object.assign(b,{docked:true,portId:'station'});
  exchange.tick();assert.equal(b.account.ore,1);assert.equal(exchange.view('a'),undefined);
});

test('credit-only offers require both approvals; cancellation, leave, timeout and failed saves conserve funds',()=>{
  let fail=true;const {a,b,exchange,send,open}=crew(()=>{if(fail)throw Error('write failed');});
  for(const end of ['cancel','leave','expire']){
    open({credits:30});send('a','approve');
    if(end==='cancel')send('b','cancel');
    if(end==='leave')exchange.leave('b');
    if(end==='expire'){exchange.view('a').expires=0;exchange.expire();}
    assert.equal(exchange.view('b'),undefined);
    assert.equal(a.account.credits,120);
  }
  b.z=900;
  open({credits:30});send('b','approve');send('a','approve');
  assert.deepEqual(exchange.view('a').approvals,{});assert.equal(b.account.credits,120);
  fail=false;send('a','approve');assert.equal(b.account.credits,120);
  send('b','approve');assert.equal(b.account.credits,150);
});

test('server checks exact ownership, quantity, capacity and equipped state at settlement',()=>{
  const {a,b,exchange,send,open}=crew();
  const item={id:'part-a',tradeable:true,stat:12};a.account.items=[item];
  open({itemIds:['part-a','part-a']});assert.deepEqual(exchange.view('a').give.items,[]);
  send('a','revise',{give:{itemIds:['part-a']}});send('a','approve');
  a.account.installedItemId=item.id;send('b','approve');assert.equal(a.account.items[0],item);assert.deepEqual(exchange.view('a').approvals,{});
  delete a.account.installedItemId;
  a.account.crates=3;b.cargoCapacity=2;send('a','revise',{give:{crates:3}});
  send('a','approve');send('b','approve');assert.equal(a.account.crates,3);assert.ok(exchange.view('b'));
  const legacy={credits:1,tradeEscrow:{credits:3,crates:1,item}};
  releaseEscrow(legacy);releaseEscrow(legacy);assert.deepEqual(legacy.items,[item]);assert.equal(legacy.credits,4);
});

test('a trade sequence number far above the last is refused and does not block later orders (SRV-6)',()=>{
  const {a,exchange}=crew();
  exchange.order('a',{action:'cancel',seq:9e15});
  exchange.order('a',{action:'cancel',seq:10001});
  assert.equal(a.account.tradeSeq??0,0);
  exchange.order('a',{action:'cancel',seq:10000});
  assert.equal(a.account.tradeSeq,10000);
  exchange.order('a',{action:'cancel',seq:10001});
  assert.equal(a.account.tradeSeq,10001);
});
