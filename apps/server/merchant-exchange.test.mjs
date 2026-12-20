import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {unlink} from 'node:fs/promises';
import test from 'node:test';
import {activeFleetContacts,fleetMemberView} from '../../packages/sim/faction-fleet.mjs';
import {merchantStock} from '../../packages/sim/merchant-market.mjs';
import {createRegion,joinRegion,tickRegion} from '../../packages/sim/regional.mjs';
import {createExchange} from './exchange.mjs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';

// New Harbor has a scheduled bonded freight line. Epsilon's first arrival can
// be a visiting patrol, so an exchange fixture should meet the freight line.
function meetMerchant(region){
  const start=region.get('epsilon'),world=region.get('new_harbor');
  for(const [id,pilot] of start.pilots){
    start.pilots.delete(id);
    world.pilots.set(id,pilot);
  }
  tickRegion(region,.1);
  const ship=activeFleetContacts(world).find(c=>c.id==='bonded-line-0');
  assert.ok(ship && fleetMemberView(world,ship).merchant,'New Harbor bonded freighter offers trade');
  for(const p of world.pilots.values())Object.assign(p,{x:ship.x+150,y:ship.y,z:ship.z,speed:0});
  return {world,ship};
}

function room(commit) {
  const region=createRegion();
  for(const id of ['a','b','c'])joinRegion(region,id,id);
  const {world,ship}=meetMerchant(region),[a,b,c]=world.pilots.values(),desk=createExchange(region,commit);
  function send(p,action,extra={}) {
    const offer=desk.view(p.id);
    desk.order(p.id,{action,seq:(p.account.tradeSeq??0)+1,id:offer?.id,revision:offer?.revision,...extra});
  }
  const hail=(p=a)=>desk.hail(p.id,'traffic',ship.id);
  return {world,a,b,c,desk,ship,hail,send};
}

test('recipient consent precedes all edits, further invitations and approvals',()=>{
  const {a,b,c,desk,send}=room();
  assert.equal(desk.hail(a.id,'pilots',b.id).ok,true);
  assert.equal(desk.hail(c.id,'pilots',b.id).ok,false);
  send(a,'accept-invite');send(a,'approve');send(b,'revise',{give:{credits:25}});
  assert.equal(desk.view(a.id).kind,'invitation');assert.equal(desk.view(b.id).ask,undefined);
  send(b,'decline-invite');assert.equal(desk.view(a.id),undefined);
  desk.hail(a.id,'pilots',b.id);desk.view(a.id).expires=0;send(b,'accept-invite');
  assert.equal(desk.view(b.id),undefined);assert.equal(a.account.credits,120);
});

test('both merchant ledgers settle at server prices once and conserved stock can be bought back',()=>{
  let writes=0;
  const {world,a,b,desk,ship,hail,send}=room(()=>writes++);
  const stock=merchantStock(world,ship),initial=a.account.credits;
  assert.equal(hail().ok,true);assert.equal(hail(b).ok,false);
  assert.equal(desk.hail(b.id,'pilots',a.id).ok,false);
  send(a,'quote-buy',{quantity:1,price:0});const offer=desk.view(a.id);
  assert.equal(offer.give.credits,stock.ask);assert.equal(offer.approvals[ship.id],true);
  send(a,'approve');send(a,'approve',{id:offer.id,revision:offer.revision});
  assert.equal(writes,1);assert.equal(ship.cargoStock,stock.stock-1);
  assert.equal(ship.creditStock,stock.funds+stock.ask);assert.equal(a.account.credits,initial-stock.ask);
  assert.equal(hail().ok,true);send(a,'quote-sell',{quantity:1,price:900});send(a,'approve');
  assert.equal(writes,2);assert.equal(ship.cargoStock,stock.stock);
  assert.equal(ship.creditStock,stock.funds+stock.ask-stock.bid);
  assert.equal(a.account.credits,initial-stock.ask+stock.bid);
});

test('stock, funds, range, ship activity and a save failure invalidate merchant transfers safely',()=>{
  let fail=true;
  const {a,b,desk,ship,hail,send}=room(()=>{if(fail)throw Error('save interrupted');});
  ship.manifest={id:'machine-spares',name:'Machine spares'};
  assert.equal(hail().ok,true);send(a,'quote-sell',{quantity:1});assert.deepEqual(desk.view(a.id).approvals,{});
  for(const n of [0,-1,1.2,99])send(a,'quote-buy',{quantity:n});
  assert.deepEqual(desk.view(a.id).approvals,{});
  send(a,'quote-buy',{quantity:1});ship.creditStock++;
  send(a,'approve');assert.deepEqual(desk.view(a.id).approvals,{});assert.equal(a.account.credits,120);
  const cargo=ship.cargoStock,cash=ship.creditStock;
  send(a,'quote-buy',{quantity:1});send(a,'approve');
  assert.deepEqual([a.account.credits,ship.cargoStock,ship.creditStock],[120,cargo,cash]);
  fail=false;a.speed=51;send(a,'approve');assert.equal(desk.view(a.id),undefined);
  a.speed=0;assert.equal(hail().ok,true);send(a,'quote-buy',{quantity:1});a.x+=1500;
  send(a,'approve');assert.equal(a.account.credits,120);assert.equal(hail().ok,false);
  assert.equal(hail(b).ok,true);ship.withdrawal='approach';desk.expire();
  assert.equal(desk.view(b.id),undefined);assert.equal(hail(b).ok,false);
});

test('a saved merchant purchase resumes with both balances and the reduced manifest',async()=>{
  const name='merchant-'+randomBytes(8).toString('hex'),key=saveSeatKey('c'.repeat(64));
  let region=createRegion(),save=openSortieSave(name);
  try{
    save.restore(region);save.join(region,'a',key,'Transporter','meridian-courier');
    const {world,ship}=meetMerchant(region),stock=merchantStock(world,ship);
    const desk=createExchange(region,()=>save.commit(region));
    assert.equal(desk.hail('a','traffic',ship.id).ok,true);
    const trade=desk.view('a');
    desk.order('a',{seq:1,id:trade.id,revision:trade.revision,action:'quote-buy',quantity:1});
    desk.order('a',{seq:2,id:trade.id,revision:trade.revision,action:'approve'});
    await save.close();region=createRegion();save=openSortieSave(name);
    save.restore(region);save.join(region,'returning',key,'Transporter','meridian-courier');
    const restored=region.get(world.systemId),buyer=restored.pilots.get('returning');
    const restoredShip=activeFleetContacts(restored).find(c=>c.id===ship.id);
    assert.equal(buyer.account.credits,120-stock.ask);assert.equal(buyer.account.crates,1);
    assert.deepEqual([restoredShip.cargoStock,restoredShip.creditStock],[stock.stock-1,stock.funds+stock.ask]);
    assert.equal(createExchange(region).view('returning'),undefined);
  }finally{
    await save.close();
    await unlink(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
  }
});

test('a ship with empty cash or a full manifest cannot quote a sale',()=>{
  const {a,desk,ship,hail,send}=room();
  a.account.crates=2;ship.creditStock=0;
  assert.equal(hail().ok,true);send(a,'quote-sell',{quantity:1});
  assert.deepEqual(desk.view(a.id).approvals,{});
  send(a,'approve');assert.equal(a.account.crates,2);send(a,'cancel');
  ship.creditStock=500;ship.cargoStock=ship.hullId==='bulk-freighter'?32:10;
  assert.equal(hail().ok,true);send(a,'quote-sell',{quantity:1});send(a,'approve');
  assert.deepEqual(desk.view(a.id).approvals,{});assert.equal(ship.creditStock,500);
});
