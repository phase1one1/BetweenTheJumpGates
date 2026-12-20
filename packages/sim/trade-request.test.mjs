import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,createWorld,interactionPoint,setInput,tick} from './flight.mjs';
import {createTradeRequestBook,tradeLocationReason,tradeRequestReasons,tradeRequestTtlMs} from './trade-request.mjs';

const at=(id,over={})=>({id,name:id.toUpperCase(),systemId:'epsilon',docked:true,jump:false,portId:'station',restricted:false,...over});
function clock(){
  let t=1_000_000;
  return {now:()=>t,advance:ms=>{t+=ms;}};
}
const book=()=>{const c=clock();return {c,book:createTradeRequestBook({now:c.now})};};

test('location rules: same system, both docked, same station, not self, not restricted',()=>{
  assert.equal(tradeLocationReason(at('a'),at('b')),null);
  assert.equal(tradeLocationReason(at('a'),at('a')),'self');
  assert.equal(tradeLocationReason(at('a'),null),'unknown');
  assert.equal(tradeLocationReason(at('a'),at('b',{systemId:'new_harbor'})),'system');
  assert.equal(tradeLocationReason(at('a',{docked:false}),at('b')),'requester-flight');
  assert.equal(tradeLocationReason(at('a'),at('b',{docked:false,portId:null})),'target-flight');
  assert.equal(tradeLocationReason(at('a'),at('b',{jump:true})),'target-flight');
  assert.equal(tradeLocationReason(at('a'),at('b',{portId:'surface'})),'berth');
  assert.equal(tradeLocationReason(at('a',{restricted:true}),at('b',{restricted:true})),'restricted');
  for(const code of ['self','system','target-flight','berth','blocked','pending','target-busy'])assert.ok(tradeRequestReasons[code]);
});

test('a request lives 30 s and then lapses without blocking the requester',()=>{
  const {c,book:b}=book();
  const sent=b.request(at('a'),at('b'));
  assert.equal(sent.ok,true);assert.equal(sent.request.expires-c.now(),tradeRequestTtlMs);assert.equal(tradeRequestTtlMs,30000);
  c.advance(29999);assert.deepEqual(b.expire(),[]);assert.ok(b.view('a').outgoing);
  c.advance(1);
  const lapsed=b.expire();
  assert.equal(lapsed.length,1);assert.equal(b.view('a'),undefined);assert.equal(b.view('b'),undefined);
  assert.equal(b.blocked('a','b'),false);
  assert.equal(b.request(at('a'),at('b')).ok,true);
});

test('only one outgoing request per captain and one incoming per target',()=>{
  const {book:b}=book();
  assert.equal(b.request(at('a'),at('b')).ok,true);
  assert.equal(b.request(at('a'),at('c')).code,'pending');
  assert.equal(b.request(at('c'),at('b')).code,'target-busy');
  assert.equal(b.request(at('c'),at('a')).ok,true,'a target may still ask someone else');
  assert.equal(b.view('a').outgoing.to,'b');assert.equal(b.view('b').incoming.from,'a');
});

test('accept hands back the request, withdraws every other request involving either captain, and only the target may accept',()=>{
  const {book:b}=book();
  const first=b.request(at('a'),at('b')).request;
  b.request(at('b'),at('c'));
  assert.equal(b.accept('a',first.id),null,'the requester cannot accept');
  assert.equal(b.accept('c',first.id),null);
  assert.equal(b.accept('b','nope'),null);
  const accepted=b.accept('b',first.id);
  assert.equal(accepted.id,first.id);
  assert.equal(b.view('a'),undefined);assert.equal(b.view('b'),undefined);assert.equal(b.view('c'),undefined,'b\'s own outgoing request was withdrawn');
  assert.equal(b.accept('b',first.id),null,'answered once');
});

test('an expired request cannot be accepted',()=>{
  const {c,book:b}=book();
  const {request}=b.request(at('a'),at('b'));
  c.advance(tradeRequestTtlMs);
  assert.equal(b.accept('b',request.id),null);
});

test('decline blocks that requester from that target until the requester lands again; other targets and the reverse direction are unaffected',()=>{
  const {book:b}=book();
  const {request}=b.request(at('a'),at('b'));
  assert.equal(b.decline('a',request.id),null,'only the target can decline');
  assert.ok(b.decline('b',request.id));
  assert.deepEqual(b.view('a'),{blocked:['b']});
  const again=b.request(at('a'),at('b'));
  assert.equal(again.ok,false);assert.equal(again.code,'blocked');assert.match(again.reason,/next landing/);
  assert.equal(b.request(at('a'),at('c')).ok,true,'another captain can still be asked');
  b.cancel('a');
  assert.equal(b.request(at('b'),at('a')).ok,true,'the block is per requester and target');
  b.cancel('b');
  b.landed('b');assert.equal(b.request(at('a'),at('b')).code,'blocked','b landing does not end a\'s block');
  b.landed('a');
  assert.equal(b.view('a'),undefined);
  assert.equal(b.request(at('a'),at('b')).ok,true);
});

test('cancel by the requester sets no block',()=>{
  const {book:b}=book();
  b.request(at('a'),at('b'));
  assert.ok(b.cancel('a'));assert.equal(b.cancel('a'),null);
  assert.equal(b.request(at('a'),at('b')).ok,true);
});

test('revalidate withdraws a request when a captain undocks, moves to another station or disappears',()=>{
  const {book:b}=book();
  const world={a:at('a'),b:at('b'),c:at('c')};
  b.request(world.a,world.b);b.request(world.c,world.a);
  assert.deepEqual(b.revalidate(id=>world[id]),[]);
  world.b={...world.b,docked:false,portId:null};
  const dropped=b.revalidate(id=>world[id]);
  assert.deepEqual(dropped.map(d=>[d.request.from,d.code]),[['a','target-flight']]);
  assert.equal(b.view('c').outgoing.to,'a');
  delete world.a;
  assert.deepEqual(b.revalidate(id=>world[id]??null).map(d=>d.code),['unknown']);
  assert.equal(b.view('c'),undefined);
});

test('leave clears the captain\'s requests and every block naming them',()=>{
  const {book:b}=book();
  const r1=b.request(at('a'),at('b')).request;b.decline('b',r1.id);
  const r2=b.request(at('c'),at('a')).request;b.decline('a',r2.id);
  assert.equal(b.blocked('a','b'),true);assert.equal(b.blocked('c','a'),true);
  b.request(at('d'),at('a'));
  const ended=b.leave('a');
  assert.equal(ended.length,1);
  assert.equal(b.blocked('a','b'),false);assert.equal(b.blocked('c','a'),false);
  assert.equal(b.view('d'),undefined);
});

test('occupied captains are refused',()=>{
  const {book:b}=book();
  assert.equal(b.request(at('a'),at('b'),{occupied:id=>id==='b'}).code,'occupied');
  assert.equal(b.request(at('a'),at('b'),{occupied:id=>id==='a'}).code,'requester-occupied');
});

test('the flight sim counts each landing so a block can end at the next dock event',()=>{
  const world=createWorld();
  addPilot(world,'lead','Lead');addPilot(world,'visitor','Visitor');
  const visitor=world.pilots.get('visitor');
  let seq=0;
  // The interact key is a latch: release it between presses.
  const press=()=>{for(const interact of [false,true]){assert.equal(setInput(world,'visitor',{seq:seq++,interact}),true);tick(world,1/30);}};
  const {x,y,z}=interactionPoint(world.sites.find(site=>site.id==='station'));
  const park=()=>Object.assign(visitor,{x,y,z,vx:0,vy:0,vz:0,speed:0});
  assert.equal(visitor.dockCount,undefined);
  park();press();
  assert.equal(visitor.docked,true);assert.equal(visitor.dockCount,1);
  press();
  assert.equal(visitor.docked,false);assert.equal(visitor.dockCount,1,'undocking is not a landing');
  park();press();
  assert.equal(visitor.docked,true);assert.equal(visitor.dockCount,2);
});
