// The list a ship slot opens (owner 2026-12-24: "I just want to see what's available in my ship locker or what I can buy for that slot
// at the dealer"). Real ships, real dealer stock and real locker items.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld} from '../../packages/sim/flight.mjs';
import {describeLoadout,describePilotFit,getFittingOutfit,isWeaponMount,outfitStock,replacementPreview,retrofitLoadoutId} from '../../packages/sim/flight-content.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {dealerOutfits,shipShopOrder,testHangar} from '../../packages/sim/ship-shop.mjs';
import {setMountMagazine} from '../../packages/sim/mount-controls.mjs';
import {bondedStorageOrder,bondedStorageView} from '../../packages/sim/bonded-storage.mjs';
import {portById,serviceOrder} from '../../packages/sim/port-services.mjs';
import {compatibleWithOutfitterSlot} from './outfitter-fit-filter.mjs';
import {fitReason,oldPartNote,roundsLost,slotFitCheck} from './outfitter-slot-actions.mjs';
import {compareMount,installPlan} from './outfitter-install-plan.mjs';
import {slotGroups,slotRow,slotSelection,slotTitle,sortRows} from './outfitter-slot-list.mjs';

const grade=id=>hardwareGrades().find(entry=>entry.id===id),gear=(id,n=0)=>hardwareInstance(grade(id),'own-'+id+'-'+n);
const services=testHangar(portById.get('station').services);
function seat(loadoutId='meridian-courier',items=[]){
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];
  addPilot(world,'p','Buyer',loadoutId);
  const pilot=world.pilots.get('p');Object.assign(pilot,{docked:true,portId:'station'});
  Object.assign(pilot.account,{credits:50000,items});
  return {world,pilot,fit:describePilotFit(pilot)};
}
// The rows the way the screen makes them: every candidate goes through the slot filter.
function rowsOf({pilot,fit},slotId,dealer=dealerOutfits(pilot,services.hangar,'epsilon')){
  const row=(item,extra)=>({id:item.id,...slotRow(item,{fit,pilot,slotId,...extra})}),fits=item=>compatibleWithOutfitterSlot(fit,pilot,item,slotId);
  const held=fit.installed.find(entry=>entry.mountId===slotId);
  return {fitted:held?[row({...held,outfitId:held.id,id:'fitted'},{fitted:true})]:[],
    locker:pilot.account.items.filter(fits).map(item=>row(item,{own:true})),
    dealer:dealer.filter(fits).map(item=>row(item,{price:item.price+' cr',priceCr:item.price}))};
}
const ids=(groups,id)=>groups.find(group=>group.id===id)?.items.map(row=>row.id)??[];

test('a click on a slot lists the fitted part, the locker parts that fit and every dealer weapon, also on a mount with ammunition',()=>{
  const locker=['pulseHead','lightLauncher','courierDrive'].map(id=>gear(id));
  for(const loadout of ['meridian-courier',retrofitLoadoutId('meridian-courier','frame-primary','primary-gun','retrofit-port'),'kestrel-interceptor']){
    const ship=seat(loadout,locker),weapons=dealerOutfits(ship.pilot,services.hangar,'epsilon').filter(item=>item.weapon);
    assert.ok(weapons.length>=11);
    for(const mount of ship.fit.hull.mounts.filter(isWeaponMount)){
      const groups=slotGroups(rowsOf(ship,mount.id)),held=ship.fit.installed.find(entry=>entry.mountId===mount.id);
      assert.deepEqual(ids(groups,'fitted'),held?['fitted']:[],mount.id);
      const listed=ids(groups,'dealer');
      for(const weapon of weapons)if(weapon.id!==held?.id)assert.ok(listed.includes(weapon.id),loadout+' '+mount.id+' '+weapon.id);
      assert.ok(!listed.some(id=>!getFittingOutfit(id).weapon),'and nothing that is not a weapon');
      const own=ids(groups,'locker');
      assert.deepEqual([...own].sort(),['own-lightLauncher-0','own-pulseHead-0'].filter(id=>id!=='own-'+held?.id+'-0'),mount.id);
    }
  }
  const armed=seat('meridian-courier',locker),gun=armed.fit.weaponGroups.secondary[0];
  assert.ok(gun.ammo,'the Meridian carries a weapon with ammunition');
  assert.ok(ids(slotGroups(rowsOf(armed,gun.mountId)),'dealer').length>=10,'its mount lists the dealer as any other');
});

test('every row installs in the selected mount or is refused, never anywhere else',()=>{
  const ship=seat('meridian-courier',hardwareGrades().filter(entry=>getFittingOutfit(entry.id)?.weapon).map((entry,n)=>hardwareInstance(entry,'g'+n)));
  let refused=0,placed=0;
  for(const slotId of ['chin','flank'])for(const row of rowsOf(ship,slotId).locker){
    const item=ship.pilot.account.items.find(entry=>entry.id===row.id),plan=installPlan(ship.fit,item,slotId),check=slotFitCheck(ship.fit,ship.pilot,item,slotId);
    assert.equal(plan.mountId,slotId,item.name);
    assert.equal(row.heavy===undefined,plan.kind==='direct',item.name+': a row that says it is too heavy is refused, any other goes in');
    if(row.heavy)assert.equal(check.ok,false,item.name+' is refused when dragged there too');
    if(plan.kind==='direct'){
      placed++;
      const next=replacementPreview(ship.fit,item.outfitId,true,plan.mountId).fit;
      for(const held of ship.fit.installed)if(held.mountId!==slotId)assert.equal(next.installed.find(entry=>entry.mountId===held.mountId)?.id,held.id,held.mountId+' keeps its part');
    }else refused++;
  }
  assert.ok(placed>5&&refused>0,placed+' placed, '+refused+' refused');
});

test('weapons start with the most damage per second, other parts with the cheapest; locked rows stay last',()=>{
  const ship=seat(),guns=slotGroups(rowsOf(ship,'chin')).find(group=>group.id==='dealer').items;
  for(let i=1;i<guns.length;i++)assert.ok(guns[i-1].figure.value>=guns[i].figure.value);
  const drives=slotGroups(rowsOf(ship,'drive')).find(group=>group.id==='dealer').items;
  assert.ok(drives.length>3);
  for(let i=1;i<drives.length;i++)assert.ok(drives[i-1].priceCr<=drives[i].priceCr);
  const locked={...guns[0],id:'locked',locked:true};
  for(const sort of [undefined,'dps','price','name'])assert.equal(sortRows([locked,...guns],sort).at(-1).id,'locked');
  const row=slotRow(getFittingOutfit('pulseHead'),{fit:ship.fit,pilot:ship.pilot,slotId:'chin',price:'900 cr',locked:'Civilian standing 0 / +15'});
  assert.deepEqual([row.price,row.detail,row.dim],['Locked','Civilian standing 0 / +15',true]);
});

test('an empty mount has no first group and starts on the first locker part, else the first dealer part',()=>{
  const id=retrofitLoadoutId('meridian-courier','frame-primary','primary-gun','retrofit-port');
  const own=seat(id,[gear('pulseHead')]),none=seat(id),slotId='retrofit-port';
  const groups=slotGroups(rowsOf(own,slotId));
  assert.equal(groups[0].id,'locker');assert.equal(slotTitle(own.fit,slotId),'Retrofit 1 mount');
  assert.equal(slotSelection(groups,{},slotId,'').selectedId,'own-pulseHead-0');
  const bare=slotGroups(rowsOf(none,slotId));
  assert.equal(bare[0].empty,'Nothing in your locker fits');
  assert.equal(slotSelection(bare,{},slotId,'').selectedId,ids(bare,'dealer')[0]);
  const nothing=slotGroups({});
  assert.equal(nothing.length,1);assert.ok(nothing[0].guide,'one line and the way to the parts guide');
});

test('the selection stays through updates, moves to the neighbor of a part that is gone, and goes to the top after an install',()=>{
  const ship=seat('meridian-courier',[gear('pulseHead'),gear('lightLauncher')]),groups=slotGroups(rowsOf(ship,'chin')),order=groups.flatMap(group=>group.items.map(row=>row.id));
  let view=slotSelection(groups,{},'chin','laser');
  assert.equal(view.selectedId,'fitted');
  view={...view,selectedId:'gridTurret',index:order.indexOf('gridTurret'),scrollTop:140};
  const same=slotSelection(groups,view,'chin','laser');
  assert.deepEqual([same.selectedId,same.scrollTop,same.fresh],['gridTurret',140,false]);
  const sold=slotSelection(slotGroups(rowsOf(ship,'chin').locker.length?{...rowsOf(ship,'chin'),dealer:rowsOf(ship,'chin').dealer.filter(row=>row.id!=='gridTurret')}:{}),view,'chin','laser');
  assert.equal(sold.selectedId,order[order.indexOf('gridTurret')+1]);assert.equal(sold.scrollTop,140);
  const fitted=slotSelection(groups,view,'chin','pulse');
  assert.deepEqual([fitted.selectedId,fitted.scrollTop,fitted.fresh],['fitted',0,true]);
  assert.equal(slotSelection(groups,view,'flank','rail').selectedId,'fitted','another slot starts at its own top');
});

test('with no slot selected every weapon compares with one mount: the first empty one, else the first, until the pilot picks',()=>{
  const full=describeLoadout('meridian-courier'),mounts=full.hull.mounts.filter(isWeaponMount).map(mount=>mount.id);
  assert.equal(compareMount(full),mounts[0]);assert.equal(compareMount(full,mounts[1]),mounts[1]);assert.equal(compareMount(full,'gone'),mounts[0]);
  const spare=describeLoadout('aurora-standard'),empty=spare.hull.mounts.filter(isWeaponMount).find(mount=>!spare.installed.some(entry=>entry.mountId===mount.id));
  assert.equal(compareMount(spare),empty.id);
});

test('a part in Bonded Storage can be installed in the open slot, as the port itself would',()=>{
  const ship=seat(),part=gear('pulseHead');
  ship.pilot.account.bondedStorage={version:1,revision:1,lastSeq:0,items:[part]};
  // The screen's pilot knows only how many outfits are stored; the items come with the storage view.
  const {bondedStorage:_,...account}=ship.pilot.account,seen={...ship.pilot,account};
  const quote=bondedStorageView(ship.world,ship.pilot).options[part.id].install;
  assert.equal(quote.enabled,true);
  assert.equal(fitReason(seen,part,'chin','bonded'),'');
  assert.notEqual(fitReason(seen,part,'chin','ship'),'','it is not in the ship locker');
  assert.match(fitReason(seen,gear('gridTurret'),'chin','bonded'),/^Too heavy/);
  assert.equal(bondedStorageOrder(ship.world,ship.pilot,{action:'install',seq:1,revision:1,itemIds:[part.id],mountId:'chin'}).ok,true);
  assert.equal(ship.pilot.account.hardwareMounts.chin.itemId,part.id);
});

test('the heading names a slot with the word on the ship picture',()=>{
  const {fit}=seat();
  assert.deepEqual(['chin','utility','drive','plating','auxiliary'].map(id=>slotTitle(fit,id)),['Chin mount','Shield','Drive','Armor','Auxiliary interface']);
});

test('the card says where the old part goes, and the port does just that',()=>{
  for(const [id,slotId,kept] of [['pulseHead','chin',true],['escortScreen','utility',false]]){
    const {pilot,world}=seat(),fit=describePilotFit(pilot),old=fit.installed.find(part=>part.mountId===slotId),note=oldPartNote(pilot,fit,slotId);
    assert.equal(note.kept,kept);assert.ok(note.text.includes(old.name));
    serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:id,...(slotId==='chin'&&{mountId:slotId})},world);
    const now=describePilotFit(pilot).installed.find(part=>part.mountId===slotId);assert.equal(now.id,id,pilot.account.receipt);
    assert.equal(pilot.account.items.some(item=>item.outfitId===old.id||item.baseOutfitId===old.id),kept,JSON.stringify(pilot.account.items));
  }
});

test('loaded rounds are lost with the weapon, and kept only by a replacement of the same type',()=>{
  const ship=seat(),gun=ship.fit.weaponGroups.secondary[0];setMountMagazine(ship.pilot,ship.fit,gun,8);
  assert.equal(roundsLost(ship.pilot,ship.fit,gun.mountId),'Unfitting loses the 8 rounds loaded.');
  assert.equal(roundsLost(ship.pilot,ship.fit,gun.mountId,'pulseHead'),'Replacing the '+ship.fit.installed.find(entry=>entry.mountId===gun.mountId).name+' loses the 8 rounds loaded.');
  assert.equal(roundsLost(ship.pilot,ship.fit,gun.mountId,outfitStock.find(entry=>entry.weapon&&entry.id!==gun.outfit&&entry.id.startsWith('railgun')).id),'');
  // The yard's own answer to the same two replacements.
  const order=outfitId=>{const copy=seat();setMountMagazine(copy.pilot,copy.fit,gun,8);shipShopOrder(copy.pilot,{id:'o1',action:'buyOutfit',outfitId,mountId:gun.mountId},services,'epsilon',copy.world);
    const fit=describePilotFit(copy.pilot);assert.equal(fit.installed.find(entry=>entry.mountId===gun.mountId).id,outfitId);return copy.pilot;};
  assert.equal(order('pulseHead').ammo??0,0);
  assert.equal(roundsLost(ship.pilot,ship.fit,'chin'),'','an energy weapon has none');
});
