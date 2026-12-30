import {storageChangeAllowed,storageStatus,canStore,storageRequirement} from './outfit-storage.mjs';
import {authorizedLocation} from './location-access.mjs';
import {ELITE_RARITY,eliteDesignOfItem,eliteDesign,eliteDesigns} from './elite-uniques.mjs';
import {eliteInstanceForBase} from './elite-instances.mjs';
import {defaultLoadoutId,describePilotFit,factoryOutfits,factoryWeaponFit,getFittingOutfit,outfitStock,replacementFit,resolvePilotLoadout,restoreHardwarePreview,isRetrofitMountId,isWeaponMount,yardShipSales,testShipSales} from './flight-content.mjs';
import {stocked,outfitAvailable,dealerLots,dealerHonorLots} from './faction-dealer.mjs';
export {stocked,outfitAvailable,outfitSellable,dealerLots,rareConsignment} from './faction-dealer.mjs';
import {bindHardware,gradeOfOutfit,hardwareGrades,hardwareInstalled,hardwareInstance,retailInstance} from './hardware-inventory.mjs';
import {combatSystems,carryAmmo,carryMountAmmo} from './loadout-swap.mjs';
import {mountMagazine} from './mount-controls.mjs';
import {ammoReserveLimit} from './boarding-ammo.mjs';
import {occupiedHold} from './cargo.mjs';
import {eligibleSale,exchangePrice,variantReason} from './faction-duty.mjs';
import {hireHull} from './hired-crew.mjs';
import {factionShips,variantHardware} from './faction-ships.mjs';
import {clampCapacitor,refreshTrainingPower} from './pilot-training-power.mjs';
import {gearTemplates} from './loot-items.mjs';
import {rangerCommissionPort,rangerCommissionShipId,rangerFitId,rangerQualified,rangerEarned} from './white-star.mjs';
import {worldGraph} from './consequences.mjs';
import {isCoreSlot,factoryPartId} from './factory-parts.mjs';
import {prizeValue} from './prize-hulls.mjs';
import {navalDealerEra,navalSaleReason} from './naval-commissions.mjs';
import {parkNewShip,parkedCondition as condition} from './fleet-parking.mjs';
import {isShipOrder,redeemShipOrder} from './ship-orders.mjs';
import {isProtectedProperty} from './property-protection.mjs';

const actions=new Set(['buyFleetHull','hireHull','tradeHull','switchHull','buyOutfit','buyConsignment','buyContainer','claimRangerCommission','claimFactionHonor','storeFactory','swapFactory','redeemCertificate']);
const extendedCondition=['driveDamaged','shieldDelay'];
const saleFor=(id,testMode)=>(testMode?testShipSales:yardShipSales).find(s=>s.hullId===id);
// Why returning fitted hardware to the locker was refused. Removing a weapon never overloads the fit (the hardpoint
// is left empty), so the reasons left are a full locker or a fit record that no longer matches.
export function unfitRefusal(item,binding,restore) {
  const detail=restore?.limits?.join(' ')??'';
  return 'Cannot unfit '+item.name+': '+(detail||'switch to the fitted ship and check its record first.');
}
// The drive, reactor and thrusters are never left empty; replacing one sends the old part to the locker.
export function coreSlotRefusal(name,mount){
  return name+' is the ship’s '+mount+', a core system that cannot be left empty. Use Swap to fit a replacement and keep, sell or store this part.';
}
export function unfitLockerRefusal(item,overKg){
  return 'The ship locker is full. Free '+Number(overKg.toFixed(1))+' kg before removing '+item.name+'.';
}
// The hull's own factory weapon goes back on a mount a permit weapon was taken from, so no ship is left unarmed. A factory weapon of this
// ship that lies loose in the locker is the one put back; a sold one is replaced. Nothing when the hull was issued without a weapon there.
function refitFactoryWeapon(pilot,mountId){
  const a=pilot.account,refit=factoryWeaponFit(resolvePilotLoadout(pilot),mountId);
  if(!refit)return false;
  assignFit(pilot,refit.fit);
  const loose=a.items?.findIndex(item=>item.factoryIssue===true&&item.outfitId===refit.outfitId&&item.id.startsWith('factory-'+shipKey(pilot)+'-'+mountId+'-')&&!hardwareInstalled(a,item.id))??-1;
  if(loose>=0)a.items=a.items.filter((item,i)=>i!==loose);
  return true;
}
// Breaking a compact (mission plan E2, owner answer 3) or its withdrawal by the patron: equipment that needs that compact leaves the pilot.
// Fitted pieces come off first: a weapon mount gets the hull's factory weapon back, a system its last part; a piece whose fit record cannot
// be restored stays mounted and is reported in `stuck`. Loose pieces in the locker are destroyed. Returns {removed, stuck}.
export function revokeCompactGear(pilot,compact){
  const a=pilot.account,removed=[],stuck=[];
  const permitted=item=>item?.permit===compact;
  for(const binding of Object.values(a.hardwareMounts??{})){
    const item=a.items?.find(entry=>entry.id===binding.itemId);
    if(!permitted(item))continue;
    const restore=restoreHardwarePreview(resolvePilotLoadout(pilot),binding),fit=restore?.fit;
    if(!fit)continue;
    assignFit(pilot,fit);delete a.hardwareMounts[binding.mount];
    if(a.activeRetrofit)a.activeRetrofit={...a.activeRetrofit,fitId:fit.id,revision:a.activeRetrofit.revision+1,...(binding.mount===a.activeRetrofit.mountId&&{itemId:null})};
    if(restore.emptied&&refitFactoryWeapon(pilot,binding.mount)&&a.activeRetrofit)a.activeRetrofit={...a.activeRetrofit,fitId:pilot.loadoutId};
  }
  for(const item of [...(a.items??[])]){
    if(!permitted(item))continue;
    if(hardwareInstalled(a,item.id)){stuck.push(item.id);continue;}
    a.items=a.items.filter(entry=>entry.id!==item.id);removed.push(item.id);
  }
  return {removed,stuck};
}
// Make `parked` the active ship. The one rule for the Shipyard's switchHull and for a withdrawn White Star: the ship flown until now
// comes back as `previous` (the caller parks it or not) and `parked` leaves the parked fleet. `force` skips the hold check (cargo is
// kept even when the new hold is smaller). Returns {fit, previous} or {refusal}; on a refusal nothing changed.
export function boardShip(pilot,parked,{force=false,previousPortId=pilot.portId,restoreCondition=false}={}){
  const a=pilot.account,fit=parked && describePilotFit(pilot,parked.loadoutId);
  if(!fit)return {refusal:'That ship is unavailable at this berth.'};
  const parkedPilot=parked.retrofit?{...pilot,loadoutId:parked.loadoutId,hullId:fit.hullId,
    account:{...a,activeShipId:parked.id,activeRetrofit:parked.retrofit,hardwareMounts:parked.hardwareMounts}}:undefined;
  if((a.activeRetrofit&&!resolvePilotLoadout(pilot)) || (parked.retrofit&&!resolvePilotLoadout(parkedPilot)))
    return {refusal:'A saved retrofit record does not match its ship. The ship was left unchanged for recovery.'};
  if(!force && occupiedHold(a)>fit.hull.cargoCrates)return {refusal:'Check the destination hold capacity.'};
  const next=combatSystems(fit,pilot.account);
  const previous={id:a.activeShipId,portId:previousPortId,loadoutId:pilot.loadoutId};
  if(a.activeShipProvenance)previous.provenance=a.activeShipProvenance;
  if(parked.provenance)a.activeShipProvenance=parked.provenance;else delete a.activeShipProvenance;
  if(a.hardwareMounts)previous.hardwareMounts=a.hardwareMounts;
  if(a.activeRetrofit)previous.retrofit=a.activeRetrofit;
  // The fitted auxiliary belongs to its hull: it parks with the old ship and the boarded ship brings its own.
  if(a.installedItemId)previous.installedItemId=a.installedItemId;
  if(parked.installedItemId)a.installedItemId=parked.installedItemId;else delete a.installedItemId;
  a.hardwareMounts=parked.hardwareMounts ?? {};
  a.activeShipId=parked.id;
  a.activeShipGeneration=(a.activeShipGeneration??0)+1;
  if(parked.retrofit)a.activeRetrofit=parked.retrofit;else delete a.activeRetrofit;
  const preserveCondition=restoreCondition||parked.provenance||previous.provenance||extendedCondition.some(key=>Object.hasOwn(parked,key));
  const ownCondition=preserveCondition?[...condition,...extendedCondition]:condition;
  next.capacitor=clampCapacitor(parked.capacitor??pilot.capacitor,next.maxCapacitor);
  for(const key of ownCondition){
    if(pilot[key]!==undefined)previous[key]=pilot[key];
    if(key!=='capacitor'&&parked[key]!==undefined)next[key]=parked[key];
    if(next[key]===undefined)delete pilot[key];
  }
  a.parkedShips=(a.parkedShips || []).filter(ship=>ship!==parked);
  Object.assign(pilot,next);
  refreshTrainingPower(pilot,resolvePilotLoadout(pilot),a.training?.ranks);
  return {fit,previous};
}
// A Ranger who signs the Shadow compact (mission-shared-rewards.mjs applyPermitChanges, both settlement paths) loses the commission:
// rangerQualified turns false for good (the Minbar claim, Minbari licence 4 and the Ranger vault go with it) and the White Star returns
// to the Rangers. A pilot flying it boards another ship parked at this berth, or else a starter courier issued here, through boardShip.
// Everything else stays: gear fitted to the White Star returns to the locker unbound, cargo stays aboard. Returns true when withdrawn.
// A pilot who signs while flying the White Star (not docked) keeps it until the next dock: account.rangerShipReturnPending is set and
// returnRangerShip (called from flight.mjs when the pilot docks) does the same swap there.
export function withdrawRangerCommission(pilot){
  const a=pilot?.account;
  if(!a || a.rangerCommissionWithdrawn===true || !(rangerEarned(a) || a.rangerCommissionClaimed))return false;
  a.rangerCommissionWithdrawn=true;
  if(a.parkedShips)a.parkedShips=a.parkedShips.filter(ship=>ship?.id!==rangerCommissionShipId);
  if(a.activeShipId===rangerCommissionShipId){
    if(pilot.docked!==true)a.rangerShipReturnPending=true;else swapOutWhiteStar(pilot);
  }
  return true;
}
function swapOutWhiteStar(pilot){
  const a=pilot.account;let boarded;
  for(const ship of (a.parkedShips??[]).filter(entry=>entry.portId===pilot.portId)){
    boarded=boardShip(pilot,ship,{force:true});
    if(!boarded.refusal)break;
  }
  if(!boarded || boarded.refusal)boarded=boardShip(pilot,{id:'ranger-replacement',portId:pilot.portId ?? null,loadoutId:defaultLoadoutId},{force:true});
  // boarded.previous (the White Star) is not parked again. A refusal here leaves the pilot in the White Star rather than shipless.
  return !boarded.refusal;
}
export const rangerShipReturnText='The Rangers take back the White Star here. You leave in another ship; your cargo stays aboard.';
/** Called when a pilot finishes docking: completes a pending White Star return. Never throws. */
export function returnRangerShip(pilot){
  const a=pilot?.account;
  if(!a || a.rangerShipReturnPending!==true)return false;
  try{
    delete a.rangerShipReturnPending;
    if(a.activeShipId!==rangerCommissionShipId)return false;
    if(!swapOutWhiteStar(pilot)){a.rangerShipReturnPending=true;return false;}
    a.lawNotice=rangerShipReturnText;
    return true;
  }catch(error){a.rangerShipReturnPending=true;console.error('returnRangerShip failed',error);return false;}
}
// The mount where a fit change put this outfit (it was not there before).
function landedMount(current,next,outfitId){
  return next.fit.find(m=>m.outfit===outfitId&&current.fit.find(old=>old.mount===m.mount)?.outfit!==m.outfit);
}
const shipKey=pilot=>pilot.account.activeShipId??'ship-'+(pilot.legalId||pilot.id);
/** True once this ship has had a factory weapon issued to the locker; a whole-ship refit would then re-issue it. */
export function factoryEquipmentIssued(pilot){return (pilot.account?.factoryIssued?.[shipKey(pilot)]??0)>0;}
/**
 * The factory part on a stock mount (the hull's own weapon, or its factory drive, reactor or thrusters), or undefined. A hardpoint holds either bound hardware (an item with a
 * hardwareMounts record) or the weapon its hull was issued with; only the latter is "factory".
 */
export function factoryWeaponAt(account,current,mountId){
  const fitted=current?.fit.find(m=>m.mount===mountId);
  if(!fitted||account.hardwareMounts?.[mountId])return;
  const outfit=getFittingOutfit(fitted.outfit);
  return outfit?.weapon||outfit?.factory?{fitted,outfit}:undefined;
}
// Hardware instance for a displaced factory weapon. Never bound, so it can be stored, sold or fitted like any outfit.
function factoryItem(pilot,current,found,mountId,commit){
  const a=pilot.account,ship=shipKey(pilot),count=(a.factoryIssued?.[ship]??0)+1;
  const item={id:'factory-'+ship+'-'+mountId+'-'+count,template:'hardware',name:found.outfit.name,outfitId:found.fitted.outfit,
    baseOutfitId:found.fitted.outfit,baseName:found.outfit.name,category:found.outfit.weapon?'weapon':'outfit',rarity:'Regular',tradeable:true,factoryIssue:true,
    acquisition:'Factory fit · '+(current.hull.name??'ship')+' '+String(mountId).replaceAll('-',' ')};
  if(commit){((a.factoryIssued??={})[ship]=count);(a.items??=[]).push(item);}
  return item;
}
export function previewFactoryItem(pilot,current,mountId){
  const found=factoryWeaponAt(pilot.account,current,mountId);
  return found&&factoryItem(pilot,current,found,mountId,false);
}
// Would the locker still hold everything once these items are added (or mounted)? Returns the kg over, 0 when it fits.
function lockerOverflow(pilot,account,fit){
  const status=storageStatus(pilot,{account,fit});
  return Math.max(0,status.usedKg-status.capacityKg);
}
export function testHangar(services) {
  return {...services,hangar:{...services?.hangar,name:services?.hangar?.name ?? 'Test outfitter',shipyard:true,outfitter:true,rearm:true,testMode:true}};
}
const boughtInstance=(item,id)=>item.rarity===ELITE_RARITY?eliteInstanceForBase(item.baseOutfitId,id):retailInstance(item,id);
const auxiliaryOutfits=gearTemplates.flatMap(item=>[
  {suffix:'',rarity:'Regular',bonus:0},
  ...item.quality.rareBonuses.map((bonus,i)=>({suffix:'_r'+(i+1),rarity:'Rare',bonus})),
  {suffix:'_u',rarity:'Unique',bonus:item.quality.uniqueBonus},
].map(({suffix,rarity,bonus})=>({...item,id:item.template+suffix,category:'auxiliary',rarity,
  name:rarity==='Unique'?item.uniqueName:item.name+(rarity==='Rare'?' +'+bonus+item.statUnit:''),
  stat:item.baseStat+bonus,rolledBonus:rarity==='Rare'?bonus:0,signatureBonus:rarity==='Unique'?bonus:0})));
// Only the test outfitter lists these. In play an Elite Unique is found or won, never sold.
const eliteOutfits=eliteDesigns.map(design=>design.kind==='hardware'?getFittingOutfit(design.id):
  {...gearTemplates.find(item=>item.template===design.baseOutfitId),...eliteInstanceForBase(design.baseOutfitId,design.id),componentCategory:gearTemplates.find(item=>item.template===design.baseOutfitId)?.category,category:'auxiliary'});
const testOutfits=new Map([...factoryOutfits,...outfitStock,...hardwareGrades(),...auxiliaryOutfits,...eliteOutfits].map(item=>[item.id,item]));
// A factory part belongs to the hull it was built for; the Dealer lists only the active ship's own.
const forThisHull=(pilot,item)=>!item.factoryHull||item.factoryHull===pilot?.hullId;
export function dealerOutfits(pilot,hangar,systemId) {
  if(hangar?.testMode)return Array.from(testOutfits.values()).filter(item=>forThisHull(pilot,item)).map(item=>({...item,price:0}));
  return outfitStock.filter(item=>outfitAvailable(pilot,hangar,systemId,item));
}
// A traded-in hull is worth half its list price, the same fraction a dealer pays for a loose outfit (owner 2026-12-03),
// scaled by the hull's condition. Its fitted outfits are not part of the price: they stay the pilot's, in the locker.
export const TRADE_CREDIT_FRACTION=0.5;
export function tradeCredit(pilot) {
  const current=saleFor(pilot.hullId);
  const ratio=pilot.maxHull>0?pilot.hull/pilot.maxHull:0;
  const fraction=Number.isFinite(ratio)?Math.max(0,Math.min(1,ratio)):0;
  const value=current?.price || (pilot.account?.activeShipProvenance || !current ? prizeValue(pilot.hullId) : 0);
  return Math.floor(value*fraction*TRADE_CREDIT_FRACTION);
}
/** What the trade costs: the new hull's price less the trade credit for the active one. */
export function tradeQuote(pilot,sale) {
  return Math.max(1,exchangePrice(pilot,sale)-tradeCredit(pilot));
}
/** How many kg the locker would be over after trading for this hull, once the fitted outfits drop into it (0 when it fits). The trade is still allowed. */
export function tradeLockerOverKg(pilot,sale) {
  const fit=describePilotFit(pilot,sale?.loadoutId);
  if(!fit)return 0;
  const account={...pilot.account,hardwareMounts:{}};delete account.installedItemId;
  return storageStatus(pilot,{account,fit}).overKg;
}
export const lockerKg=kg=>Math.ceil(kg).toLocaleString('en-US');
// Magazines are measured against the fit the pilot has now. Binding hardware or rewriting the retrofit record
// first makes resolvePilotLoadout reject the pilot, which silently zeroed every carried magazine.
function keptAmmo(pilot,fit){return {ammo:carryAmmo(pilot,fit),mountAmmo:carryMountAmmo(pilot,fit)};}
function assignFit(pilot,fit,kept=keptAmmo(pilot,fit)) {
  const next=combatSystems(fit,pilot.account);
  for(const [field,max] of [['shield','maxShield'],['armor','maxArmor'],['hull','maxHull']])
    next[field]=next[max]*(pilot[max]>0 ? Math.min(1,Math.max(0,pilot[field]/pilot[max])) : 0);
  next.ammo=kept.ammo;
  next.mountAmmo=kept.mountAmmo;
  next.capacitor=clampCapacitor(pilot.capacitor,next.maxCapacitor);
  Object.assign(pilot,next);
}
// P5 quantity branch: one sale of a finite-stock item (`limit` effect) uses one unit. The world's own policy is the one that persists;
// a bare hangar policy (tests) is used when the world has none. A boolean or absent entry is untouched.
function spendLimited(hangar,world,section,id){
  for(const stock of [world?.missionStock,hangar?.missionStock]){
    const policy=stock?.[section];
    if(policy&&typeof policy[id]==='number'){policy[id]=Math.max(0,policy[id]-1);return;}
  }
}
// `options.releaseOld` is for the server's own Swap-and-sell / Swap-and-store orders (bonded-storage.mjs): the replaced part
// leaves the ship locker in the same transaction, so the intermediate locker check is skipped; the caller checks the final state.
export function shipShopOrder(pilot,order,services,systemId,world,options={}) {
  if(!actions.has(order.action) && !['fitItem','storeItem','storeFactory','swapFactory'].includes(order.action))return performShopOrder(pilot,order,services,systemId,world,options);
  const before={...pilot,account:structuredClone(pilot.account)},stockBefore=world?.missionStock&&structuredClone(world.missionStock);
  const handled=performShopOrder(pilot,order,services,systemId,world,options);
  // A trade-in may overfill the locker (owner 2026-12-03: allow, but warn); its receipt and the Shipyard button say by how much.
  if(handled && !options.releaseOld && order.action!=='tradeHull' && !storageChangeAllowed(before,pilot.account,resolvePilotLoadout(pilot))){
    options.refused?.({code:'locker',kg:lockerOverflow(before,pilot.account,resolvePilotLoadout(pilot))});
    if(stockBefore){world.missionStock.outfits=stockBefore.outfits;world.missionStock.hulls=stockBefore.hulls;}// a refused sale keeps its unit
    for(const key of Object.keys(pilot))if(!Object.hasOwn(before,key))delete pilot[key];
    Object.assign(pilot,before);
    pilot.account.receipt='Outfit mass exceeds this ship’s allowance. Free stored equipment mass before this purchase or refit.';
  }
  // A hold converter shrinks the hold: refuse it while cargo aboard would no longer fit (Mass expansion, hold-conversion.mjs).
  if(handled && pilot.cargoCapacity<before.cargoCapacity && occupiedHold(pilot.account)>pilot.cargoCapacity){
    const need=occupiedHold(pilot.account),capacity=pilot.cargoCapacity;
    options.refused?.({code:'cargo',need,capacity});
    if(stockBefore){world.missionStock.outfits=stockBefore.outfits;world.missionStock.hulls=stockBefore.hulls;}
    for(const key of Object.keys(pilot))if(!Object.hasOwn(before,key))delete pilot[key];
    Object.assign(pilot,before);
    pilot.account.receipt='Cargo aboard ('+need+' units) would not fit the converted hold ('+capacity+' units). Sell or unload cargo first.';
  }
  return handled;
}
/** The Dealer's dry run: this yard order on a copy of the pilot, so the button and the server cannot disagree.
 *  Stock, price and credits are the caller's to check: the copy buys at a test-mode yard, where the price is 0.
 *  Returns {ok}, plus {code:'locker',kg,part?,mountId?} or {code:'cargo',need,capacity} when the ship or locker refuses it. */
export function tryBuyOutfit(pilot,{outfitId,mountId,install}){
  let accepted=false,refusal;
  const copy={...pilot,docked:true,account:structuredClone(pilot.account)};
  shipShopOrder(copy,{action:'buyOutfit',id:'trial',outfitId,mountId,install},testHangar(),undefined,undefined,
    {accepted:()=>{accepted=true;},refused:found=>{refusal??=found;}});
  return {ok:accepted&&!refusal,...refusal};
}
// A part fitted over bound hardware sends that hardware to the locker. The net effect on the locker is the old part arriving (the new
// one, if it came from the locker, leaves). Returns the refusal text, or '' when the locker takes it. `probe` is the account with the new binding.
function displacedBoundRefusal(pilot,probe,fit,old,releaseOld,advice='Use Swap and sell old, or sell or store something first.'){
  if(releaseOld||storageChangeAllowed(pilot,probe,fit))return '';
  const over=lockerOverflow(pilot,probe,fit);
  return 'The ship locker is full. Free '+Number(over.toFixed(1))+' kg before swapping out '+old.name+', which moves to the locker. '+advice;
}
function performShopOrder(pilot,order,services,systemId,world,options={}) {
  const hangar=services?.hangar;
  const hullAction=['purchaseHull','redeemCertificate','tradeHull','buyFleetHull','switchHull'].includes(order.action);
  // Certificates and legacy hull exchanges are for the stock fit only. Do
  // not silently purchase a bare hull if a caller asked for a package.
  if(hullAction && order.variantId!==undefined && order.action!=='tradeHull' && order.action!=='buyFleetHull'){
    pilot.account.receipt='Use Buy and park or Trade in for a dealer package.';return true;
  }
  const outfitAction=['refit','buyOutfit','fitItem','storeItem','storeFactory','swapFactory','repair','rearm','buyConsignment','buyContainer','claimFactionHonor'].includes(order.action);
  if((hullAction && !stocked(hangar,'shipyard',hangar?.testMode||order.action==='redeemCertificate'?undefined:order.hullId)) ||
     (outfitAction && !stocked(hangar,'outfitter')) ||
     (order.action==='refit' && describePilotFit(pilot,order.loadoutId)?.baseFitId)) {
    pilot.account.receipt='This order is unavailable at this dealer.';return true;
  }
  const a=pilot.account;
  const purchaseInstance=(item,price)=>item&&Object.assign(item,{purchasePriceCr:price,...(hangar?.testMode&&price===0?{testModePurchase:true}:{})});
  const hardware=['fitItem','storeItem'].includes(order.action) && a.items?.find(i=>i.id===order.itemId && i.template==='hardware');
  if(!hardware && !actions.has(order.action)) return false;
  function receipt(text) {a.receipt=text;return true;}
  if(!pilot.docked || !services?.hangar) return receipt('Dock at a shipyard for this order.');
  if(!hangar.testMode && (a.localHeat?.[systemId] || 0)>=2) return receipt('Local warrant: yard services suspended.');
  if(order.action==='hireHull')return receipt(hireHull(pilot,hangar,order,world));
  if(order.action==='claimRangerCommission'){
    if(a.rangerCommissionWithdrawn===true)return receipt('The Rangers withdrew your commission when you signed with the Shadows.');
    if(a.patrons?.compact==='shadow')return receipt('The Rangers do not commission pilots bound to the Shadows.');
    if(pilot.portId!==rangerCommissionPort || !stocked(hangar,'shipyard') || !rangerQualified(a))
      return receipt('Earn a Ranger commission by flying for the Rangers (Marcus Cole, Babylon 5) or through Delenn’s commission at the end of the war, then claim command at the Minbar Shipyard. Earlier earned commissions remain valid.');
    if(a.rangerCommissionClaimed)return receipt('The Rangers have already released your White Star.');
    parkNewShip(pilot,describePilotFit(pilot,rangerFitId),{id:rangerCommissionShipId});
    a.rangerCommissionClaimed=true;
    return receipt('Command accepted. Your White Star is ready to board in the parked fleet at Minbar.');
  }
  // An order for a ship (ship-orders.mjs): any shipyard parks the new ship beside the pilot's own. No licence, stock or price is asked.
  if(order.action==='redeemCertificate'){
    const item=a.items?.find(entry=>entry.id===order.itemId&&isShipOrder(entry)&&!isProtectedProperty(entry));
    if(!item)return receipt('That order for a ship is not in your locker.');
    const done=redeemShipOrder(pilot,item,order.hullId);
    return receipt(done.refusal??done.name+' delivered on your order and parked at this berth.'+(done.change?' Change paid: '+done.change.toLocaleString('en-US')+' cr.':''));
  }
  if(order.action==='buyContainer'){
    if(!world?.purchaseContainer)return receipt('Shipping containers are temporarily unavailable.');
    world.purchaseContainer(pilot,order);return true;
  }
  if(order.action==='claimFactionHonor'){
    const lot=dealerHonorLots(world,{id:pilot.portId,systemId,services},pilot).find(row=>row.id===order.itemId);
    if(!lot)return receipt('This standing honor is unavailable. Check your current standing and prior claims.');
    const grade=gradeOfOutfit(lot.outfitId);
    const item=hardwareInstance(grade,lot.id+'-'+pilot.id,{affixes:lot.affixes});
    if(!canStore(pilot,item))return receipt(storageRequirement(pilot,item));
    item.acquisition=lot.honor+' · '+lot.factionName;
    (a.items??=[]).push(item);
    (a.factionHonors??={})[lot.faction]=grade.id;
    spendLimited(hangar,world,'outfits',grade.baseOutfitId);
    spendLimited(hangar,world,'outfits',grade.id);
    return receipt(lot.honor+' awarded. '+item.name+' is in your ship locker.');
  }
  if(order.action==='buyConsignment'){
    const lot=dealerLots(world,{id:pilot.portId,systemId,services},pilot).find(row=>row.id===order.itemId);
    if(!lot)return receipt('That consignment is no longer on the shelf.');
    if(a.credits<lot.price)return receipt('Insufficient credits for this consignment.');
    const grade=gradeOfOutfit(lot.outfitId);
    const berth=world.sites.find(site=>site.id===pilot.portId && site.kind==='port');
    const item=purchaseInstance(hardwareInstance(grade,lot.id,{affixes:lot.affixes}),lot.price);
    if(!canStore(pilot,item))return receipt(storageRequirement(pilot,item));
    item.acquisition=(lot.factionName??'Rare consignment')+' · '+(berth?.name ?? hangar.name);
    (a.items??=[]).push(item);
    a.credits-=lot.price;
    spendLimited(hangar,world,'outfits',grade.baseOutfitId);
    spendLimited(hangar,world,'outfits',grade.id);
    (world.soldConsignments??={})[lot.slot]=lot.day;
    return receipt(item.name+' purchased for '+lot.price+' cr and placed in stored equipment.');
  }
  if(order.action==='storeFactory'){
    // Unfit the weapon the hull was issued with: it moves to the locker as an ordinary item and the hardpoint stays empty.
    const current=resolvePilotLoadout(pilot),mount=current?.hull.mounts.find(m=>m.id===order.mountId&&isWeaponMount(m));// extra (turret) mounts too: the client offers Unfit on every weapon mount that holds a hull-issued gun
    const found=mount&&factoryWeaponAt(a,current,mount.id);
    if(!found)return receipt('That hardpoint holds no factory weapon to remove. Use Unfit on fitted hardware instead.');
    const restore=restoreHardwarePreview(current,{mount:mount.id}),fit=restore.fit;
    if(!fit)return receipt('Cannot remove '+found.outfit.name+': '+(restore.limits.join(' ')||'the ship fit is not valid.'));
    const stub=factoryItem(pilot,current,found,mount.id,false);
    const over=lockerOverflow(pilot,{...a,items:[...(a.items??[]),stub]},fit);
    if(!options.releaseOld&&over>1e-6)return receipt(unfitLockerRefusal({name:found.outfit.name},over));
    const kept=keptAmmo(pilot,fit);
    factoryItem(pilot,current,found,mount.id,true);
    assignFit(pilot,fit,kept);
    if(a.activeRetrofit)a.activeRetrofit={...a.activeRetrofit,fitId:fit.id,revision:a.activeRetrofit.revision+1};
    return receipt(found.outfit.name+' moved to the ship locker. The '+String(mount.id).replaceAll('-',' ')+' hardpoint is empty.');
  }
  if(order.action==='swapFactory'){
    // Swap a bound core part (Unique, Rare or bought) for the part the hull was built with. An unfitted factory part already in the locker is reused; otherwise one is issued.
    const current=resolvePilotLoadout(pilot),mountId=order.mountId,core=typeof mountId==='string'&&isCoreSlot(mountId);
    const partId=core&&current&&factoryPartId(current.hullId,mountId),part=partId&&getFittingOutfit(partId);
    if(!core||!part||!a.hardwareMounts?.[mountId]||current.fit.find(m=>m.mount===mountId)?.outfit===partId)return receipt('There is no bound part in that core slot to swap for the factory part.');
    const owned=a.items?.find(i=>i.template==='hardware'&&i.outfitId===partId&&!hardwareInstalled(a,i.id));
    if(owned&&options.requireUnissuedFactory)return receipt('The factory part is already in your locker. Select that part to fit it.');
    if(!owned&&Array.isArray(a.bondedStorage?.items)&&a.bondedStorage.items.some(i=>i.template==='hardware'&&i.outfitId===partId))
      return receipt('Your factory part is in Bonded Storage. Select it there to fit it.');
    const saved={items:structuredClone(a.items??[]),factoryIssued:structuredClone(a.factoryIssued)};
    const stub=owned??factoryItem(pilot,current,{fitted:{outfit:partId},outfit:part},mountId,true);
    const handled=performShopOrder(pilot,{...order,action:'fitItem',itemId:stub.id,mountId:undefined},services,systemId,world,options);
    if(!hardwareInstalled(a,stub.id)&&!owned){a.items=saved.items;if(saved.factoryIssued===undefined)delete a.factoryIssued;else a.factoryIssued=saved.factoryIssued;}
    return handled;
  }
  if(hardware){
    const current=resolvePilotLoadout(pilot);
    const binding=Object.values(a.hardwareMounts || {}).find(b=>b.itemId===hardware.id);
    if(order.action==='storeItem'){
      if(!binding)return receipt('Switch to the ship carrying this fitted equipment before returning it to inventory.');
      if(isCoreSlot(binding.mount))return receipt(coreSlotRefusal(hardware.name,binding.mount));
      // The item goes from mounted to loose, so only locker space can refuse it; the hardpoint is left empty.
      // Unfit-and-sell/store (options.releaseOld) sends the part on at once, so the caller checks the locker after it has left.
      if(!options.releaseOld){
        const proposed={...a,hardwareMounts:{...(a.hardwareMounts??{})}};delete proposed.hardwareMounts[binding.mount];
        const over=lockerOverflow(pilot,proposed,current);
        if(over>1e-6)return receipt(unfitLockerRefusal(hardware,over));
      }
      const restore=binding&&restoreHardwarePreview(current,binding),fit=restore?.fit;
      if(!fit)return receipt(unfitRefusal(hardware,binding,restore));
      assignFit(pilot,fit);delete a.hardwareMounts[binding.mount];
      if(a.activeRetrofit){
        a.activeRetrofit={...a.activeRetrofit,fitId:fit.id,revision:a.activeRetrofit.revision+1,
          ...(binding.mount===a.activeRetrofit.mountId&&{itemId:null})};
      }
      // A Unique saved before item boosts stayed main-only while fitted; once it is loose it gets the boosts its id rolls.
      if(hardware.rarity==='Unique'&&!hardware.affixes&&!hardware.permit){const design=gradeOfOutfit(hardware.outfitId);if(design)Object.assign(hardware,hardwareInstance(design,hardware.id));}
      return receipt(hardware.name+' returned to inventory.');
    }
    if((hardware.rarity===ELITE_RARITY || eliteDesign(hardware.outfitId)?.id===hardware.outfitId) && !eliteDesignOfItem(hardware))return receipt('This Elite item identity is invalid.');
    const requiredPermit=eliteDesignOfItem(hardware) ? getFittingOutfit(hardware.outfitId)?.permit : hardware.permit;
    if(!hangar.testMode && requiredPermit && !authorizedLocation(a,requiredPermit))return receipt('The compact for this equipment is required.');
    const next=!hardwareInstalled(a,hardware.id) && replacementFit(current,hardware.outfitId,order.mountId);
    const kept=next&&keptAmmo(pilot,next);
    if(next && occupiedHold(a)>next.hull.cargoCrates)return receipt('Free cargo space before fitting this item.');
    const reduced=next ? next.weaponGroups.secondary.find(w=>w.id==='missileRack_eWeapon' && current.weaponGroups.secondary.some(old=>old.mountId===w.mountId && old.id!==w.id && old.ammo===w.ammo)) : undefined;
    const previous=reduced && current.weaponGroups.secondary.find(w=>w.mountId===reduced.mountId);
    const excess=previous ? Math.max(0,mountMagazine(pilot,current,previous)-reduced.rounds) : 0;
    if(excess && (a.ammoReserve?.[reduced.ammo] ?? 0)+excess>ammoReserveLimit(reduced.ammo))return receipt('Free ammunition reserve space before installing the smaller magazine.');
    const landed=next&&landedMount(current,next,hardware.outfitId),found=landed&&factoryWeaponAt(a,current,landed.mount);
    if(found){
      // Fitting over the hull's own weapon moves that weapon into the locker; refuse with the reason when it will not fit.
      const probe={...a,items:[...(a.items??[]),factoryItem(pilot,current,found,landed.mount,false)],hardwareMounts:{...(a.hardwareMounts??{}),[landed.mount]:{itemId:hardware.id,mount:landed.mount}}};
      const over=lockerOverflow(pilot,probe,next);
      if(!options.releaseOld&&over>1e-6)return receipt('The ship locker is full. Free '+Number(over.toFixed(1))+' kg before fitting over the factory '+found.outfit.name+', which moves to the locker.');
    }
    const outgoing=landed&&a.hardwareMounts?.[landed.mount],old=outgoing&&a.items?.find(i=>i.id===outgoing.itemId&&i.id!==hardware.id);
    if(old){
      const refusal=displacedBoundRefusal(pilot,{...a,hardwareMounts:{...a.hardwareMounts,[landed.mount]:{itemId:hardware.id,mount:landed.mount}}},next,old,options.releaseOld);
      if(refusal)return receipt(refusal);
    }
    if(!next || !bindHardware(pilot,current,next,hardware))return receipt('This item requires a compatible free or replaceable mount.');
    if(found)factoryItem(pilot,current,found,landed.mount,true);
    assignFit(pilot,next,kept);
    if(excess)(a.ammoReserve??={})[reduced.ammo]=(a.ammoReserve[reduced.ammo]??0)+excess;
    if(a.activeRetrofit)
      a.activeRetrofit={...a.activeRetrofit,fitId:next.id,revision:a.activeRetrofit.revision+1,
        ...(order.mountId===a.activeRetrofit.mountId&&{itemId:hardware.id})};
    return receipt(hardware.name+' fitted from inventory.');
  }
  if(order.action==='buyOutfit') {
    const item=hangar.testMode ? testOutfits.get(order.outfitId) : outfitStock.find(i=>i.id===order.outfitId);
    if(!item || (!hangar.testMode && !outfitAvailable(pilot,hangar,systemId,item,worldGraph(world)??{})))return receipt('This component is unavailable at this dealer.');
    if(!forThisHull(pilot,item))return receipt('This part was built for another hull.');
    if(item.category==='auxiliary'){
      const {template,name,componentCategory:category,rarity,baseName,baseStat,effect,stat,rolledBonus,signatureBonus}=item;
      const itemId='yard-'+(pilot.legalId || pilot.id)+'-'+order.id;
      const instance=rarity===ELITE_RARITY?eliteInstanceForBase(template,itemId):{id:itemId,template,name,category,rarity,baseName,baseStat,effect,stat,rolledBonus,signatureBonus,tradeable:true};
      purchaseInstance(instance,0);
      if(rarity==='Unique')instance.namedId=item.namedId;
      (a.items??=[]).push(instance);
      // Same effect as the locker's Install (loot-items inventoryOrder); the part it replaces simply stays in the locker.
      options.accepted?.();
      if(order.install===true&&['weapon','outfit'].includes(instance.category)){a.installedItemId=instance.id;return receipt(name+' bought and installed in the auxiliary interface for 0 cr.');}
      return receipt(name+' placed in the auxiliary inventory for 0 cr.');
    }
    // A Rare or Unique grade rolls its boosts when the instance is made, and the fit must name the boosted outfit id (same sockets and mass).
    const fit=item && replacementFit(resolvePilotLoadout(pilot),boughtInstance(item,'yard-'+(pilot.legalId || pilot.id)+'-'+order.id)?.outfitId??item.id,order.mountId);
    const price=hangar.testMode ? 0 : item.price;
    if(hangar.testMode && !fit){
      (a.items??=[]).push(purchaseInstance(boughtInstance(item,'yard-'+(pilot.legalId || pilot.id)+'-'+order.id),0));
      options.accepted?.();
      return receipt(item.name+' placed in stored equipment for 0 cr.');
    }
    if(!fit) return receipt('This component cannot replace a compatible installed mount.');
    if(a.credits<price) return receipt('Insufficient credits for this component.');
    const instance=purchaseInstance(boughtInstance(item,'yard-'+(pilot.legalId || pilot.id)+'-'+order.id),price);
    const kept=keptAmmo(pilot,fit);
    const before=resolvePilotLoadout(pilot),landed=instance&&landedMount(before,fit,instance.outfitId),found=landed&&factoryWeaponAt(a,before,landed.mount);
    if(found){
      const probe={...a,items:[...(a.items??[]),instance,factoryItem(pilot,before,found,landed.mount,false)],hardwareMounts:{...(a.hardwareMounts??{}),[landed.mount]:{itemId:instance.id,mount:landed.mount}}};
      const over=lockerOverflow(pilot,probe,fit);
      if(over>1e-6){
        options.refused?.({code:'locker',kg:over,part:found.outfit.name,mountId:landed.mount});
        return receipt('The ship locker is full. Free '+Number(over.toFixed(1))+' kg before fitting over the factory '+found.outfit.name+', which moves to the locker.');
      }
    }
    const outgoing=landed&&a.hardwareMounts?.[landed.mount],old=outgoing&&a.items?.find(i=>i.id===outgoing.itemId);
    if(old){
      const probe={...a,items:[...(a.items??[]),instance],hardwareMounts:{...a.hardwareMounts,[landed.mount]:{itemId:instance.id,mount:landed.mount}}};
      const refusal=displacedBoundRefusal(pilot,probe,fit,old,false,'Sell or store something first.');
      if(refusal){
        options.refused?.({code:'locker',kg:lockerOverflow(pilot,probe,fit),part:old.name,mountId:landed.mount});
        return receipt(refusal);
      }
    }
    if(instance && bindHardware(pilot,before,fit,instance)){
      (a.items??=[]).push(instance);
      if(found)factoryItem(pilot,before,found,landed.mount,true);
      if(a.activeRetrofit)
        a.activeRetrofit={...a.activeRetrofit,fitId:fit.id,revision:a.activeRetrofit.revision+1,
          ...(order.mountId===a.activeRetrofit.mountId&&{itemId:instance.id})};
    }
    assignFit(pilot,fit,kept);a.credits-=price;
    if(!hangar.testMode)spendLimited(hangar,world,'outfits',item.id);
    options.accepted?.();
    return receipt(item.name+' installed for '+price+' cr.');
  }
  const fleet=a.parkedShips || [];
  if(order.action==='switchHull') {
    const parked=fleet.find(ship=>ship.id===order.shipId && ship.portId===pilot.portId);
    const boarded=boardShip(pilot,parked);
    if(boarded.refusal)return receipt(boarded.refusal);
    a.parkedShips=[...a.parkedShips,boarded.previous];
    return receipt(boarded.fit.hull.name+' is now your active ship.');
  }
  const sale=order.variantId===undefined?saleFor(order.hullId,hangar.testMode):
    factionShips.find(s=>s.variantId===order.variantId && s.hullId===order.hullId);
  if(!sale || (hangar.testMode && sale.variantId))return receipt('This ship is unavailable at this dealer.');
  const navalEra=sale.naval&&navalDealerEra(pilot.portId,worldGraph(world)??{year:world?.campaignYear,flags:world?.encounterFlags});
  if(!hangar.testMode && !eligibleSale(pilot,sale,hangar,navalEra))
    return receipt(navalSaleReason(pilot,sale,navalEra)||variantReason(pilot,sale,hangar)||'This hull requires a participating licensed dealer.');
  const fit=describePilotFit(pilot,sale.loadoutId);
  function deliver(target){
    if(hangar.testMode)return;
    if(sale.variantId){
      const {items,mounts}=variantHardware(pilot,sale,order.id);
      (a.items??=[]).push(...items);
      target.hardwareMounts=mounts;
      for(const part of sale.components)spendLimited(hangar,world,'outfits',part.id);
    }
    spendLimited(hangar,world,'hulls',order.hullId);
  }
  if(order.action==='buyFleetHull') {
    const price=hangar.testMode ? 0 : exchangePrice(pilot,sale);
    if(a.credits<price) return receipt('Insufficient credits for a new ship.');
    const parked=parkNewShip(pilot,fit,{id:'yard-'+order.id});a.credits-=price;
    deliver(parked);
    return receipt(sale.name+' purchased and parked at this berth.');
  }
  const price=hangar.testMode ? 0 : tradeQuote(pilot,sale);
  if(sale.hullId===pilot.hullId || a.credits<price || occupiedHold(a)>fit.hull.cargoCrates)
    return receipt('Trade declined. Check cargo capacity and funds.');
  if(a.activeRetrofit?.itemId||Object.values(a.hardwareMounts??{}).some(binding=>isRetrofitMountId(binding.mount)))
    return receipt('Return the retrofit weapon to inventory before trading away this ship.');
  // A traded-in hull takes nothing with it: fitted outfits and the auxiliary go loose into the ship locker, even past its capacity (owner 2026-12-03:
  // allow, but warn). An over-full locker only refuses new items until the pilot fits, sells or stores some.
  const overKg=tradeLockerOverKg(pilot,sale);
  assignFit(pilot,fit);delete pilot.hullScars;delete a.hardwareMounts;delete a.activeRetrofit;delete a.installedItemId;
  delete a.activeShipProvenance;
  a.activeShipId=(a.activeShipId??'ship-'+(pilot.legalId||pilot.id))+'-exchange-'+order.id;
  a.activeShipGeneration=(a.activeShipGeneration??0)+1;a.credits-=price;
  deliver(a);
  return receipt('Traded in your hull for '+sale.name+' and paid '+price+' cr. Your fitted outfits are in the ship locker.'+
    (overKg>1e-6?' The locker is '+lockerKg(overKg)+' kg over capacity: move items to Bonded Storage to make space.':''));
}

