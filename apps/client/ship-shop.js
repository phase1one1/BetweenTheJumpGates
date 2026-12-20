import {describePilotFit,yardShipSales,testShipSales} from '../../packages/sim/flight-content.mjs';
import {eligibleSale,licenseLevel,variantReason} from '../../packages/sim/faction-duty.mjs';
import {factionShips,kitDiscountPercent} from '../../packages/sim/faction-ships.mjs';
import {standingOf} from '../../packages/sim/faction-standing.mjs';
import {navalDealer,navalLicenceLabel,navalLicenceLevel,navalOfferPath,navalSaleReason} from '../../packages/sim/naval-commissions.mjs';
import {commercialRates} from '../../packages/sim/commercial-rates.mjs';
import {pilotTrainingLevel} from '../../packages/sim/pilot-training.mjs';
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import {hireQuote,MAX_HIRES} from '../../packages/sim/hired-crew.mjs';
import {stocked,tradeQuote,tradeCredit,tradeLockerOverKg,lockerKg} from '../../packages/sim/ship-shop.mjs';
import {describeWeapon} from '../../packages/sim/catalog-presentation.mjs';
import {rangerQualified,rangerCommissionPort} from '../../packages/sim/white-star.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {hullOffer,signedPoints,supplierStanding} from './vendor-terms.mjs';
import './shipyard.css';

const modelImages=import.meta.glob('./shipyard-art/*.webp',{eager:true,query:'?url',import:'default'});

function element(parent,tag,content,style) {
  const node=document.createElement(tag);
  if(content!==undefined) node.textContent=content;
  if(style)node.className=style;
  parent.append(node);
  return node;
}

function showModel(parent,hullId,name,selected=false) {
  const source=modelImages['./shipyard-art/'+hullId+'.webp'];
  if(!source)return;
  const view=element(parent,'div',undefined,'shipyard-model');
  const image=element(view,'img');
  image.src=source;
  image.alt=selected ? name+' exterior' : '';
  image.width=720;
  image.height=400;
}

function appendRows(parent,rows,style) {
  const list=element(parent,'dl',undefined,style);
  for(const [label,value] of rows) {
    const row=element(list,'div');
    element(row,'dt',label);
    element(row,'dd',value);
  }
}

function hullStandingLine(difference){
  return 'Standing · '+Math.abs(difference)+' cr hull '+(difference<0?'discount':'surcharge');
}

export function showMounts(parent,fit){
  const rows=fit.hull.mounts.map(mount=>{
    const trigger=fit.fit.find(slot=>slot.mount===mount.id)?.trigger;
    const installed=fit.installed.find(item=>item.mountId===mount.id);
    if(mount.offset)return ['Weapon mount · '+mount.id.replaceAll('-',' '),(trigger?'trigger '+trigger+' · ':'')+(installed?.name ? 'Fitted · '+installed.name : 'Empty')];
    return ['Mount · '+mount.id.replaceAll('-',' '),
      mount.socket+' · size '+mount.size+' · '+(installed?.name ? 'Fitted · '+installed.name : 'Empty')];
  });
  rows.push(['Auxiliary interface','1 component']);
  appendRows(parent,rows,'shipyard-stats');
}

export function shipShopDesk(desk,pilot,svc,section,send,selection={},warrantControl=()=>{},commercialTerms,fleetDelivery=[]) {
  const account=pilot.account;
  const active=describePilotFit(pilot);
  function order(parent,label,fields,reason) {
    const button=element(parent,'button',label);
    button.type='button';
    button.disabled=Boolean(reason);
    if(reason) button.title=reason;
    warrantControl(button);
    button.onclick=()=>send(fields);
    return button;
  }
  if(!stocked(svc,section)){element(desk,'p','This service is unavailable here.');return;}

  const catalog=element(desk,'section',undefined,'shipyard-catalog');
  const status=element(catalog,'div',undefined,'shipyard-status');
  element(status,'span','Active ship · '+active.hull.name);
  if(!svc.testMode)element(status,'span','Hired crews · '+(account.hires?.length??0)+' / '+MAX_HIRES);
  if(!svc.testMode && (pilot.portId===rangerCommissionPort || rangerQualified(account)) && !account.rangerCommissionClaimed){
    const offer=element(catalog,'section',undefined,'ranger-commission');
    showModel(offer,'white-star','White Star',true);
    const command=element(offer,'div');
    element(command,'h4','Ranger command commission');
    if(!rangerQualified(account))element(command,'p','Complete What peace costs with an accountable settlement to earn a Ranger command commission. Your qualifying debrief unlocks the White Star at Minbar.');
    else if(pilot.portId!==rangerCommissionPort)element(command,'p','Your White Star is ready. Dock at Minbar and open the Shipyard to accept command.');
    else {
      element(command,'p','The Rangers have assigned you a White Star with a neutron beam and four fusion guns. Accept command to park it here at no charge. Your current ship stays with you.');
      order(command,'Accept White Star command',{action:'claimRangerCommission'});
    }
  }
  const occupied=occupiedHold(account);
  function licenseReason(sale){
    if(svc.testMode)return '';
    if(sale.naval)return navalSaleReason(pilot,sale,commercialTerms?.navalEra);
    if(eligibleSale(pilot,sale,svc))return '';
    const reason=variantReason(pilot,sale,svc);
    if(reason)return reason;
    if(sale.minPilotLevel && pilotTrainingLevel(account.training?.xp??0)<sale.minPilotLevel)return 'Requires pilot level '+sale.minPilotLevel+'.';
    if(sale.permit==='haven')return 'Requires the technomage haven authorization.';
    if(sale.permit)return 'Requires the '+sale.permit+' compact.';
    return 'Requires '+(sale.level>=4?'an advanced':'a basic')+' hull license from this faction. Earn it through the story and arc rewards listed in Missions.';
  }
  const sales=(svc.testMode ? testShipSales.map(sale=>({...sale,price:0})) : [...yardShipSales,...factionShips].filter(sale=>!sale.commissionOnly && (!sale.vendor || sale.naval || pilot.portId===sale.vendor+'-port') && (!sale.ports || sale.ports.includes(pilot.portId)) && stocked(svc,section,sale.hullId)))
    .sort((a,b)=>a.price-b.price || a.name.localeCompare(b.name));
  const offers=sales.map(sale=>({sale,
    hull:svc.testMode?{quote:0}:hullOffer(pilot,sale),
    hire:sale.variantId||sale.naval?null:hireQuote(pilot,svc,sale.hullId,commercialTerms),
  }));
  if(commercialTerms&&!svc.testMode){
    const hire=offers.find(offer=>offer.hire&&!offer.hire.reason)?.hire ?? offers.find(offer=>offer.hire)?.hire;
    const summary=['Crew supplier · '+supplierStanding(commercialTerms)];
    if(hire){
      if(hire.reason)summary.push(hire.reason);
      else {
        const {service}=commercialRates(commercialTerms.points);
        if(service)summary.push('Crew rates '+signedPoints(-service)+'% before rounding');
        if(hire.captainTier==='veteran')summary.push('Veteran crews');
        if(hire.due===0)summary.push('First duty period sponsored · 0 cr to hire');
      }
    }
    element(catalog,'small',summary.join(' · '));
  }
  const limit=fit=>occupied>fit.hull.cargoCrates ? 'Your cargo exceeds this hull’s '+fit.hull.cargoCrates+'-unit hold.' : '';
  const funds=cost=>account.credits<cost ? 'You need '+(cost-account.credits)+' cr more.' : '';
  if(sales.length){
    const selector=element(catalog,'label',undefined,'shipyard-picker');
    element(selector,'span','Ships for sale');
    const menu=element(selector,'select');
    menu.setAttribute('aria-label','Ships for sale');
    const cards=element(catalog,'div',undefined,'shipyard-grid');
    const details=element(catalog,'section',undefined,'shipyard-selection');
    details.setAttribute('aria-label','Selected ship');
    const buttons=offers.map(({sale,hull},index)=>{
      menu.add(new Option(sale.name,String(index)));
      const card=element(cards,'button');
      card.type='button';
      card.setAttribute('aria-label','Inspect '+sale.name);
      card.dataset.hull=sale.hullId;
      showModel(card,sale.hullId,sale.name);
      element(card,'strong',sale.name);
      element(card,'small',hull.quote+' cr');
      if(hull.standingDifference)element(card,'small',hullStandingLine(hull.standingDifference));
      const reason=licenseReason(sale);
      if(sale.variantId){
        card.dataset.variant=sale.variantId;
        element(card,'small',(reason?'Locked · ':'')+sale.factionName+' +'+sale.minStanding,'shipyard-constraint');
        if(reason)card.title=reason;
      }else if(sale.naval&&!svc.testMode){
        element(card,'small',(reason?'Locked · ':'')+'Naval order · +'+sale.minStanding,'shipyard-constraint');
        if(reason)card.title=reason;
      }else if(reason)element(card,'small',reason,'shipyard-constraint');
      card.onclick=()=>select(index);
      return card;
    });
    function select(index) {
      const offer=offers[index];
      if(!offer)return;
      const {sale,hull:{quote,standingDifference,upgradeSavings},hire}=offer;
      const fit=describePilotFit(pilot,sale.loadoutId);
      selection.hullId=sale.hullId;
      selection.variantId=sale.variantId;
      const choice={hullId:sale.hullId,...(sale.variantId&&{variantId:sale.variantId})};
      menu.value=String(index);
      buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(index===i)));
      details.dataset.hull=sale.hullId;
      details.replaceChildren();
      const preview=element(details,'div',undefined,'shipyard-preview');
      element(preview,'h4',sale.name);
      if(sale.variantId){
        element(preview,'p',sale.factionName+' standing +'+sale.minStanding+' required · You have '+signedPoints(standingOf(account,sale.faction))+(sale.faction==='ranger'?' · Ranger commission required':''));
        element(preview,'p','Fitted at '+kitDiscountPercent+'% off · '+sale.components.map(item=>item.name).join(' and ')+' ('+sale.gearPrice+' cr included).');
      }
      if(sale.naval&&!svc.testMode){
        const dealer=navalDealer(pilot.portId),held=navalLicenceLevel(account,sale.vendor)>=sale.level;
        element(preview,'p',dealer.name+' standing '+signedPoints(standingOf(account,sale.faction))+' / +'+sale.minStanding+' required.');
        element(preview,'p',navalLicenceLabel(sale)+' · '+(held?'Held':'Required'));
        const path=navalOfferPath(sale,account);
        if(path)element(preview,'p',path,'shipyard-constraint');
        if(commercialTerms?.navalEra?.issue)element(preview,'p',commercialTerms.navalEra.issue,'shipyard-constraint');
      }
      const checkout=element(preview,'div',undefined,'shipyard-checkout');
      if(standingDifference)element(preview,'small',hullStandingLine(standingDifference));
      if(upgradeSavings)element(preview,'small','Flyer upgrade · '+upgradeSavings+' cr discount');
      const buyReason=licenseReason(sale) || funds(quote);
      const purchase=order(checkout,'Buy and park · '+quote+' cr',{action:'buyFleetHull',...choice},buyReason);
      if(!buyReason) purchase.title='Keep your active ship. Park this purchase here.';
      const tradePrice=sale.hullId===pilot.hullId ? null : svc.testMode ? 0 : tradeQuote(pilot,sale);
      const tradeReason=tradePrice===null ? '' : licenseReason(sale) || limit(fit) || funds(tradePrice);
      if(tradePrice!==null)order(checkout,'Trade in '+active.hull.name+' · pay '+tradePrice+' cr',
        {action:'tradeHull',...choice},tradeReason);
      if(hire){
        order(checkout,'Hire · '+hire.due+' cr now · '+hire.rate+' cr/duty day renewal',{action:'hireHull',hullId:sale.hullId,quoteDue:hire.due,quoteRate:hire.rate,quoteCaptainTier:hire.captainTier},hire.reason);
        element(preview,'p',(hire.captainTier==='veteran'?'Veteran':'Standard')+' crew and ship · '+hire.capacity+' hold units. '+(hire.due===0?'First duty day sponsored.':'Prepay one duty day.')+' A day ends at the first completed jump, landing or 15 minutes of active flight. If consumed at dock, it renews at launch. Hail to stop renewal and sell remaining cargo.');
        if(hire.reason)element(preview,'p',hire.reason,'shipyard-constraint');
        else if(account.credits-hire.due<hire.rate)
          element(preview,'p','You’ll have '+(account.credits-hire.due)+' cr left, less than the next crew payment.','shipyard-constraint');
      }
      if(tradePrice!==null&&!svc.testMode){
        const condition=pilot.maxHull>0?Math.round(Math.max(0,Math.min(1,pilot.hull/pilot.maxHull))*100):0;
        element(preview,'p','Trade-in credit for your '+active.hull.name+' · '+tradeCredit(pilot)+' cr ('+condition+'% hull). Your fitted outfits move to the ship locker.','shipyard-trade-note');
        const overKg=tradeLockerOverKg(pilot,sale);
        if(overKg>1e-6)element(preview,'p','Not enough locker space: your fitted outfits will put the ship locker '+lockerKg(overKg)+' kg over capacity. Make space first by moving items to Bonded Storage.','shipyard-constraint shipyard-trade-warning');
      }
      showModel(preview,sale.hullId,sale.name,true);
      if(fit.description&&!sale.variantId)element(preview,'p',fit.description);
      if(sale.vendor && !sale.naval && !svc.testMode)element(preview,'p',(sale.level>=4?'Advanced':'Basic')+' faction hull license · '+(licenseLevel(account,sale.vendor)>=sale.level?'Held':'Not yet earned')+'. Purchases also require this dealer and the displayed credits.','shipyard-constraint');
      if(sale.minPilotLevel && !svc.testMode)element(preview,'p','Pilot level '+sale.minPilotLevel+' · '+(pilotTrainingLevel(account.training?.xp??0)>=sale.minPilotLevel?'Met':'Not yet reached')+'.','shipyard-constraint');
      const specs=element(details,'div',undefined,'shipyard-specification');
      element(specs,'h5','Ready-to-fly fit');
      appendRows(specs,[
        ['Drive speed rating',Math.round(fit.drive.driveSupportedSpeedMps)+' m/s'],
        ['Hull integrity',String(fit.hull.hull)],
        ['Armor',String(fit.armor)],
        ['Shield',String(fit.shield)],
        ['Peak shield recharge',Number(fit.recharge.toFixed(1))+' HP/s'],
        ['Reactor output',fit.drive.reactorAvailableW/1e6+' MW'],
        ['Fitting mass',fit.massKg.toLocaleString('en-US')+' / '+fit.hull.outfitMassKg.toLocaleString('en-US')+' kg'],
        ['Cargo hold',fit.hull.cargoCrates+' units'],
        ['Loaded mass',Math.round(fit.drive.loadedMassKg).toLocaleString('en-US')+' kg'],
        ['Hull class',fit.hull.shipClass],
        ['Weapon mounts',fit.hull.mounts.filter(m=>m.offset).length-fit.weaponGroups.primary.length-fit.weaponGroups.secondary.length+' free · '+(fit.weaponGroups.primary.length+fit.weaponGroups.secondary.length)+' fitted'],
      ],'shipyard-stats');
      element(specs,'h5','Mount points');
      showMounts(specs,fit);
      for(const weapon of Object.values(fit.weaponGroups).flat()){
        const info=element(specs,'details');
        element(info,'summary',weapon.mountId+' · '+weapon.name+' · weapon stats');
        appendRows(info,describeWeapon(weapon).stats.map(({label,value})=>[label,value]),'shipyard-stats');
      }
      const actions=element(details,'div',undefined,'shipyard-actions');
      const parkedDeal=element(actions,'section',undefined,'shipyard-deal');
      element(parkedDeal,'h5','Keep your active ship');
      element(parkedDeal,'p','The purchase stays parked at this berth.');
      if(buyReason)element(parkedDeal,'p',buyReason,'shipyard-constraint');
      if(tradePrice!==null) {
        const savings=quote-tradePrice;
        const trade=element(actions,'section',undefined,'shipyard-deal');
        element(trade,'h5','Trade your active ship');
        appendRows(trade,[['Purchase price',quote+' cr'],['Trade savings',(savings ? '−'+savings : 0)+' cr'],
          ['Due now',tradePrice+' cr']],'shipyard-stats');
        if(tradeReason)element(trade,'p',tradeReason,'shipyard-constraint');
      }
    }
    menu.onchange=()=>select(menu.selectedIndex);
    select(Math.max(0,sales.findIndex(sale=>sale.hullId===selection.hullId&&sale.variantId===selection.variantId)));
  } else {
    element(catalog,'p','No hulls are available for this pilot at this dealer.');
  }

  const fleet=account.parkedShips || [];
  if(!fleet.length)return;
  const dock=element(catalog,'section',undefined,'shipyard-fleet');
  element(dock,'h4','Parked fleet');
  for(const ship of fleet) {
    const parked=describePilotFit(pilot,ship.loadoutId);
    const card=element(dock,'div',undefined,'shipyard-parked');
    if(!parked){element(card,'strong','Unavailable ship · '+(ship.loadoutId??'unknown'));element(card,'small','Parked at '+(portById.get(ship.portId)?.name??ship.portId));continue;}
    showModel(card,parked.hullId,parked.hull.name);
    const info=element(card,'div');
    const name=factionShips.find(s=>s.loadoutId===ship.loadoutId)?.name??parked.hull.name;
    element(info,'strong',name);
    const atBerth=ship.portId===pilot.portId;
    // Name the port, not its id: a ship is boarded only where it is parked (owner 2026-11-29 saw "station" and no Board button).
    const quote=fleetDelivery.find(row=>row.shipId===ship.id);
    element(info,'small',(atBerth?'At this berth':'Parked at '+(quote?.berthName??portById.get(ship.portId)?.name ?? ship.portId))+' · '+(Number.isFinite(ship.hull)?Math.round(ship.hull):'?')+' / '+parked.hull.hull+' hull');
    if(atBerth) {
      const reason=limit(parked);
      order(info,'Board '+name,{action:'switchHull',shipId:ship.id},reason);
      if(reason)element(info,'p',reason,'shipyard-constraint');
    } else if(quote && !quote.reason) {
      element(info,'small',quote.jumps+' '+(quote.jumps===1?'jump':'jumps')+' · '+quote.price+' cr');
      order(info,'Deliver here · '+quote.price+' cr',{action:'deliverFleetShip',shipId:ship.id,sourcePortId:quote.sourcePortId,destinationPortId:quote.destinationPortId,jumps:quote.jumps,price:quote.price},account.credits<quote.price?'Insufficient credits.':undefined);
    } else {
      element(info,'small',quote?.reason??'Delivery unavailable');
    }
  }
}
