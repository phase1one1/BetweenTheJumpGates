import assert from 'node:assert/strict';import{test}from'node:test';
import{createRegion,joinRegion}from'../../packages/sim/regional.mjs';import{createExchange}from'./exchange.mjs';
import{hardwareGrades,hardwareInstance}from'../../packages/sim/hardware-inventory.mjs';import{bondedStorageOrder}from'../../packages/sim/bonded-storage.mjs';
const gear=(id,extra={})=>({...hardwareInstance(hardwareGrades().find(g=>g.id==='courierDrive_r1'),id),...extra});
const bank=items=>({version:1,revision:2,lastSeq:5,items});
function setup(commit){const region=createRegion();for(const id of['a','b'])joinRegion(region,id,id);const world=region.get('epsilon'),a=world.pilots.get('a'),b=world.pilots.get('b');for(const p of[a,b])Object.assign(p,{docked:true,portId:'station'});let writes=0;const exchange=createExchange(region,()=>{writes++;commit?.(region);}),seq={a:0,b:0};const send=(id,action,fields={})=>{const offer=exchange.view(id);exchange.order(id,{action,id:offer?.id,revision:offer?.revision,seq:++seq[id],...fields});};const open=()=>{assert.equal(exchange.hail('a','pilots','b').ok,true);send('b','accept-invite');};return{region,world,a,b,exchange,send,open,writes:()=>writes};}
const economic=p=>({credits:p.account.credits,items:structuredClone(p.account.items??[]),bank:structuredClone(p.account.bondedStorage)});
test('same-berth bonded-to-bonded trade preserves rolls and changes each bank revision once without custody fee',()=>{
 const c=setup(),item=gear('rare');c.a.account.bondedStorage=bank([item]);c.b.account.bondedStorage=bank([]);c.open();c.send('a','revise',{give:{itemRefs:[{id:item.id,source:'bonded'}]}});c.send('b','revise',{give:{},receiveTo:'bonded'});const deal=c.exchange.view('a');assert.equal(deal.custodyFees.b,0);c.send('a','approve');c.send('b','approve');assert.equal(c.writes(),1);assert.equal(c.a.account.credits,120);assert.equal(c.b.account.credits,120);assert.deepEqual(c.b.account.bondedStorage.items,[item]);assert.equal(c.a.account.bondedStorage.revision,3);assert.equal(c.b.account.bondedStorage.revision,3);assert.equal(c.b.account.bondedStorage.lastSeq,5);
});
test('incoming trade cash funds quoted ship-to-bonded custody on final net balance',()=>{
 const c=setup();c.a.account.items=[gear('gift')];c.b.account.credits=0;c.open();c.send('a','revise',{give:{credits:2,itemIds:['gift']}});c.send('b','revise',{give:{},receiveTo:'bonded'});assert.equal(c.exchange.view('b').custodyFees.b,1);c.send('a','approve');c.send('b','approve');assert.equal(c.b.account.credits,1);assert.equal(c.a.account.credits,118);assert.equal(c.b.account.bondedStorage.items[0].id,'gift');assert.equal(c.writes(),1);
});
test('mixed source swap removes outgoing items before bank and ship capacity checks',()=>{
 const c=setup();c.a.account.bondedStorage=bank([gear('bank-a')]);c.b.account.items=[gear('ship-b')];c.open();c.send('a','revise',{give:{itemRefs:[{id:'bank-a',source:'bonded'}]},receiveTo:'bonded'});c.send('b','revise',{give:{itemRefs:[{id:'ship-b',source:'ship'}]}});assert.deepEqual(c.exchange.view('a').custodyFees,{a:1,b:0});c.send('a','approve');c.send('b','approve');assert.deepEqual(c.a.account.bondedStorage.items.map(i=>i.id),['ship-b']);assert.deepEqual(c.b.account.items.map(i=>i.id),['bank-a']);assert.equal(c.a.account.credits,119);assert.equal(c.a.account.bondedStorage.revision,3);assert.equal(c.b.account.bondedStorage,undefined);
});
test('bank transfer with missing fee or full locker never settles or starts autopilot',()=>{
 for(const failure of['fee','locker']){const c=setup();c.a.account.items=[gear('ship')];c.open();c.send('a','revise',{give:{itemIds:['ship']}});c.send('b','revise',{give:{},receiveTo:failure==='locker'?'ship':'bonded'});
  if(failure==='fee')c.b.account.credits=0;if(failure==='locker')c.b.account.items=[{id:'full',category:'outfit',massKg:3990}];if(failure==='berth')c.b.portId='surface';if(failure==='flight')c.b.docked=false;
  const before=[economic(c.a),economic(c.b)];c.send('a','approve');c.send('b','approve');assert.equal(c.writes(),0,failure);assert.deepEqual([economic(c.a),economic(c.b)],before,failure);assert.equal(c.exchange.view('a').rendezvous,undefined,failure);assert.equal(c.a.tradeHelm,undefined);assert.equal(c.b.tradeHelm,undefined);
 }
});
test('bank destination and source revisions reset approval, and offered items cannot be stored or withdrawn',()=>{
 const c=setup();c.a.account.items=[gear('ship')];c.a.account.bondedStorage=bank([gear('bank')]);c.open();c.send('a','revise',{give:{itemIds:['ship']}});c.send('b','approve');const revision=c.exchange.view('a').revision;c.send('a','revise',{give:{itemRefs:[{id:'bank',source:'bonded'}]}});assert.equal(c.exchange.view('a').revision,revision+1);assert.deepEqual(c.exchange.view('a').approvals,{});assert.equal(c.exchange.isItemOffered('a','bank'),true);
 const blocked=bondedStorageOrder(c.world,c.a,{action:'withdraw',seq:6,revision:2,itemIds:['bank']},{isReserved:id=>c.exchange.isItemOffered('a',id)});assert.equal(blocked.ok,false);assert.match(blocked.reason,/trade/);c.send('a','cancel');assert.equal(c.exchange.isItemOffered('a','bank'),false);
});
test('bound stash outfits, spoofed sources, excessive refs and legacy mixed formats are not accepted',()=>{
 const c=setup();c.a.account.bondedStorage=bank([gear('bound',{bound:true})]);c.a.account.items=[gear('ship')];c.open();for(const give of[{itemRefs:[{id:'bound',source:'bonded'}]},{itemRefs:[{id:'ship',source:'bonded'}]},{itemRefs:[{id:'ship',source:'ship'}],itemIds:['ship']},{itemRefs:Array.from({length:65},(_,i)=>({id:'i'+i,source:'ship'}))}]){c.send('a','revise',{give});assert.equal(c.exchange.view('a').give.items.length,0);}assert.equal(c.writes(),0);
});
test('paired save failure restores custody fees, rolls and bank revisions without clearing uncertain-save fence',()=>{
 const c=setup(region=>{region.storageFatal=true;throw Object.assign(Error('ACK lost'),{storageFatal:true});});c.a.account.items=[gear('ship')];c.open();c.send('a','revise',{give:{credits:2,itemIds:['ship']}});c.send('b','revise',{give:{},receiveTo:'bonded'});const before=[economic(c.a),economic(c.b)];c.send('a','approve');c.send('b','approve');assert.equal(c.region.storageFatal,true);assert.deepEqual([economic(c.a),economic(c.b)],before);assert.deepEqual(c.exchange.view('a').approvals,{});
});
const flyer=(p,x=0)=>Object.assign(p,{docked:false,portId:undefined,x,y:0,z:0,speed:0,vx:0,vy:0,vz:0});
test('in flight, bonded-to-bonded settles at once with no rendezvous, no fee and one durable write',()=>{
 const c=setup(),item=gear('rare');flyer(c.a,0);flyer(c.b,5000);c.a.account.bondedStorage=bank([item]);c.b.account.bondedStorage=bank([]);c.open();
 c.send('a','revise',{give:{itemRefs:[{id:item.id,source:'bonded'}]}});c.send('b','revise',{give:{},receiveTo:'bonded'});
 assert.equal(c.exchange.view('a').bondedBlocked,'');assert.deepEqual(c.exchange.view('a').custodyFees,{a:0,b:0});
 c.send('a','approve');c.send('b','approve');
 assert.equal(c.writes(),1);assert.equal(c.exchange.view('a'),undefined);assert.equal(c.a.tradeHelm,undefined);assert.equal(c.b.tradeHelm,undefined);
 assert.deepEqual(c.b.account.bondedStorage.items,[item]);assert.deepEqual(c.a.account.bondedStorage.items,[]);assert.equal(c.a.account.credits,120);assert.equal(c.b.account.credits,120);
});
test('in flight, credits for a bonded item need no meeting; a ship item for a bonded slot still keeps the meeting rule and charges the fee',()=>{
 const c=setup(),item=gear('b-item');flyer(c.a,0);flyer(c.b,5000);c.b.account.bondedStorage=bank([item]);c.a.account.items=[gear('ship-gift')];c.open();
 c.send('b','revise',{give:{itemRefs:[{id:item.id,source:'bonded'}]}});c.send('a','revise',{give:{credits:10},receiveTo:'bonded'});
 c.send('a','approve');c.send('b','approve');
 assert.equal(c.writes(),1);assert.equal(c.a.account.bondedStorage.items[0].id,'b-item');assert.equal(c.a.account.credits,110);assert.equal(c.b.account.credits,130);
 // Ship item into the partner's Bonded Storage: far apart means rendezvous, not settlement.
 const d=setup();flyer(d.a,0);flyer(d.b,5000);d.a.account.items=[gear('ship-gift')];d.open();d.send('a','revise',{give:{itemIds:['ship-gift']}});d.send('b','revise',{give:{},receiveTo:'bonded'});
 assert.equal(d.exchange.view('b').custodyFees.b,1);d.send('a','approve');d.send('b','approve');
 assert.equal(d.writes(),0);assert.equal(d.exchange.view('a').rendezvous,'waiting');assert.equal(d.b.account.bondedStorage,undefined);
 flyer(d.b,10);d.exchange.tick();d.exchange.tick();
 assert.equal(d.writes(),1);assert.deepEqual(d.b.account.bondedStorage.items.map(i=>i.id),['ship-gift']);assert.equal(d.b.account.credits,119);assert.deepEqual(d.a.account.items,[]);
});
test('in flight, a bonded item received into the ship follows ship-locker capacity rules',()=>{
 for(const full of[false,true]){
  const c=setup(),item=gear('b-item');flyer(c.a,0);flyer(c.b,5000);c.a.account.bondedStorage=bank([item]);if(full)c.b.account.items=[{id:'full',category:'outfit',massKg:3990}];c.open();
  c.send('a','revise',{give:{itemRefs:[{id:item.id,source:'bonded'}]}});c.send('a','approve');c.send('b','approve');
  if(full){assert.equal(c.writes(),0);assert.equal(c.a.account.bondedStorage.items.length,1);assert.equal(c.b.account.items.length,1);}
  else{assert.equal(c.writes(),1);assert.deepEqual(c.b.account.items.map(i=>i.id),['b-item']);assert.deepEqual(c.a.account.bondedStorage.items,[]);}
 }
});
test('docked pilots at different berths can trade bonded items too; docked same-berth bonded trade is unchanged',()=>{
 const c=setup(),item=gear('rare');c.b.portId='surface';c.a.account.bondedStorage=bank([item]);c.b.account.bondedStorage=bank([]);c.open();
 c.send('a','revise',{give:{itemRefs:[{id:item.id,source:'bonded'}]}});c.send('b','revise',{give:{},receiveTo:'bonded'});c.send('a','approve');c.send('b','approve');
 assert.equal(c.writes(),1);assert.deepEqual(c.b.account.bondedStorage.items,[item]);
});
test('a pilot leaving mid bonded trade cancels it cleanly: nothing moves, nothing is written or duplicated',()=>{
 const c=setup(),item=gear('rare');flyer(c.a,0);flyer(c.b,5000);c.a.account.bondedStorage=bank([item]);c.open();
 c.send('a','revise',{give:{itemRefs:[{id:item.id,source:'bonded'}]}});c.send('a','approve');
 const before=[economic(c.a),economic(c.b)];c.exchange.leave('b');
 assert.equal(c.exchange.view('a'),undefined);assert.equal(c.exchange.isItemOffered('a','rare'),false);assert.equal(c.writes(),0);assert.deepEqual([economic(c.a),economic(c.b)],before);
});
test('the tradeView request reads only tradeable bonded items, only during a player trade, in flight',async()=>{
 const {attachBondedStorage}=await import('./bonded-storage.mjs');
 const c=setup(),good=gear('good'),bound=gear('bound',{bound:true});flyer(c.a,0);c.a.account.bondedStorage=bank([good,bound]);
 const handlers={},sent=[];const room={region:c.region,exchange:c.exchange,onMessage:(n,fn)=>{handlers[n]=fn;}};attachBondedStorage(room,()=>{});
 const client={sessionId:'a',send:(n,d)=>sent.push([n,d])};
 handlers.bondedStorage(client,{action:'tradeView'});assert.deepEqual(sent.at(-1),['bondedTrade',{available:false,revision:0,items:[]}]);
 c.open();handlers.bondedStorage(client,{action:'tradeView'});
 const [name,data]=sent.at(-1);assert.equal(name,'bondedTrade');assert.equal(data.available,true);assert.deepEqual(data.items.map(i=>i.id),['good']);assert.equal(data.options,undefined);
});
