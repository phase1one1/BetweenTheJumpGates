import assert from 'node:assert/strict';import{test}from'node:test';
import{createRegion,joinRegion}from'./regional.mjs';import{snapshot}from'./flight.mjs';
import{describeLoadout,shipSales,replacementPreview,resolvePilotLoadout}from'./flight-content.mjs';
import{hardwareInstance,hardwareGrades}from'./hardware-inventory.mjs';
import{bondedStorageOrder,bondedStorageView}from'./bonded-storage.mjs';
import{publicStorageAccount,bondedStorageConfig}from'./bonded-storage-state.mjs';
import{storageStatus,storageChangeAllowed}from'./outfit-storage.mjs';
import{shipShopOrder,testHangar}from'./ship-shop.mjs';
import{portById}from'./port-services.mjs';
const item=(id,extra={})=>({...hardwareInstance(hardwareGrades().find(g=>g.id==='courierDrive_r1'),id),...extra});
function fixture(){const region=createRegion();joinRegion(region,'p','Pilot');const world=region.get('epsilon'),pilot=world.pilots.get('p');Object.assign(pilot,{docked:true,portId:'station'});let seq=0,writes=0;const send=(action,fields={},options={})=>bondedStorageOrder(world,pilot,{action,seq:++seq,revision:pilot.account.bondedStorage?.revision??0,...fields},{commit:()=>writes++,...options});return{region,world,pilot,send,writes:()=>writes,view:()=>bondedStorageView(world,pilot)};}
test('all current flyable hulls keep separate locker capacity and usable full-magazine retrofit fits',()=>{
 assert.deepEqual(Object.keys(bondedStorageConfig.hullCapacityKg).sort(),shipSales.map(sale=>sale.hullId).sort(),'every hull on sale has a locker size, and no other');for(const sale of shipSales){const fit=describeLoadout(sale.loadoutId);assert.equal(fit.hull.salvageCapacityKg,bondedStorageConfig.hullCapacityKg[sale.hullId]);assert.ok(fit.massKg<=fit.hull.outfitMassKg);}
 const meridian=describeLoadout('meridian-courier'),flyer=describeLoadout('flyer-retrofit'),fit=describeLoadout('swift-standard');
 assert.equal(meridian.hull.outfitMassKg,2050,'Meridian baseline includes room for a full retrofit rack magazine');
 assert.equal(flyer.hull.outfitMassKg,2700,'Flyer baseline fits its retrofit launcher with a full magazine');
 assert.equal(fit.hull.outfitMassKg,1980,'Swift baseline fits its retrofit gun with a full magazine');
 assert.equal(fit.hull.salvageCapacityKg,4000);assert.equal(fit.massKg,1395);
 assert.ok(replacementPreview(fit,'rangerScreen').limits.length>0,'A larger locker cannot fit an oversized defensive field');
});
test('manual deposit, free withdrawal, exact identity and no duplicate fee on repeated sequence or already stored ID',()=>{
 const c=fixture(),a=c.pilot.account,gear=item('rolled');a.items=[gear];const original=structuredClone(gear);
 assert.equal(c.send('deposit',{itemIds:['rolled']}).ok,true);assert.equal(c.pilot.account.credits,119);assert.deepEqual(c.pilot.account.bondedStorage.items,[original]);assert.deepEqual(c.pilot.account.items,[]);
 assert.equal(bondedStorageOrder(c.world,c.pilot,{action:'deposit',seq:1,revision:0,itemIds:['rolled']}).duplicate,true);assert.equal(c.pilot.account.credits,119);
 assert.equal(c.send('deposit',{itemIds:['rolled']}).feeCr,0);assert.equal(c.pilot.account.credits,119);
 assert.equal(c.send('withdraw',{itemIds:['rolled']}).ok,true);assert.equal(c.pilot.account.credits,119);assert.deepEqual(c.pilot.account.items,[original]);
});
test('complete deposit is atomic for money, capacity and exact server-issued eligible list',()=>{
 const c=fixture();c.pilot.account.items=[item('one'),item('two')];c.pilot.account.credits=1;let view=c.view();assert.equal(view.depositAll.count,2);assert.equal(view.depositAll.feeCr,2);
 let result=c.send('deposit',{all:true,depositToken:view.depositAll.token,expectedCount:2});assert.equal(result.ok,false);assert.equal(c.pilot.account.items.length,2);assert.equal(c.pilot.account.credits,1);assert.equal(c.writes(),0);
 c.pilot.account.credits=20;view=c.view();c.pilot.account.items.push(item('late-reward'));result=c.send('deposit',{all:true,depositToken:view.depositAll.token,expectedCount:2});assert.equal(result.ok,false);assert.match(result.reason,/changed/);assert.equal(c.pilot.account.credits,20);
 view=c.view();result=c.send('deposit',{all:true,depositToken:view.depositAll.token,expectedCount:3});assert.equal(result.ok,true);assert.equal(c.pilot.account.credits,17);assert.equal(c.pilot.account.bondedStorage.items.length,3);
});
test('owner-bound and licensed ordinary outfits store unchanged; mission, mounted and offered items do not',()=>{
 const c=fixture();c.pilot.account.items=[item('bound',{bound:true,requiredLicense:'elite'}),item('quest',{questBound:true}),item('sealed',{sealed:true}),item('mounted'),item('offered')];c.pilot.account.hardwareMounts={drive:{itemId:'mounted'}};
 assert.equal(c.send('deposit',{itemIds:['bound']}).ok,true);assert.equal(c.view().options.bound.sell.enabled,false);assert.equal(c.pilot.account.bondedStorage.items[0].requiredLicense,'elite');
 for(const id of ['quest','sealed','mounted'])assert.equal(c.send('deposit',{itemIds:[id]}).ok,false,id);
 assert.equal(c.send('deposit',{itemIds:['offered']},{isReserved:id=>id==='offered'}).ok,false);
 assert.equal(c.send('withdraw',{itemIds:['bound']}).ok,true);assert.equal(c.pilot.account.items.find(i=>i.id==='bound').bound,true);
});
test('full final locker rejects withdrawal and preserves existing over-capacity possessions',()=>{
 const c=fixture();c.pilot.account.items=[item('bank')];c.send('deposit',{itemIds:['bank']});c.pilot.account.items=[{id:'heavy',category:'outfit',massKg:3990}];const before=structuredClone(c.pilot.account);
 assert.equal(c.send('withdraw',{itemIds:['bank']}).ok,false);assert.deepEqual(c.pilot.account,before);
 c.pilot.account.items=[{id:'legacy',category:'outfit',massKg:25000}];assert.equal(storageStatus(c.pilot).overKg,21000);assert.ok(storageChangeAllowed(c.pilot,{...c.pilot.account,items:[]}));
});
test('install from bonded storage preserves condition and uses a real fitting rather than loose space',()=>{
 const c=fixture();c.pilot.account.items=[item('drive')];c.send('deposit',{itemIds:['drive']});c.pilot.account.items=[{id:'locker',category:'outfit',massKg:3990}];Object.assign(c.pilot,{hull:29,armor:17,shield:23,ammo:2});const condition=[c.pilot.hull,c.pilot.armor,c.pilot.shield,c.pilot.ammo];
 assert.equal(c.view().options.drive.install.enabled,true);const result=c.send('install',{itemIds:['drive']});assert.equal(result.ok,true,result.reason);assert.deepEqual([c.pilot.hull,c.pilot.armor,c.pilot.shield,c.pilot.ammo],condition);assert.equal(c.pilot.account.hardwareMounts.drive.itemId,'drive');assert.equal(storageStatus(c.pilot).usedKg,3990);assert.equal(c.pilot.account.items.length,3,'Only the displaced factory drive joins the locker');assert.ok(c.pilot.account.items.some(i=>i.factoryIssue&&i.outfitId==='meridianFactoryDrive'));
});
test('install option reports displaced owned outfit space and failed replacement leaves complete pilot unchanged',()=>{
 const c=fixture(),old=hardwareInstance(hardwareGrades().find(g=>g.id==='courierDrive'),'old-drive');
 c.pilot.account.items=[old];shipShopOrder(c.pilot,{action:'fitItem',itemId:old.id},portById.get('station').services,'epsilon',c.world);
 assert.equal(c.pilot.account.hardwareMounts.drive.itemId,old.id);c.pilot.account.items.push({id:'ballast',category:'outfit',massKg:4000});c.pilot.account.bondedStorage={version:1,revision:1,lastSeq:0,items:[item('new-drive')]};
 const option=c.view().options['new-drive'].install;assert.equal(option.enabled,false);assert.match(option.reason,/locker is full/);const before=structuredClone(c.pilot);const result=c.send('install',{itemIds:['new-drive']});assert.equal(result.ok,false);assert.deepEqual(c.pilot,before);assert.equal(c.writes(),0);
});
test('new free Test purchase provenance persists through unfit, custody and withdrawal with no buyback value',()=>{
 const c=fixture();c.world.testMode=true;const services=testHangar(portById.get('station').services);shipShopOrder(c.pilot,{id:1,action:'buyOutfit',outfitId:'ablativePlating_r1'},services,'epsilon',c.world);const purchased=c.pilot.account.items.find(i=>i.id.endsWith('-1'));assert.equal(purchased.testModePurchase,true);assert.equal(purchased.purchasePriceCr,0);shipShopOrder(c.pilot,{id:2,action:'storeItem',itemId:purchased.id},services,'epsilon',c.world);assert.equal(c.send('deposit',{itemIds:[purchased.id]}).ok,true);assert.equal(c.view().options[purchased.id].sell.enabled,true);assert.equal(c.view().options[purchased.id].sell.priceCr,0);assert.equal(c.send('withdraw',{itemIds:[purchased.id]}).ok,true);assert.equal(c.pilot.account.items.find(i=>i.id===purchased.id).testModePurchase,true);const credits=c.pilot.account.credits;assert.equal(c.send('sell',{itemIds:[purchased.id]}).ok,true);assert.equal(c.pilot.account.credits,credits,'a Test purchase is sold for 0 cr');
});
test('dealer resale has quoted floor, protects bound gear and never buys free Test purchases',()=>{
 const c=fixture();c.pilot.account.items=[item('sale'),item('free',{testModePurchase:true,purchasePriceCr:0}),item('bound',{bound:true}),item('cheap',{purchasePriceCr:1}),item('starter',{purchasePriceCr:0})];let view=c.view();assert.equal(view.options.sale.sell.priceCr,40);assert.equal(view.options.cheap.sell.priceCr,1);assert.equal(view.options.starter.sell.priceCr,40);assert.equal(view.options.free.sell.enabled,true);assert.equal(view.options.free.sell.priceCr,0);assert.equal(view.options.bound.sell.enabled,false);
 assert.equal(c.send('sell',{itemIds:['sale'],source:'ship'}).ok,true);assert.equal(c.pilot.account.credits,160);assert.equal(c.send('sell',{itemIds:['free']}).ok,true);assert.equal(c.pilot.account.credits,160,'a Test purchase never pays');
});
test('a hull-issued core sells from the locker or custody for zero, including at zero balance',()=>{
 for(const source of ['ship','bonded']){
   const c=fixture(),drive=item('replacement');
   c.pilot.account.items=[drive];
   shipShopOrder(c.pilot,{action:'fitItem',itemId:drive.id},portById.get('station').services,'epsilon',c.world);
   const stock=c.pilot.account.items.find(i=>i.factoryIssue);
   assert.equal(stock.outfitId,'meridianFactoryDrive');
   if(source==='bonded')assert.equal(c.send('deposit',{itemIds:[stock.id]}).ok,true);
   c.pilot.account.credits=0;
   assert.deepEqual(c.view().options[stock.id].sell,{enabled:true,reason:'',priceCr:0});
   const result=c.send('sell',{itemIds:[stock.id],source});
   assert.equal(result.ok,true,result.reason);
   assert.match(result.receipt,/for 0 cr/);
   assert.equal(c.pilot.account.credits,0);
   assert.equal(c.view().options[stock.id],undefined);
   assert.equal(c.pilot.account.hardwareMounts.drive.itemId,drive.id);
 }
});
test('sell an identical real stack at zero balance for its total, once even on replay or a stale revision',()=>{
 const c=fixture(),grade=hardwareGrades().find(g=>g.id==='courierDrive');
 c.pilot.account.credits=0;
 c.pilot.account.items=['stack-a','stack-b'].map(id=>hardwareInstance(grade,id));
 const quote=c.view(),ids=c.pilot.account.items.map(i=>i.id);
 const total=ids.reduce((sum,id)=>sum+quote.options[id].sell.priceCr,0);
 assert.ok(total>0);
 const order={action:'sell',source:'ship',seq:1,revision:quote.revision,itemIds:ids};
 assert.equal(bondedStorageOrder(c.world,c.pilot,order).ok,true);
 assert.equal(bondedStorageOrder(c.world,c.pilot,order).duplicate,true);
 assert.match(bondedStorageOrder(c.world,c.pilot,{...order,seq:2}).reason,/Storage changed/);
 assert.deepEqual(c.pilot.account.items,[]);
 assert.equal(c.pilot.account.credits,total);
});
test('combined unfit removes stock weapons directly, but refuses factory cores and stale mount identities',()=>{
 for(const action of ['unfitSell','unfitDeposit']){
   const c=fixture(),fit=resolvePilotLoadout(c.pilot),quote=c.view();
   const mountId='chin',stock=quote.stockOptions[mountId];
   const fields={mountId,expectedOutfitId:stock.outfitId,expectedItemId:null,itemIds:[]};
   assert.equal(c.send(action,{...fields,expectedOutfitId:'stale'}).ok,false);
   assert.equal(c.send(action,{...fields,mountId:'drive',expectedOutfitId:'meridianFactoryDrive'}).ok,false);
   const credits=c.pilot.account.credits;
   const result=c.send(action,fields);
   assert.equal(result.ok,true,result.reason);
   assert.equal(resolvePilotLoadout(c.pilot).fit.find(part=>part.mount===mountId),undefined);
   assert.ok(resolvePilotLoadout(c.pilot).fit.some(part=>part.mount==='drive'));
   assert.equal(c.pilot.account.items.some(i=>i.outfitId===stock.outfitId),false);
   assert.equal(c.pilot.account.bondedStorage.items.some(i=>i.outfitId===stock.outfitId),action==='unfitDeposit');
   assert.equal(c.pilot.account.credits,credits+(action==='unfitSell'?stock.unfitSell.priceCr:-stock.unfitDeposit.feeCr));
   assert.notEqual(resolvePilotLoadout(c.pilot).id,fit.id);
 }
});
test('invalid location, stale revision, duplicate ID and unsupported saved version do not mutate or charge',()=>{
 const c=fixture();c.pilot.account.items=[item('one')];c.pilot.docked=false;assert.equal(c.send('deposit',{itemIds:['one']}).ok,false);c.pilot.docked=true;
 assert.equal(c.send('deposit',{itemIds:['one','one']}).ok,false);assert.equal(c.send('deposit',{itemIds:['one'],revision:99}).ok,false);assert.equal(c.pilot.account.credits,120);
 c.pilot.account.bondedStorage={version:99,items:[item('future')],secret:'preserve'};const prior=structuredClone(c.pilot.account);assert.equal(c.view().available,false);assert.equal(c.send('withdraw',{itemIds:['future']}).ok,false);assert.deepEqual(c.pilot.account,prior);
});
test('failed durable save rolls back fees and instance moves; ambiguous save retains room fence',()=>{
 const c=fixture();c.pilot.account.items=[item('one')];const prior=structuredClone(c.pilot.account);const failed=c.send('deposit',{itemIds:['one']},{commit:()=>{throw Error('write failed');}});assert.equal(failed.ok,false);assert.deepEqual(c.pilot.account,prior);
 assert.throws(()=>c.send('deposit',{itemIds:['one']},{commit:()=>{c.region.storageFatal=true;throw Object.assign(Error('uncertain'),{storageFatal:true});}}),/uncertain/);assert.equal(c.region.storageFatal,true);assert.deepEqual(c.pilot.account,prior);
});
test('bank is omitted before flight snapshot serialization; 500 real private items are bounded and only explicit view traverses them',t=>{
 const c=fixture(),items=Array.from({length:500},(_,i)=>item('stock-'+i,{acquisition:'Boarding salvage · source '+i}));c.pilot.account.bondedStorage={version:1,revision:3,items,lastSeq:0};const view=c.view();assert.equal(view.count,500);assert.equal(view.capacityItems,500);const bytes=Buffer.byteLength(JSON.stringify(view));assert.ok(bytes<1024*1024,'Private bounded view size '+bytes);
 t.diagnostic('500 real Rare outfits plus authoritative action options encode to '+bytes+' private JSON bytes; outgoing private reply, not the incoming 8 KiB command bound.');
 const projection=publicStorageAccount(c.pilot.account);assert.equal(projection.bondedStorage,undefined);assert.equal(projection.bondedSummary.count,500);items.toJSON=()=>{throw Error('Must never serialize stash');};assert.doesNotThrow(()=>JSON.stringify(snapshot(c.world)));assert.ok(!JSON.stringify(snapshot(c.world)).includes('stock-499'));
});

test('the public account never carries the private word-of-mouth record',()=>{
 const projection=publicStorageAccount({credits:5,word:{held:{secret:{at:2258}},seen:['x'],primers:[],threads:{}}});
 assert.equal(projection.word,undefined);assert.equal(projection.credits,5);assert.ok(!JSON.stringify(projection).includes('secret'));
});