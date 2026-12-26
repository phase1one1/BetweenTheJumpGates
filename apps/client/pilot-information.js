import {combatRecord} from '../../packages/sim/pilot-record.mjs';
import {describeLoadout,flightLoadouts} from '../../packages/sim/flight-content.mjs';
import {driveCapability,poweredShieldRecharge} from '../../packages/sim/outfit-performance.mjs';
import {lootStat} from '../../packages/sim/loot-items.mjs';
import {factionVendors} from '../../packages/sim/faction-catalog.mjs';
import {licenseLevel} from '../../packages/sim/faction-duty.mjs';
import {standingGuide} from '../../packages/sim/faction-benefits.mjs';
import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {warrantFine,portById} from '../../packages/sim/port-services.mjs';
import {inventoryDisplayName} from '../../packages/sim/catalog-presentation.mjs';
import {rarityLabel} from './rarity-label.mjs';
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import {rescueLoadStatus} from '../../packages/sim/encounter-memory.mjs';
import goods from '../../content/systems/commodities.json' with {type:'json'};
import {inspectForPilot,inventoryArtwork} from './loot-desk.js';
import {itemMass,storageStatus} from '../../packages/sim/outfit-storage.mjs';
import {canJettisonStoredItem} from '../../packages/sim/property-protection.mjs';
import {showLoadoutMap} from './loadout-map.js';
import {mergeContacts,contactRows,contactDetail,contactsSection,opportunityAction} from './contacts-list.mjs';
import {rememberAccess,forgetAccess,accessSection} from './access-list.mjs';
import {rememberPsi,forgetPsi,psiSection,roadSection} from './psi-gauge.mjs';
import {compactPanel} from './compact-panel.mjs';
import {permitNames} from '../../packages/sim/compact-summary.mjs';
import {createTrainingEditor,renderTraining,pilotTrainingUiKey,trainingRestriction} from './pilot-training-ui.mjs';
import './pilot-information.css';

const format=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
function add(parent,tag,text){
  const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
}
function lines(parent,title,rows,detail){
  const section=add(parent,'section','');add(section,'h3',title);
  if(detail)add(section,'p',detail);
  const dl=add(section,'dl','');
  for(const [key,value] of rows){add(dl,'dt',key);add(dl,'dd',value);}
}
// Contacts who remember you (P2). Standing is always text: name, home berth, "Trust: <band>", "Owes you" or "You owe".
function contactsList(parent,view,selection,location){
  const section=contactsSection(view),block=add(parent,'section','');block.className='pilot-contacts';add(block,'h3','Contacts');
  if(section.empty)add(block,'p',section.empty);
  else{
    if(section.summary)add(block,'p',section.summary);
    const list=add(block,'dl','');list.setAttribute('aria-label','Contacts');
    for(const row of contactRows(view)){
      add(list,'dt',row.name);
      const detail=add(list,'dd',contactDetail(row));
      if(!row.opportunities.length)continue;
      const opportunities=add(detail,'ul','');opportunities.className='pilot-contact-opportunities';
      for(const offer of row.opportunities){
        const item=add(opportunities,'li','');
        add(item,'strong',offer.label);
        add(item,'p',[offer.status,offer.destination,offer.reason].filter(Boolean).join(' · '));
        const action=opportunityAction(offer,location);
        const handler=action==='apply'?selection.applyEndorsement:action==='outfitter'?selection.openContactOutfitter:action==='venue'?selection.openContactVenue:
          action==='plot'?()=>selection.plotCourse?.({systemId:offer.systemId,siteId:offer.portId}):undefined;
        if(!handler)continue;
        const button=add(item,'button',action==='apply'?'Apply for licence':action==='outfitter'?'Open Outfitter':action==='venue'?'Visit social area':'Plot course');
        button.type='button';button.onclick=()=>handler(offer.id);
      }
    }
  }
}
// Station access zones (P3). Every zone states its status in words: Granted, Not yet granted, Locked: needs ..., Closed: reason.
function accessList(parent,view){
  const section=accessSection(view),block=add(parent,'section','');block.className='pilot-access';add(block,'h3','Station access');
  if(section.empty){add(block,'p',section.empty);return;}
  for(const station of section.stations){
    add(block,'h4',station.title);
    const list=add(block,'dl','');list.setAttribute('aria-label','Station access at '+station.title);
    for(const [zone,detail] of station.rows){add(list,'dt',zone);add(list,'dd',detail);}
  }
}
// Psi Corps heat (P6). The gauge is always text: tier name, a coarse heat band, what raised it, hiding, and any docking denial.
function psiList(parent,view){
  const section=psiSection(view),block=add(parent,'section','');block.className='pilot-psi';add(block,'h3','Psi Corps attention');
  if(section.empty){add(block,'p',section.empty);return;}
  const meter=add(block,'p',section.gauge);meter.setAttribute('role','status');
  const list=add(block,'dl','');list.setAttribute('aria-label','Psi Corps attention');
  for(const [name,detail] of section.rows){add(list,'dt',name);add(list,'dd',detail);}
  const road=roadSection(view);
  if(!road)return;
  add(block,'h4',road.title);add(block,'p',road.intro);
  const help=add(block,'dl','');help.setAttribute('aria-label',road.title);
  for(const [name,detail] of road.rows){add(help,'dt',name);add(help,'dd',detail);}
}
function duty(state,pilot,parent,selection){
  const a=pilot.account,record=combatRecord(a),fine=warrantFine(a,state.systemId);
  const remaining=record.nextAt-record.kills;
  lines(parent,'Combat record',[
    ['Combat rank',record.rank],['Hostile ships destroyed',record.kills],['Non-hostile ships destroyed',record.civilianKills??0],
    ['Next rank',record.nextRank?record.nextRank+' · '+remaining+' more '+(remaining===1?'kill':'kills'):'Highest rank attained'],
    ['Player duels',record.duelWins+' won · '+record.duelLosses+' lost'],
  ]);
  const law=[[state.systemName,fine?'Local warrant · '+fine+' cr fine':state.law?.heat?'Under scrutiny · heat '+state.law.heat:'Clear']];
  for(const [id] of Object.entries(a.localHeat??{})){
    const debt=warrantFine(a,id);
    if(id!==state.systemId && debt)law.push([systemNames[id]??id,'Outstanding warrant · '+debt+' cr']);
  }
  for(const [id,count] of Object.entries(a.combatRecord?.localService??{})){
    law.push([(systemNames[id]??id)+' commendations',String(count)]);
  }
  lines(parent,'Legal status',law);
  const affiliation=a.patrons?.compact;
  lines(parent,'Affiliations',[
    ['Signed compact',affiliation?permitNames[affiliation]??affiliation:'None'],
    ['Freight Guild commendations',String(a.freightRescues??0)+' for freighter rescues'],
  ]);
  compactPanel(parent,state.missionSystem?.compact,{plot:selection.plotCourse});
  if(a.rescueReport)add(parent,'p',a.rescueReport.ship+' · '+a.rescueReport.line);
  const transit=a.encounterTransit;
  if(a.encounterHistory?.length||transit){
    const summary=transit?rescueLoadStatus(transit)+'. Dock at '+transit.destination.name+' or '+transit.alternate.name+' to deliver.':
      'No rescue transport aboard.';
    lines(parent,'Recent encounters',(a.encounterHistory??[]).map(row=>[systemNames[row.systemId]??row.systemId,row.text]),
      'Faction numbers show standing changes. '+summary);
  }
  if(state.missionSystem||selection?.contacts?.list?.length)contactsList(parent,selection?.contacts,selection,{systemId:state.systemId,portId:pilot.portId,docked:pilot.docked});
  if(state.missionSystem||selection?.access?.stations?.length)accessList(parent,selection?.access);
  if(state.missionSystem||selection?.psi)psiList(parent,selection?.psi);
  const relationships={earth:'Earth Alliance',centauri:'Centauri Republic',narn:'Narn Regime',minbari:'Minbari',drazi:'Drazi Freehold',civilian:'Civilian communities',telepaths:'Telepath contacts',ranger:'Rangers',rangers:'Rangers',dockworkers:'Dockworkers',vorlon:'Vorlon contacts',shadow:'Shadow contacts'};
  const standings=Object.entries(a.missionStanding || {});
  if(state.missionSystem)lines(parent,'Mission relationships',standings.length?standings.map(([id,value])=>[
    relationships[id] || id.replaceAll('_',' '),[(value>0?'+':'')+value+' standing',standingGuide(id,value)].filter(Boolean).join(' · ')]):[['Contacts','No relationship changes recorded yet']]);
  if(state.missionSystem&&standings.length)lines(parent,'What standing changes',[
    ['+100 · Honored','Choose a Unique at the faction dealer once per faction.'],
    ['+90 · Distinguished','One sponsored first duty per day across all eligible shipyards. Renewal charges apply.'],
    ['+75 · Ally','Veteran hires and gate escorts where available.'],
    ['+40 · Trusted','The faction’s own ship and its basic hull licence. Hail patrols for help. Visited markets can report shortages. Wartime rivals may open fire.'],
    ['+15 · Friendly','A faction outfit goes on sale. Check known systems on the star chart for patrol reports.'],
    ['−10 · Hunted','Hired hunters may come after you in open space. Pay them, fight, or reach a gate or a port.'],
    ['−15 · Suspicious','Patrols may follow you.'],
    ['−30 · Hostile','Expect interception and larger hunting flights. Local crews refuse new assignments.'],
    ['−60 · Enemy','Longer pursuit. The faction sends a cruiser and fighters after you. Hail the port from anywhere in its system for a one-use clearance.'],
    ['−90 · Public enemy','The faction sends a fleet after you, and you can’t buy it off. Hunters never come to Babylon 5.'],
    ['Shipyards','Alien hull prices change by 0.5% per point, up to 10%. Licenses still apply.'],
    ['Civilian repairs','Babylon 5, New Harbor and Vega Drillworks offer union rates.'],
    ...(standings.some(([,value])=>value<0)?[['Recovery','Complete a local survey or relief convoy for Babylon 5 Security to restore up to 10 points with your lowest eligible faction.']]:[])
  ]);
  if(state.missionSystem&&Object.keys(a.factionHonors??{}).length)
    lines(parent,'Faction honors',Object.keys(a.factionHonors).map(id=>[relationships[id]??id,'Unique claimed']));
  if(state.missionSystem){
    const permits=Object.entries(factionVendors).map(([vendor,entry])=>[entry.faction,licenseLevel(a,vendor)]).filter(([,level])=>level>=2);
    lines(parent,'Hull licenses',permits.length?permits.map(([name,level])=>[name,level>=4?'Advanced license · includes basic hulls':'Basic license']):[['No licenses yet','Story and faction arc rewards, or +40 standing, can grant hull access.']]);
  }
}
function ship(state,pilot,parent,selection){
  const fit=describeLoadout(pilot.loadoutId,pilot.training?.ranks);if(!fit)return;
  const stock=flightLoadouts.find(f=>f.hullId===fit.hullId);
  showLoadoutMap(parent,fit,pilot,selection);
  if(!stock)return;
  const section=add(parent,'section','');section.className='pilot-performance';
  add(section,'h3','Ship performance');add(section,'p','Compared with '+stock.name+' at your current power allocation.');
  const table=add(section,'table',''),head=table.createTHead().insertRow();
  for(const col of ['Stat','Standard','Fitted','Change'])add(head,'th',col).scope='col';
  const body=table.createTBody();
  const basePilot={...pilot,account:{}},power=pilot.allocation;
  const baseDrive=driveCapability(power,stock.drive),drive=driveCapability(power,fit.drive);
  const values=[
    ['Top speed','m/s',baseDrive.speedLimit,drive.speedLimit*(1+lootStat(pilot,'drive-speed'))],
    ...[['Yaw','yawLimit'],['Pitch','pitchLimit'],['Roll','rollLimit']].map(([axis,key])=>
      [axis+' rate','°/s',baseDrive[key]*180/Math.PI,drive[key]*180/Math.PI]),
    ['Acceleration','m/s²',baseDrive.ratedAcceleration,drive.ratedAcceleration],
    ['Shields','HP',stock.shield,fit.shield],['Shield recharge','HP/s',poweredShieldRecharge(stock,basePilot),poweredShieldRecharge(fit,pilot)],
    ['Armor','HP',stock.armor,fit.armor],['Reactor','MW',stock.drive.reactorAvailableW/1e6,fit.drive.reactorAvailableW/1e6],
    ['Capacitor recharge','/s',5+15*baseDrive.weaponPower,(5+15*drive.weaponPower)*(1+lootStat(pilot,'capacitor'))],
    ['Boarding bonus','pts',stock.marineBonusPoints,fit.marineBonusPoints+lootStat(pilot,'plunder-chance')*100],
    ['Scanner reach','hops',stock.scanHops,fit.scanHops],['Jump reach','hops',stock.jumpHops,fit.jumpHops],
    ['Fitted mass','kg',stock.massKg,fit.massKg],
    ['Fitting limit','kg',stock.hull.outfitMassKg,fit.hull.outfitMassKg],
    ['Cargo capacity','crates',stock.hull.cargoCrates,fit.hull.cargoCrates],
  ];
  for(const slot of ['primary','secondary']){
    const label=slot==='primary'?'Primary':'Secondary';
    // An unfitted stock hardpoint leaves fit[slot] undefined; show zero so the loss is visible.
    values.push([label+' damage','HP',stock[slot]?.damage,fit[slot]?fit[slot].damage*(1+lootStat(pilot,'focus')):0],
      [label+' range','m',stock[slot]?.range,fit[slot]?.range??0],
      [label+' energy / shot','',stock[slot]?.energyCost,fit[slot]?fit[slot].energyCost*(1-lootStat(pilot,'regulator')):0]);
  }
  for(const [label,unit,before,after] of values){
    if(!Number.isFinite(before)||!Number.isFinite(after))continue;
    const row=body.insertRow();add(row,'th',label+(unit?' ('+unit+')':'')).scope='row';
    add(row,'td',format.format(before));add(row,'td',format.format(after));
    const diff=Math.round((after-before)*100)/100;add(row,'td',diff?(diff>0?'+':'')+format.format(diff):'—');
  }
}
function inventory(state,pilot,parent,selection,fitting){
  selection.fitting=fitting;
  const a=pilot.account,cargo=[];
  if(a.crates)cargo.push(['Seal crates',a.crates]);
  if(a.ore)cargo.push(['Ore crates',a.ore]);
  for(const [id,count] of Object.entries(a.commodityCargo??{}))if(count && id!=='pressure-seals')cargo.push([goods.goods[id]?.name??id,count]);
  if(a.missionCargo)cargo.push([a.missionCargo.name || 'Mission shipment',a.missionCargo.quantity>0?a.missionCargo.quantity+' reserved hold units':'Carried aboard, no hold space']);
  lines(parent,'Cargo hold',[['Capacity used',occupiedHold(a)+' / '+pilot.cargoCapacity],...(cargo.length?cargo:[['Cargo','Hold empty']])]);
  const ordinary=[{id:'pressure-seals',name:'Seal crates',quantity:a.crates},{id:'ore',name:'Ore crates',quantity:a.ore},...Object.entries(a.commodityCargo??{}).filter(([id])=>id!=='pressure-seals'&&goods.goods[id]).map(([id,quantity])=>({id,name:goods.goods[id].name,quantity}))].filter(row=>row.quantity>0);
  if(ordinary.length){
    const discard=add(parent,'section','');add(discard,'h3','Manage ordinary cargo');
    add(discard,'p','Mission shipments and fitted equipment cannot be jettisoned here.');
    for(const row of ordinary){const button=add(discard,'button','Jettison '+row.name+' · '+row.quantity);button.type='button';button.dataset.cargoDrop=row.id;button.disabled=!fitting.canJettison||!!(pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds);button.onclick=()=>fitting.jettison(row);}
  }
  const locker=add(parent,'section','');add(locker,'h3','Salvage locker');
  const mass=storageStatus(pilot);add(locker,'p','Loose outfit mass · '+format.format(mass.usedKg)+' / '+format.format(mass.capacityKg)+' kg · '+format.format(mass.remainingKg)+' kg available. Cargo uses separate hold units; fitted equipment has its own limits.');
  add(locker,'p','Bonded Storage · '+(a.bondedSummary?.count??0)+' outfits in station custody. Deposit 1 cr per outfit; withdrawal is free.');
  if(fitting.openBonded){const store=add(locker,'button',pilot.docked?'Open Bonded Storage':'Land to access Bonded Storage');store.type='button';store.disabled=!fitting.canOpenBonded;store.onclick=fitting.openBonded;}
  const active=new Set(Object.values(a.hardwareMounts??{}).map(m=>m.itemId));active.add(a.installedItemId);
  const parked=new Map((a.parkedShips??[]).flatMap(s=>Object.values(s.hardwareMounts??{}).map(m=>[m.itemId,describeLoadout(s.loadoutId,pilot.training?.ranks)?.hull.name??'Parked ship'])));
  let parkedSection,stored=0;
  const lockerItems=[],parkedItems=[];
  for(const item of a.items??[]){
    if(active.has(item.id))continue;
    const otherShip=parked.get(item.id);
    if(otherShip && !parkedSection){parkedSection=add(parent,'section','');add(parkedSection,'h3','Equipment on parked ships');}
    if(otherShip)parkedItems.push({item,otherShip});
    else{stored++;lockerItems.push(item);}
  }
  if(!stored)add(locker,'p','No equipment in storage.');
  else{
    add(locker,'p','Select an outfit to inspect its stats.');
    const grid=add(locker,'div','');grid.className='pilot-item-grid';grid.setAttribute('aria-label','Ship locker outfits');
    for(const item of lockerItems)inventoryTile(grid,item,pilot,selection,'Loose in ship locker');
    add(locker,'p','Fit stored outfits at an Outfitter.');
    if(fitting?.available){
      const open=add(locker,'button','Open Outfitter');open.type='button';open.onclick=fitting.open;
    }
  }
  if(parkedItems.length){
    const grid=add(parkedSection,'div','');grid.className='pilot-item-grid';grid.setAttribute('aria-label','Parked ship equipment');
    for(const {item,otherShip} of parkedItems)inventoryTile(grid,item,pilot,selection,'Fitted on '+otherShip);
  }
  const selectedId=selection.preview||selection.inventory;
  const loose=lockerItems.find(item=>item.id===selectedId);
  const fitted=parkedItems.find(row=>row.item.id===selectedId);
  if(loose)renderInventoryInspector(parent,pilot,loose,'Loose in ship locker',fitting);
  else if(fitted)renderInventoryInspector(parent,pilot,fitted.item,'Fitted on '+fitted.otherShip,fitting);
}
function inventoryTile(parent,item,pilot,selection,status){
  const tile=add(parent,'button','');tile.type='button';tile.className='pilot-item-tile';tile.dataset.inventoryItem=item.id;
  tile.setAttribute('aria-pressed',String(selection.inventory===item.id));tile.setAttribute('aria-label',inventoryDisplayName(item)+', '+rarityLabel(item.rarity??'Regular')+', '+status);
  const art=inventoryArtwork({...item,baseOutfitId:item.baseOutfitId||item.outfitId||item.template||item.id||'unknown'});if(art){art.alt='';tile.append(art);}
  add(tile,'strong',inventoryDisplayName(item));add(tile,'small',rarityLabel(item.rarity??'Regular')+' · '+format.format(itemMass(item))+' kg');add(tile,'small',status);
  tile.onmouseenter=()=>preview(item);tile.onfocus=()=>preview(item);tile.onmouseleave=tile.onblur=()=>tile.closest('.pilot-info-body')?.dispatchEvent(new CustomEvent('inventory-preview-clear',{bubbles:true}));
  tile.onclick=()=>{tile.closest('.pilot-info-body')?.dispatchEvent(new CustomEvent('inventory-pin',{bubbles:true,detail:{item,status}}));};
  function preview(target){const body=tile.closest('.pilot-info-body');if(!body)return;const event=new CustomEvent('inventory-preview',{bubbles:true,detail:{item:target,status}});body.dispatchEvent(event);}
}
function renderInventoryInspector(parent,pilot,item,status,fitting){
  parent.querySelector('.pilot-item-inspector')?.remove();
  const inspector=add(parent,'section','');inspector.className='pilot-item-inspector';inspector.setAttribute('aria-live','polite');
  add(inspector,'h3',inventoryDisplayName(item));add(inspector,'p',status+' · '+format.format(itemMass(item))+' kg · '+rarityLabel(item.rarity??'Regular'));
  inspectForPilot(inspector,item,pilot);const comparison=inspector.querySelector('.trade-fit-preview');if(comparison)comparison.open=true;
  if(status==='Loose in ship locker'){
    if(canJettisonStoredItem(pilot,item)){const drop=add(inspector,'button','Jettison outfit');drop.type='button';drop.dataset.itemDrop=item.id;drop.disabled=!fitting.canJettisonItem;drop.title=drop.disabled?'Jettison unavailable while in flight, jumping, or disabled':'';drop.onclick=()=>fitting.jettisonItem(item);}
    else add(inspector,'p','This item cannot be jettisoned.');
  }
}
export function createPilotInformation(release,{canOpenOutfitter=()=>false,openOutfitter,sendJettison,openBondedStorage,plotCourse,trainingAdapter,sendTraining,applyEndorsement,canOpenContactVenue,openContactVenue}={}){
  const dialog=document.getElementById('pilotInformation'),trigger=document.getElementById('openPilotInfo');
  const body=dialog.querySelector('.pilot-info-body'),caption=dialog.querySelector('.pilot-info-caption');
  const tabs=[...dialog.querySelectorAll('[data-pilot-page]')],pages={record:duty,ship,inventory};
  const training=createTrainingEditor(trainingAdapter,sendTraining);
  const skillArt=import.meta.glob('./pilot-skills/*.png',{eager:true,query:'?url',import:'default'});
  const capacityArt={'cargo-1':'outfit-art/massExpansionS_e.webp','mass-1':'outfit-art/massExpansionL_e.webp','cold-1':'outfit-art/phaseDrive_e.webp','transfer-1':'outfit-art/latticeShield_e.webp'};
  let selected='record',snapshot,pilot,key='',nextCheck=0,cargoConfirm,contacts,access,psi;
  const selection={mount:null,inventory:null,preview:null,plotCourse:row=>{dialog.close();plotCourse?.(row);}};
  function draw(){
    if(!dialog.open || !pilot?.account)return;
    const a=pilot.account;
    const outfitterAvailable=Boolean(pilot.docked&&openOutfitter&&canOpenOutfitter());
    const signature=JSON.stringify([selected,pilot.id,pilot.loadoutId,pilot.allocation,pilot.ammo,pilot.mountAmmo,pilot.portId,snapshot.systemId,
      a.credits,a.honours,a.combatRecord,a.lastDuel,a.missionStanding,a.missionLicenses,a.missionReceipts,a.patrons,snapshot.missionSystem?.compact,a.localHeat,
      selected==='skills'&&a.hires?.map(h=>[h.id,h.capacity]),
      a.freightRescues,a.rescueReport,a.encounterHistory,a.encounterTransit,a.items,a.bondedSummary,a.hardwareMounts,a.installedItemId,a.parkedShips,a.tradeEscrow,a.crates,a.ore,a.commodityCargo,a.missionCargo,outfitterAvailable,psi,pilot.docked,pilot.jump,pilot.disabled,pilot.trainingRecoverySeconds,snapshot.sites,contacts,access,pilotTrainingUiKey(pilot)]);
    if(signature===key)return;key=signature;
    selection.contacts=contacts;selection.access=access;selection.psi=psi;
    selection.applyEndorsement=applyEndorsement? id=>{dialog.close();applyEndorsement(id);}:undefined;
    selection.openContactOutfitter=outfitterAvailable?()=>{dialog.close();openOutfitter();}:undefined;
    selection.openContactVenue=pilot.docked&&canOpenContactVenue?.()?()=>{dialog.close();openContactVenue?.();}:undefined;
    const hull=describeLoadout(pilot.loadoutId,pilot.training?.ranks)?.hull;
    caption.textContent=pilot.name+(a.honours?.title?', '+a.honours.title:'')+' · '+(hull?.name??'Ship')+' · '+format.format(a.credits)+' cr';
    for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.pilotPage===selected));
    const focused=document.activeElement?.dataset.mount,focusedItem=document.activeElement?.dataset.itemDrop,focusedInventory=document.activeElement?.dataset.inventoryItem,focusedTraining=document.activeElement?.dataset.trainingFocus;
    const berth=pilot.docked&&snapshot.sites?.find(site=>site.id===pilot.portId&&site.kind==='port'&&!site.destroyed);
    const canJettisonItem=!!sendJettison&&!!berth&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds;
    body.replaceChildren();if(selected==='skills')renderTraining(body,training,()=>{key='';draw();},{hull,hires:a.hires,artUrl:id=>skillArt['./pilot-skills/'+id+'.png']??capacityArt[id]});else pages[selected](snapshot,pilot,body,selection,{available:outfitterAvailable,canOpenBonded:!!berth&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds,openBonded:openBondedStorage?()=>{dialog.close();openBondedStorage();}:undefined,canJettison:!!sendJettison,canJettisonItem,jettisonItem:item=>{
      if(!canJettisonItem||!canJettisonStoredItem(pilot,item)||cargoConfirm?.open)return;
      const confirm=add(document.body,'dialog','');cargoConfirm=confirm;confirm.className='pilot-cargo-confirm pilot-item-confirm';
      add(confirm,'h3','Jettison stored outfit?');const art=inventoryArtwork({...item,baseOutfitId:item.baseOutfitId||item.outfitId||item.template||item.id||'unknown'});if(art)confirm.append(art);
      add(confirm,'p',inventoryDisplayName(item)+' · '+format.format(itemMass(item))+' kg');
      add(confirm,'p','A physical cache will appear outside '+berth.name+'. You or another pilot may recover it, but recovery is not guaranteed.');
      const cancel=add(confirm,'button','Keep outfit');cancel.type='button';cancel.onclick=()=>confirm.close();
      const submit=add(confirm,'button','Confirm jettison');submit.type='button';submit.onclick=()=>{sendJettison({action:'jettison',itemId:item.id});confirm.close();};
      confirm.addEventListener('close',()=>{confirm.remove();if(cargoConfirm===confirm)cargoConfirm=undefined;if(dialog.open){const target=body.querySelector('[data-item-drop="'+CSS.escape(item.id)+'"]');if(target){const details=target.closest('details');if(details)details.open=true;target.focus({preventScroll:true});}else tabs.find(tab=>tab.dataset.pilotPage===selected)?.focus({preventScroll:true});}});confirm.showModal();cancel.focus();
    },jettison:row=>{
      if(!sendJettison||cargoConfirm?.open)return;
      const confirm=add(document.body,'dialog','');cargoConfirm=confirm;confirm.className='pilot-cargo-confirm';
      add(confirm,'h3','Jettison '+row.name+'?');
      const port=pilot.docked?(snapshot.sites?.find(site=>site.id===pilot.portId)?.name || portById.get(pilot.portId)?.name || 'this port'):null;
      add(confirm,'p',port?'A recoverable cache will be placed outside '+port+'. Supplies may not remain available indefinitely.':'A recoverable cache will be released beside your ship. Supplies may not remain available indefinitely.');
      const label=add(confirm,'label','Quantity '),quantity=add(label,'input','');quantity.type='number';quantity.min='1';quantity.max=String(row.quantity);quantity.value='1';quantity.setAttribute('aria-label','Quantity of '+row.name);
      const cancel=add(confirm,'button','Keep cargo');cancel.type='button';cancel.onclick=()=>confirm.close();
      const submit=add(confirm,'button','Confirm jettison');submit.type='button';submit.onclick=()=>{
        const amount=Number(quantity.value);if(!Number.isSafeInteger(amount)||amount<1||amount>row.quantity){quantity.reportValidity();return;}
        sendJettison({action:'jettison',commodityId:row.id,quantity:amount});confirm.close();
      };
      confirm.addEventListener('close',()=>{confirm.remove();if(cargoConfirm===confirm)cargoConfirm=undefined;if(dialog.open)body.querySelector('[data-cargo-drop="'+CSS.escape(row.id)+'"]')?.focus({preventScroll:true});});confirm.showModal();cancel.focus();
    },open:()=>{
      if(!pilot?.docked||!canOpenOutfitter())return;
      dialog.close();openOutfitter();
    }});
    if(focused)body.querySelector('[data-mount="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
    if(focusedInventory)body.querySelector('[data-inventory-item="'+CSS.escape(focusedInventory)+'"]')?.focus({preventScroll:true});
    if(focusedTraining){const target=body.querySelector('[data-training-focus="'+CSS.escape(focusedTraining)+'"]');if(target&&!target.disabled)target.focus({preventScroll:true});else (body.querySelector('[data-training-focus="skill-'+CSS.escape(training.state().selected??'')+'"]')??body.querySelector('[data-training-focus="back"]'))?.focus({preventScroll:true});}
    if(focusedItem){const target=body.querySelector('[data-item-drop="'+CSS.escape(focusedItem)+'"]');if(target){const details=target.closest('details');if(details)details.open=true;target.focus({preventScroll:true});}else tabs.find(tab=>tab.dataset.pilotPage===selected)?.focus({preventScroll:true});}
  }
  body.addEventListener('inventory-preview',event=>{selection.preview=event.detail.item.id;renderInventoryInspector(body,pilot,event.detail.item,event.detail.status,selection.fitting);});
  body.addEventListener('inventory-preview-clear',()=>{
    selection.preview=null;const pinned=pilot?.account?.items?.find(item=>item.id===selection.inventory);
    const parked=(pilot?.account?.parkedShips??[]).flatMap(s=>Object.values(s.hardwareMounts??{}).map(m=>({itemId:m.itemId,name:describeLoadout(s.loadoutId,pilot.training?.ranks)?.hull.name??'Parked ship'})));
    const pfit=parked.find(row=>row.itemId===selection.inventory);
    if(pinned)renderInventoryInspector(body,pilot,pinned,pfit?'Fitted on '+pfit.name:'Loose in ship locker',selection.fitting);else body.querySelector('.pilot-item-inspector')?.remove();
  });
  body.addEventListener('inventory-pin',event=>{selection.inventory=event.detail.item.id;selection.preview=event.detail.item.id;for(const tile of body.querySelectorAll('[data-inventory-item]'))tile.setAttribute('aria-pressed',String(tile.dataset.inventoryItem===selection.inventory));renderInventoryInspector(body,pilot,event.detail.item,event.detail.status,selection.fitting);});
  for(const tab of tabs)tab.onclick=()=>{if(selected!==tab.dataset.pilotPage)training.confirmReset(false);selected=tab.dataset.pilotPage;draw();};
  dialog.addEventListener('close',()=>{training.confirmReset(false);key='';if(cargoConfirm?.open)cargoConfirm.close();});
  trigger.onclick=()=>{if(!pilot)return;release();dialog.showModal();draw();};
  return {
    // The server sends pilotContacts only when it changes; a packet without it keeps the last list.
    update(state,p){if(pilot&&pilot.id!==p?.id)training.reset();contacts=mergeContacts(contacts,state.pilotContacts,{previousId:pilot?.id,nextId:p?.id});snapshot=state;pilot=p;training.sync(p?.training,trainingRestriction(p),p);access=rememberAccess(state.pilotAccess);psi=rememberPsi(state.pilotPsi);trigger.hidden=false;if(dialog.open && performance.now()>=nextCheck){nextCheck=performance.now()+250;draw();}},
    trainingResult(result){training.result(result);key='';draw();},
    close(){if(dialog.open)dialog.close();trigger.hidden=true;pilot=snapshot=contacts=access=psi=undefined;training.reset();forgetAccess();forgetPsi();key='';selected='record';selection.mount=null;selection.inventory=null;selection.preview=null;},
  };
}
