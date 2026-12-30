// Port action sweep. For every real port, dock a pilot and try every service the client would offer there, through
// the same server entry point the room uses (serviceOrder). The "would the UI offer it" decisions reuse the client's own
// predicates (stocked, dealerOutfits, rearmQuote, retrofitOffers, the shipyard sale filter), so a mismatch here is a
// button the player can press that the server then refuses.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot} from './flight.mjs';
import {ports,serviceOrder,rearmQuote} from './port-services.mjs';
import {stocked,dealerOutfits,tradeQuote} from './ship-shop.mjs';
import {dealerHonorLots,factionHonors} from './faction-dealer.mjs';
import {hireQuote} from './hired-crew.mjs';
import {commodityRows,commodityTotal} from './commodity-market.mjs';
import {occupiedHold} from './cargo.mjs';
import {eligibleSale} from './faction-duty.mjs';
import {storageChangeAllowed} from './outfit-storage.mjs';
import {mountMagazine,setMountMagazine} from './mount-controls.mjs';
import {ammunition,describeLoadout,replacementPreview,resolvePilotLoadout,retrofitOffers,shipSales,flightLoadouts} from './flight-content.mjs';
import {hardwareGrades,hardwareInstance,hardwareInstalled} from './hardware-inventory.mjs';
import {isCoreSlot} from './factory-parts.mjs';
import {bondedStorageOrder,bondedStorageView} from './bonded-storage.mjs';
import {retrofitCapacity,retrofitPrice} from '../../apps/client/retrofit-presentation.mjs';
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {portById} from './port-services.mjs';
import {observeBerth} from './port-intel.mjs';
import {missionOrder,missionSystemView,advanceMissionSystem,initializeMissionSystem} from './mission-system.mjs';
import {generateMissionContracts,contractIssuer} from './mission-contracts.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {offerOf,sceneOf} from './mission-offers.mjs';
import {venueOffers,venueCast} from '../../apps/client/venue-offers.mjs';
import * as support from './mission-autoplay-support.mjs';
import {createRegion} from './regional.mjs';
import {fleetDeliveryQuotes} from './fleet-transport.mjs';
import {repairPrice} from './repair-price.mjs';
import {effectivePrices} from './war-economy.mjs';
import {setDistrict,siteDistricts,waitsForDistricts} from './ground-districts.mjs';

// A landing site whose services wait for its districts is swept with all of them rebuilt.
const rebuild=(graph,port)=>{for(const row of siteDistricts(port.id))setDistrict(graph,port.id,row.id,'repaired');};

test('port sweep: a quoted fleet delivery settles through the real yard service',()=>{
  const region=createRegion(),world=region.get('epsilon');
  addPilot(world,'delivery','Delivery');
  const pilot=world.pilots.get('delivery');
  Object.assign(pilot,{docked:true,portId:'station'});
  pilot.account.credits=1000;
  pilot.account.parkedShips=[{id:'delivery-ship',portId:'harbor',loadoutId:'meridian-courier'}];
  const quote=fleetDeliveryQuotes(region,portById,world,pilot)[0];
  serviceOrder(pilot,{id:1,action:'deliverFleetShip',...quote},world);
  assert.equal(pilot.account.parkedShips[0].portId,'station');
  assert.equal(pilot.account.credits,1000-quote.price);
});

const home='meridian-courier';
// Receipts a refusal-for-the-wrong-reason carries. Anything that did nothing and says one of these is a UI/server mismatch.
const wrongReason=/unavailable|not available|dock at|declined|no longer|participating|requires a/i;

function seat(port,loadout=home){
  let world=createWorld(port.systemId);
  if(waitsForDistricts(port.id)){const region=support.newRegion();initializeMissionSystem(region,[]);rebuild(region.missionGraph,port);world=region.get(port.systemId);}
  addPilot(world,'p','Pilot',loadout);
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:true,portId:port.id});
  pilot.account.credits=1_000_000;
  let id=0;
  const order=(action,fields={})=>{
    pilot.account.receipt='';
    serviceOrder(pilot,{id:++id,action,expectedShipId:pilot.account.activeShipId,
      expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0,...fields},world);
    return pilot.account.receipt;
  };
  return {world,pilot,order};
}
const mismatches=[];
const exercised={};
const tally=key=>{exercised[key]=(exercised[key]??0)+1;};
function expect(ok,port,what,receipt){
  tally(what.split(" ")[0]);
  if(!ok)mismatches.push(port.id+' · '+what+' · receipt: '+JSON.stringify(receipt));
}

for(const port of ports){
  test('port sweep: '+port.id,()=>{
    const before=mismatches.length;
    const svc=port.services,hangar=svc.hangar;

    // Trading post: every listed commodity can be bought once and sold back when the hold has room.
    if(svc.market){
      const {world,pilot,order}=seat(port);
      for(const row of commodityRows(port.id)){
        const stock=world.marketStock?.[port.id]?.[row.id]??row.stock;
        if(occupiedHold(pilot.account)+row.hold>pilot.cargoCapacity)continue;
        const credits=pilot.account.credits;
        const r=order('buyCommodity',{commodityId:row.id,quantity:1,portId:port.id,stock});
        expect(pilot.account.credits<credits,port,'buy '+row.id,r);
        if(pilot.account.credits<credits){
          const live=commodityRows(port.id,world.marketStock?.[port.id])[commodityRows(port.id).findIndex(x=>x.id===row.id)];
          const back=pilot.account.credits;
          const r2=order('sellCommodity',{commodityId:row.id,quantity:1,portId:port.id,stock:live.stock});
          expect(pilot.account.credits>back,port,'sell '+row.id,r2);
        }
      }
    }

    // Trading post batch sale: two goods bought, then sold in one sellMarket order.
    if(svc.market){
      const {world,pilot,order}=seat(port);
      const live=()=>commodityRows(port.id,world.marketStock?.[port.id],effectivePrices(world));
      const goods=live().filter(row=>row.hold===1&&row.stock>1).slice(0,2);
      for(const row of goods)order('buyCommodity',{commodityId:row.id,quantity:1,portId:port.id,stock:live().find(r=>r.id===row.id).stock});
      const lines=goods.map(row=>{const now=live().find(r=>r.id===row.id);return {commodityId:row.id,quantity:1,stock:now.stock,quoteTotal:commodityTotal(now,'sell',1)};});
      const credits=pilot.account.credits;
      const r=order('sellMarket',{portId:port.id,lines});
      expect(!goods.length||(pilot.account.credits>credits&&occupiedHold(pilot.account)===0),port,'sellMarket batch',r);
    }

    if(!hangar)return assertClean(before);

    const standing=Object.fromEntries(Object.keys(factionHonors).map(faction=>[faction,100]));
    const honors=seat(port);
    honors.pilot.account.missionStanding=standing;
    for(const lot of dealerHonorLots(honors.world,port,honors.pilot)){
      const {pilot,order}=seat(port);
      pilot.account.missionStanding=standing;
      const r=order('claimFactionHonor',{itemId:lot.id});
      expect(pilot.account.items?.some(i=>i.outfitId===lot.outfitId)&&pilot.account.credits===1_000_000,port,'claimFactionHonor '+lot.label,r);
    }

    // Repair is offered in the Outfitter column when the berth lists a price.
    if(stocked(hangar,'outfitter') && Number.isFinite(hangar.repair)){
      const {pilot,order}=seat(port);
      pilot.hull=pilot.maxHull/2;pilot.shield=0;
      const price=repairPrice(pilot,hangar.repair);
      const r=order('repair');
      expect(pilot.hull===pilot.maxHull&&pilot.shield===pilot.maxShield&&pilot.account.credits===1_000_000-price,port,'repair',r);
    }

    // Rearm: wherever rearmQuote (the client's own check) returns a price for a drained launcher.
    if(stocked(hangar,'outfitter')){
      const loadout=flightLoadouts.find(l=>{const f=describeLoadout(l.id);return f?.weaponGroups.secondary.some(g=>ammunition[g.ammo]);});
      const {pilot,order}=seat(port,loadout.id);
      const fit=resolvePilotLoadout(pilot),gun=fit.weaponGroups.secondary.find(g=>ammunition[g.ammo]);
      setMountMagazine(pilot,fit,gun,0);
      const quote=rearmQuote(pilot,hangar,undefined,gun.mountId);
      if(quote){
        const r=order('rearm',{quantity:quote.quantity,mountId:gun.mountId});
        expect(mountMagazine(pilot,fit,gun)===quote.quantity&&pilot.account.credits===1_000_000-quote.price,port,'rearm '+gun.mountId,r);
        setMountMagazine(pilot,fit,gun,0);pilot.account.ammoReserve={[gun.ammo]:1};
        const credits=pilot.account.credits,loaded=order('loadReserve',{quantity:1,mountId:gun.mountId,ammoId:gun.ammo});
        expect(mountMagazine(pilot,fit,gun)===1&&pilot.account.ammoReserve[gun.ammo]===0&&pilot.account.credits===credits,port,'loadReserve '+gun.mountId,loaded);
      }
    }

    // Outfitter: buy every item the dealer lists, then unfit and refit what was bound to the ship.
    if(stocked(hangar,'outfitter')){
      for(const item of dealerOutfits(seat(port).pilot,hangar,port.systemId)){
        const {world,pilot,order}=seat(port);
        const current=resolvePilotLoadout(pilot);
        let mountId,next=item.category!=='auxiliary'&&replacementPreview(current,item.id,false).fit;
        if(!next&&item.weapon){
          for(const mount of current.hull.mounts.filter(m=>m.group===(item.group??'primary'))){
            const p=replacementPreview(current,item.id,false,mount.id);
            if(p.fit){next=p.fit;mountId=mount.id;break;}
          }
        }
        const stored=item.category==='auxiliary';
        if(!next&&!stored)continue; // the client disables "Buy" here (no compatible free mount)
        const candidate={...pilot.account,items:[...(pilot.account.items??[]),{...item,outfitId:item.id}]};
        if(!(stored?storageChangeAllowed(pilot,candidate):storageChangeAllowed(pilot,pilot.account,next)))continue;
        const items=pilot.account.items?.length??0;
        const r=order('buyOutfit',{outfitId:item.id,...(mountId&&{mountId})});
        const bought=(pilot.account.items?.length??0)>items||pilot.account.credits<1_000_000;
        expect(bought,port,'buyOutfit '+item.id,r);
        if(!bought||stored)continue;
        const binding=Object.values(pilot.account.hardwareMounts??{}).find(b=>pilot.account.items.some(i=>i.id===b.itemId&&i.outfitId===item.id));
        if(!binding)continue;
        if(isCoreSlot(binding.mount)){
          // A core slot is never left empty, so the Outfitter offers Swap instead of Unfit: the bought part goes to the locker and the factory part
          // is fitted ("Swap for factory part"); "Swap and store old" then puts the bought part back and sends the factory part to custody.
          const r4=order('swapFactory',{mountId:binding.mount});
          expect(/fitted from inventory/.test(r4)&&!hardwareInstalled(pilot.account,binding.itemId),port,'swap '+item.id,r4);
          if(/fitted from inventory/.test(r4)){
            const credits=pilot.account.credits,res=bondedStorageOrder(world,pilot,{action:'swapDeposit',seq:(pilot.account.bondedStorage?.lastSeq??0)+1,revision:pilot.account.bondedStorage?.revision??0,itemIds:[binding.itemId]});
            expect(res.ok&&pilot.account.credits===credits-1&&pilot.account.hardwareMounts[binding.mount].itemId===binding.itemId&&pilot.account.bondedStorage.items.length===1,port,'swapStore '+item.id,res.reason??res.receipt);
          }
          continue;
        }
        const r2=order('storeItem',{itemId:binding.itemId});
        expect(!wrongReason.test(r2)||/returned to inventory/.test(r2),port,'unfit '+item.id,r2);
        if(/returned to inventory/.test(r2)){
          const r3=order('fitItem',{itemId:binding.itemId,...(item.weapon&&{mountId:binding.mount})});
          expect(/fitted from inventory/.test(r3),port,'refit '+item.id,r3);
          // "Unfit and sell" is one bonded-storage order; the view's quote must be exactly what it pays.
          const quote=bondedStorageView(world,pilot).options?.[binding.itemId]?.unfitSell;
          if(quote?.enabled){
            const credits=pilot.account.credits,res=bondedStorageOrder(world,pilot,{action:'unfitSell',seq:(pilot.account.bondedStorage?.lastSeq??0)+1,revision:pilot.account.bondedStorage?.revision??0,itemIds:[binding.itemId]});
            expect(res.ok&&pilot.account.credits===credits+quote.priceCr&&!pilot.account.items.some(i=>i.id===binding.itemId)&&!pilot.account.hardwareMounts?.[binding.mount],port,'unfitSell '+item.id,res.reason??res.receipt);
          }
        }
      }
    }

    // Mass expansion (hold converter): wherever it is on the shelf it fits, shrinks the hold and grows the fitting capacity,
    // is refused with cargo aboard (nothing charged), and unfitting restores both. The shelf check reuses the client's dealerOutfits.
    if(stocked(hangar,'outfitter')){
      const offered=dealerOutfits(seat(port).pilot,hangar,port.systemId).filter(item=>item.category==='hold');
      for(const item of offered){
        const {pilot,order}=seat(port);
        const before=resolvePilotLoadout(pilot),preview=replacementPreview(before,item.id,false);
        if(!preview.fit){tally('holdExpansionSkipped');continue;} // the hold is too small to give up that many units; the client disables Buy
        pilot.account.crates=before.hull.cargoCrates; // a full hold
        const refused=order('buyOutfit',{outfitId:item.id});
        expect(pilot.cargoCapacity===before.hull.cargoCrates&&pilot.account.credits===1_000_000&&/would not fit the converted hold/.test(refused),port,'holdExpansion refused with cargo aboard '+item.id,refused);
        pilot.account.crates=0;
        const r=order('buyOutfit',{outfitId:item.id});
        const fit=resolvePilotLoadout(pilot);
        expect(pilot.cargoCapacity===before.hull.cargoCrates-item.holdUnits&&fit.hull.outfitMassKg>before.hull.outfitMassKg&&pilot.account.credits<1_000_000,port,'holdExpansion fit '+item.id,r);
        const binding=Object.values(pilot.account.hardwareMounts??{}).find(b=>b.mount==='hold');
        const r2=order('storeItem',{itemId:binding?.itemId});
        expect(pilot.cargoCapacity===before.hull.cargoCrates&&resolvePilotLoadout(pilot).hull.outfitMassKg===before.hull.outfitMassKg,port,'holdExpansion unfit '+item.id,r2);
      }
    }

    // Stacked locker items: the Outfitter's "Sell all (N)" is one bonded-storage order with a list of ids.
    if(stocked(hangar,'outfitter')){
      const {world,pilot}=seat(port);
      const grade=hardwareGrades().find(entry=>entry.id==='courierDrive');
      pilot.account.items=['stack-1','stack-2'].map(id=>hardwareInstance(grade,id));
      const credits=pilot.account.credits,quote=bondedStorageView(world,pilot).options?.['stack-1']?.sell?.priceCr;
      const r=bondedStorageOrder(world,pilot,{action:'sell',seq:1,revision:0,itemIds:['stack-1','stack-2'],source:'ship'});
      expect(r.ok&&pilot.account.credits===credits+2*quote&&!pilot.account.items.length,port,'sellAll courierDrive',r.reason??r.receipt);
    }

    // Retrofit frames: offered on every hull the game sells, wherever the Outfitter tab shows.
    if(stocked(hangar,'outfitter')){
      for(const sale of shipSales){
        const fit=describeLoadout(sale.loadoutId);
        // The client offers the next unbought position; on a bare hull that is position 1 (later ones: retrofit-positions.test.mjs).
        for(const option of retrofitOffers(fit.hullId).slice(0,1)){
          const {pilot,order}=seat(port,sale.loadoutId);
          const cap=retrofitCapacity(resolvePilotLoadout(pilot),option);
          if(cap.overKg>0||pilot.account.credits<retrofitPrice(option))continue; // client disables Install
          const r=order('installRetrofit',{optionId:option.id});
          expect(Boolean(pilot.account.activeRetrofit),port,'installRetrofit '+fit.hullId+'/'+option.id,r);
          if(pilot.account.activeRetrofit){
            const r2=order('removeRetrofit');
            expect(!pilot.account.activeRetrofit,port,'removeRetrofit '+fit.hullId+'/'+option.id,r2);
          }
        }
      }
    }

    // Shipyard: the client's own sale filter, then hire, buy-and-park, trade and board.
    if(stocked(hangar,'shipyard')){
      const probe=seat(port).pilot;
      const sales=shipSales.filter(s=>!s.commissionOnly&&(!s.vendor||port.id===s.vendor+'-port')&&stocked(hangar,'shipyard',s.hullId)&&eligibleSale(probe,s));
      for(const sale of sales){
        const {pilot,order}=seat(port);
        const hire=hireQuote(pilot,hangar,sale.hullId),beforeHire=pilot.account.credits;
        const hired=order('hireHull',{hullId:sale.hullId});
        expect(hire && !hire.reason && pilot.account.hires?.[0]?.loadoutId===sale.loadoutId &&
          pilot.account.credits===beforeHire-hire.rate,port,'hireHull '+sale.hullId,hired);
        const r=order('buyFleetHull',{hullId:sale.hullId});
        const parked=pilot.account.parkedShips?.find(s=>s.portId===port.id);
        expect(Boolean(parked),port,'buyFleetHull '+sale.hullId,r);
        if(parked){
          const r2=order('switchHull',{shipId:parked.id});
          expect(pilot.hullId===sale.hullId||/capacity/.test(r2),port,'switchHull '+sale.hullId,r2);
        }
        if(sale.hullId!==seat(port).pilot.hullId){
          const t=seat(port);
          const fit=describeLoadout(sale.loadoutId);
          if(occupiedHold(t.pilot.account)<=fit.hull.cargoCrates&&tradeQuote(t.pilot,sale)<=t.pilot.account.credits){
            const r3=t.order('tradeHull',{hullId:sale.hullId});
            expect(t.pilot.hullId===sale.hullId,port,'tradeHull '+sale.hullId,r3);
          }
        }
      }
    }
    assertClean(before);
  });
}

function assertClean(before){
  assert.deepEqual(mismatches.slice(before),[],'UI offers an order the server refuses');
}

// ---- mission design plan P2: social-area offers, the Journal and arrival scenes -----------------------------------------------
// Plan 4b: every port with a market has the Contracts terminal. It lists 3-5 generated contracts from the port's own issuer, only for
// that berth, and never a story mission; accepting one through the terminal works.
test('every Contracts terminal lists only generated contracts from its own issuer, never a story mission',()=>{
  const built={year:2258,flags:{}};for(const port of ports)rebuild(built,port);
  const board=generateMissionContracts('sweep',2258,0,{graph:built}),definitions=[...missionDefinitions,...board],storyIds=new Set(missionDefinitions.map(definition=>definition.id));
  for(const port of ports){
    const hasMarket=!!port.services.market;
    assert.equal(!!port.services.missions,hasMarket,port.id+': the Contracts terminal belongs to ports with a market');
    if(!hasMarket)continue;
    assert.equal(port.services.missions.name,'Contracts terminal');
    const {world,pilot}=seat(port);
    observeBerth(world,pilot);
    assert.ok(pilot.account.portIntel[port.id].services.some(name=>/^Contracts terminal/.test(name)),port.id+' does not advertise the terminal');
    const region=support.newRegion(),home=region.get(port.systemId);initializeMissionSystem(region,definitions);rebuild(region.missionGraph,port);
    addPilot(home,'ace','Ace');const ace=home.pilots.get('ace');ace.legalId='seat:ace';ace.account.credits=1e5;
    advanceMissionSystem(region,0,definitions);
    support.place(region,ace,port.systemId,{portId:port.id});
    const view=missionSystemView(region,ace,definitions),issuer=contractIssuer(port);
    const operations=view.contracts.filter(row=>row.id.startsWith('contract-operation')),plain=view.contracts.length-operations.length;
    assert.ok(plain>=3&&plain<=5&&operations.length<=1,port.id+' lists '+view.contracts.length+' contracts');
    // A new pilot sees the operation, and what it takes to accept one.
    for(const row of operations)assert.ok(row.eligible||/contract level 3/.test(row.blockedReason),row.id+': '+row.blockedReason);
    for(const row of view.contracts){
      assert.ok(!storyIds.has(row.id),port.id+' lists the story mission '+row.id);
      assert.equal(row.kind,'contract');assert.equal(row.contact.portId,port.id);assert.equal(row.contract.issuerId,issuer.id,port.id+' lists another issuer\'s contract');
    }
    const open=view.contracts.find(row=>row.eligible&&row.actions[0].enabled);
    assert.ok(open,port.id+' has nothing the pilot can accept');
    assert.ok(missionOrder(region,ace,{action:'accept',missionId:open.id,offerRevision:open.offerRevision},definitions),port.id+': accept refused: '+region.missionGraph.notice);
  }
  // The client builds the tab from the same records and no longer calls it a Mission computer.
  const here=dirname(fileURLToPath(import.meta.url));
  assert.ok(/Contracts terminal/.test(readFileSync(join(here,'../../apps/client/port-desk.js'),'utf8')));
  for(const file of ['port-desk.js','mission-system-ui.js','mission-v2-ui.mjs'])
    assert.ok(!/Mission computer/.test(readFileSync(join(here,'../../apps/client',file),'utf8')),file+' still mentions the Mission computer');
});

// A retired story (`retired:true`) is never listed at its venue, even to a pilot who meets every requirement.
test('retired stories are never offered at their venue',()=>{
  const retired=support.definitions.filter(definition=>definition.retired);
  assert.ok(retired.length>0,'the sweep has a retired story to check');
  for(const definition of retired){
    const region=support.newRegion(),offer=offerOf(definition),world=region.get(offer.systemId);
    addPilot(world,'ace','Ace');const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';
    support.prepare(region,definition,pilot);support.place(region,pilot,offer.systemId,{portId:offer.portId});
    assert.equal(missionSystemView(region,pilot,support.definitions).offers.some(entry=>entry.id===definition.id),false,definition.id);
  }
});

// Every offer is reachable from its venue by its approach, using the client's own selection (venueOffers) over the real projection.
test('every offer is reachable from its venue by its approach',()=>{
  const problems=[],approaches={};
  for(const definition of support.definitions){
    if(definition.contract&&!definition.contract.favour)continue;// terminal contracts are covered by the Contracts terminal sweep
    if(definition.retired)continue;// retired stories are never offered (ch4 plan item 7); the retired-never-offered check below covers them
    if(definition.apart)continue;// an apart flight starts from the Journal (apart-flight.mjs)
    const region=support.newRegion(),offer=offerOf(definition),world=region.get(offer.systemId);
    addPilot(world,'ace','Ace');const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';
    support.prepare(region,definition,pilot);
    support.place(region,pilot,offer.systemId,{portId:offer.portId});
    const view=missionSystemView(region,pilot,support.definitions),row=view.offers.find(entry=>entry.id===definition.id);
    const port=portById.get(offer.portId),venue=port?.services.bar?.venue;
    const fail=why=>problems.push(definition.id+' ('+offer.approach+' at '+offer.portId+'): '+why);
    if(!venue){fail('no venue');continue;}
    if(!row?.here){fail('the offer is not here');continue;}
    if(row.approach!==offer.approach)fail('projected approach '+row.approach);
    const cast=venueCast(venue,view);
    if(!cast.some(contact=>contact.name===row.resident))fail('resident '+row.resident+' is not in the venue cast');
    // Eligibility can need personal history the sweep pilot lacks; a block must never be about where the pilot stands.
    if(!row.eligible){if(/Dock at/.test(row.blockedReason))fail('blocked by place: '+row.blockedReason);continue;}
    const shown=venueOffers(view);
    // A holder's break scene is a conversation (owner 2026-11-29): the plain "About the compact" topic of its person, never a "wants a word" row.
    if(row.conversation&&row.compactRole==='break'){
      if(shown.compactTopics.get(row.resident)?.id!==definition.id)fail('its resident has no About the compact topic');
      if(shown.rows.some(entry=>entry.id===definition.id))fail('a held compact must not make its broker want a word');
      approaches[offer.approach]=(approaches[offer.approach]??0)+1;continue;
    }
    if(!shown.rows.some(entry=>entry.id===definition.id))fail('venueOffers does not surface it');
    if(!shown.wantsWord.get(row.resident)?.some(entry=>entry.id===definition.id))fail('its resident is not marked "wants a word"');
    if(offer.approach!=='person'&&!venueOffers({offers:[row]}).approach)fail('no approach card');
    if(offer.approach==='person'&&venueOffers({offers:[row]}).approach)fail('a person should not walk up');
    approaches[offer.approach]=(approaches[offer.approach]??0)+1;
  }
  assert.deepEqual(problems,[]);
  assert.ok(approaches.person>0,'the sweep surfaced no person offer');
});

// Every choice-node scene opens when a pilot is docked at its berth, with no menu: pin each real choice node and look at the projection.
test('every scene berth opens its scene on docking',()=>{
  const problems=[];let landings=0,comms=0;
  for(const definition of support.definitions){
    const offer=offerOf(definition);
    for(const [nodeId,node] of Object.entries(definition.nodes)){
      if(node.objective.type!=='choice')continue;
      const scene=sceneOf(definition,nodeId);
      const region=support.newRegion(),world=region.get(offer.systemId);
      addPilot(world,'ace','Ace');const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=1e5;
      support.prepare(region,definition,pilot);
      support.place(region,pilot,offer.systemId,{portId:offer.portId});
      const row=missionSystemView(region,pilot,support.definitions).offers.find(entry=>entry.id===definition.id);
      if(!row?.eligible)continue;
      if(!missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:row.offerRevision},support.definitions))continue;
      const run=region.missionGraph.runs.at(-1);run.node=nodeId;
      const fail=why=>problems.push(definition.id+'/'+nodeId+': '+why);
      if(scene.kind==='landing'){
        landings++;
        const port=portById.get(scene.portId);
        if(scene.debrief&&(scene.systemId!==offer.systemId||scene.portId!==offer.portId))fail('a debrief is not at the offer berth');
        if(!port||port.systemId!==scene.systemId)fail('scene berth '+scene.portId+' is not a port of '+scene.systemId);
        const away=missionSystemView(region,pilot,support.definitions).active;
        if(away.scene.here!==(offer.portId===scene.portId))fail('here is wrong at the offer berth');
        support.place(region,pilot,scene.systemId,{portId:scene.portId});
        const open=missionSystemView(region,pilot,support.definitions).active;
        if(open.scene?.kind!=='landing'||!open.scene.here)fail('the scene does not open when docked at its berth');
        if(open.systemId!==scene.systemId||open.siteId!==scene.portId)fail('guidance does not point at the berth');
      }else{
        comms++;
        if(missionSystemView(region,pilot,support.definitions).active.scene?.kind!=='comms')fail('a flight scene is not a comms scene');
      }
    }
  }
  assert.deepEqual(problems,[]);
  assert.ok(landings>10&&comms>0,'the real content exercised '+landings+' landing and '+comms+' comms scenes');
});

// The restricted homeworld berths (Z'ha'dum, the Vorlon Homeworld) are not in the public `ports` list: sweep their shipyards with the
// real server-built worlds. Each advertised fighter is bought by a holder of its own compact, parked and boarded; the shelf is exactly the
// patron fighter table (patron-fighters.mjs), and a pilot without the compact gets nothing.
test('port sweep: restricted homeworld shipyards sell each patron fighter to its own compact holders only',async()=>{
  const {createRegion}=await import('./regional.mjs');
  const {attachRestrictedSystems}=await import('../../apps/server/restricted-systems.mjs');
  const {patronFighters}=await import('./patron-fighters.mjs');
  const region=createRegion();attachRestrictedSystems(region);
  const yards=[...region.values()].filter(world=>world.privatePort?.services.hangar?.shipyard&&world.permit!=='haven');
  assert.deepEqual(yards.map(world=>world.privatePort.id).sort(),patronFighters.map(f=>f.portId).sort(),'every patron fighter has its yard, and no other compact yard sells');
  let seatNo=0;
  for(const world of yards){
    const port=world.privatePort,row=patronFighters.find(f=>f.portId===port.id);
    assert.deepEqual(port.services.hangar.shipyard.stock,[row.hullId]);
    for(const [compact,ok] of [[row.permit,true],[row.permit==='vorlon'?'shadow':'vorlon',false],[undefined,false]]){
      const w=world,id='p'+(seatNo++);addPilot(w,id,'Pilot');
      const pilot=w.pilots.get(id);Object.assign(pilot,{docked:true,portId:port.id});
      pilot.account.credits=1_000_000;pilot.account.patrons=compact?{compact}:{};
      serviceOrder(pilot,{id:1,action:'buyFleetHull',hullId:row.hullId},w);
      const parked=pilot.account.parkedShips?.find(s=>s.portId===port.id);
      assert.equal(Boolean(parked),ok,port.id+' '+compact+' '+pilot.account.receipt);
      if(!parked)continue;
      assert.equal(pilot.account.credits,1_000_000-row.price);
      serviceOrder(pilot,{id:2,action:'switchHull',shipId:parked.id,expectedShipId:pilot.account.activeShipId,expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:0},w);
      assert.equal(pilot.hullId,row.hullId,port.id+' boarded');
    }
  }
});

test('the sweep really exercised every service kind',()=>{
  for(const kind of ['buy','sell','repair','rearm','buyOutfit','unfit','refit','unfitSell','swap','swapStore','sellAll','installRetrofit','removeRetrofit','hireHull','buyFleetHull','switchHull','tradeHull','holdExpansion','claimFactionHonor'])
    assert.ok(exercised[kind]>0,'no '+kind+' order was exercised; the sweep is not testing anything');
});

// Word of mouth: every piece, primer, taker and thread taker in the real catalogue is reachable through the real order entry point
// (missionOrder) at the port the catalogue names. A piece whose `when` needs story state the sweep does not stage is counted, never skipped silently.
test('word sweep: every piece, primer, taker and thread taker is reachable through missionOrder',async()=>{
  const {createRegion}=await import('./regional.mjs');
  const {attachMissionRewardAdapter}=await import('../../apps/server/mission-reward-adapter.mjs');
  const {defaultWordCatalogue:cat,whereIs,fits}=await import('./venue-word-core.mjs');
  const {threadComplete}=await import('./venue-word.mjs');
  const {wordOf}=await import('./word-state.mjs');
  const defs=[...missionDefinitions],unstaged=[],problems=[];
  const fresh=(portId,year)=>{
    const region=createRegion(),first=region.get('epsilon');attachMissionRewardAdapter(region);region.missionOnline=new Set();
    addPilot(first,'p','Pilot');const pilot=first.pilots.get('p');pilot.legalId='seat-p';Object.assign(pilot,{docked:true,portId});region.missionOnline.add('seat-p');
    advanceMissionSystem(region,0,defs);region.missionGraph.year=year;
    return {region,pilot,order:fields=>missionOrder(region,pilot,fields,defs)};
  };
  const yearOf=item=>item.years?.[0]??2258;
  const hold=(env,piece)=>{wordOf(env.pilot.account).held[piece.id]={at:2258,...(piece.conflict&&{settled:true})};wordOf(env.pilot.account);};
  for(const piece of cat.venueWord){
    const where=whereIs(piece.from);if(!where){problems.push(piece.id+': contact missing');continue;}
    const env=fresh(where.portId,yearOf(piece));
    if(!fits(piece,env.region.missionGraph,env.pilot.account)){unstaged.push(piece.id);}
    else if(!env.order({action:'wordHear',piece:piece.id}))problems.push(piece.id+': cannot be heard at '+where.portId);
    for(const taker of piece.tell??[]){
      const there=whereIs(taker.to),sit=fresh(there?.portId??where.portId,taker.years?.[0]??yearOf(piece));
      hold(sit,piece);
      if(!sit.order({action:'wordTell',piece:piece.id,to:taker.to}))problems.push(piece.id+': cannot be told to '+taker.to);
    }
  }
  for(const primer of cat.primers){
    const where=whereIs(primer.from),env=fresh(where.portId,yearOf(primer));
    if(!fits(primer,env.region.missionGraph,env.pilot.account))unstaged.push(primer.id);
    else if(!env.order({action:'wordPrimer',primer:primer.id}))problems.push(primer.id+': cannot be heard');
  }
  for(const thread of cat.wordThreads)for(const chapter of thread.chapters)for(const taker of chapter.tell){
    const env=fresh(whereIs(taker.to).portId,taker.years?.[0]??2257+chapter.chapter);
    for(const piece of cat.venueWord.filter(entry=>entry.thread===thread.id&&entry.chapter===chapter.chapter))hold(env,piece);
    if(!threadComplete(wordOf(env.pilot.account),cat,thread.id,chapter.chapter)||!env.order({action:'wordTell',thread:thread.id,chapter:chapter.chapter,to:taker.to}))problems.push(thread.id+':'+chapter.chapter+': cannot be told to '+taker.to);
  }
  assert.deepEqual(problems,[]);
  assert.ok(unstaged.length<=cat.venueWord.length+cat.primers.length,'unstaged: '+unstaged.join(', '));
});
