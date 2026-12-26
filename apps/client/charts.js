import {frontierRaiderSystems} from '../../packages/sim/raider-encounters.mjs';
import {neighbors,systemNames,systemProfiles} from '../../packages/sim/galaxy-sortie.mjs';
import {trafficProfile} from '../../packages/sim/traffic-profile.mjs';
import {createMap} from './galaxy-map.js';
import {standingMarker} from './standing-overlay.mjs';
import {friendChips} from './friend-chips.mjs';
import {bestRecordedSale} from './trade-route.mjs';
import {compactLinks,roadLinks,compactMarks as marksForState,itinerary,reachableSystems} from './chart-routes.mjs';
export {itinerary} from './chart-routes.mjs';
import {influenceSegments,influenceLines,influenceAriaLabel,badgeText,warChipText,warAriaLabel,factionLabel,influenceColors} from './influence-chart.mjs';
import {chartReports,chartSupplyText,courseAdvice} from './chart-alerts.mjs';
import {situationRows} from './battle-intel.mjs';
import './star-chart.css';

const arrivalArt=import.meta.glob('./arrivals/*.jpg',{eager:true,query:'?url',import:'default'});
const berthArt={
  station:new URL('./epsilon-arrival.jpg',import.meta.url).href,
  surface:new URL('./epsilon-survey.jpg',import.meta.url).href,
  harbor:new URL('./new-harbor.jpg',import.meta.url).href,
  spur:new URL('./meridian-spur.jpg',import.meta.url).href,
};
const seenAt=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});

function scanLinks(state) {
  const records=state.shipIntel ?? [];
  const names=new Map(records.map(record=>[record.systemId,record.name]));
  names.set(state.systemId,state.systemName);
  return records.flatMap(record=>{
    const from=record.path?.at(-2) ?? state.systemId;
    const to=record.systemId;
    if(neighbors[from]?.includes(to))return [];
    return [{from,to,fromName:names.get(from),toName:record.name}];
  });
}

// The room validates the destination and computes its own route for the chosen preference.
export function createCharts(plot,resumeObjective,navigationObjective,courseApi={set(){},cancel(){}}) {
  const dialog=document.getElementById('atlas'),systems=document.getElementById('atlasSystems');
  const pathLabel=document.getElementById('atlasCourse'),summary=document.getElementById('atlasBrief');
  const traffic=document.getElementById('atlasTraffic'),trafficLabel=document.getElementById('atlasTrafficProfile');
  const trafficOutlook=document.getElementById('atlasTrafficOutlook');
  const cancel=document.getElementById('atlasCancel');
  const warning=document.getElementById('atlasWarning'),detour=document.getElementById('atlasSafer');
  const reports=document.getElementById('atlasReports');
  const dealer=document.getElementById('atlasDealer');
  const battles=note(dialog.querySelector('.atlas-dossier'),'section','','atlas-battles');
  dialog.querySelector('.atlas-dossier').prepend(battles);
  let dealerReports={},battleOrder,battleButtons=[],reportsNow=[];
  const authority=document.getElementById('atlasAuthority');
  let overlay=false,personal={};
  const layer=note(dialog.querySelector('.atlas-map-tools'),'button','Standing');
  layer.type='button';
  layer.title='Shade systems by your standing with the authority on duty. Rings still show patrol hostility.';
  layer.setAttribute('aria-pressed','false');
  layer.onclick=()=>{
    overlay=!overlay;
    layer.setAttribute('aria-pressed',String(overlay));
    detail();
  };
  note(dialog.querySelector('.atlas-legend'),'span','◆ Local update','atlas-update');
  const courseNote=document.getElementById('atlasCourseNote');
  const berth=document.getElementById('atlasPort'),observation=document.getElementById('atlasObservation');
  const portrait=document.getElementById('atlasWorld'),stanceLine=document.getElementById('atlasStance');
  const liveIntel=document.getElementById('atlasLiveIntel'),liveContacts=document.getElementById('atlasShipIntel');
  const influencePanel=document.getElementById('atlasInfluence'),influenceBar=document.getElementById('atlasInfluenceBar');
  const influenceBadge=document.getElementById('atlasInfluenceBadge'),influenceDetail=document.getElementById('atlasInfluenceDetail');
  // Sent on change only; the last value is retained and never cleared by an absent field.
  let compactMarks=new Map();let influence={},war={},stance={};
  let records=[],recordedLinks=[],recordVersion=0,selectedSystem;
  function renderInfluence() {
    const row=influence[systems.value],segments=influenceSegments(row),warText=warChipText(war[systems.value]);
    influencePanel.hidden=!segments.length && !warText;
    influenceBar.replaceChildren();influenceDetail.replaceChildren();influenceBadge.textContent='';
    // P5: the war chip is words, never colour alone; it sits directly under the section heading, always visible.
    influencePanel.querySelector('.atlas-war')?.remove();
    if(warText){
      // Outside the hover-only detail block so the war state is always readable; the heading stays first.
      const chip=document.createElement('p');chip.className='atlas-war';chip.textContent=warText;chip.setAttribute('aria-label',warAriaLabel(war[systems.value]));
      (influencePanel.querySelector('h4')?.after(chip))??influencePanel.prepend(chip);
    }
    if(!segments.length){
      influenceBar.removeAttribute('aria-label');
      return;
    }
    for(const segment of segments) {
      const part=document.createElement('i');
      part.style.width=segment.width+'%';part.style.background=segment.color;
      influenceBar.append(part);
    }
    influenceBar.setAttribute('aria-label',influenceAriaLabel(row));
    influenceBadge.textContent=badgeText(row);
    const rest=influenceLines(row).slice(1);// line 0 is the share list, drawn as the swatch list below
    const list=note(influenceDetail,'ul','');
    for(const segment of segments) {
      const item=note(list,'li','');
      const swatch=document.createElement('i');swatch.style.background=segment.color;swatch.setAttribute('aria-hidden','true');
      item.append(swatch,segment.label+' '+segment.share);
    }
    for(const line of rest)note(influenceDetail,'p',line);
  }
  let scannerHops=0,shipIntel=[],gateWakes=[],parallaxActive=false,dockedAt;
  function note(parent,tag,text,style) {
    const child=document.createElement(tag);child.textContent=text;if(style)child.className=style;parent.append(child);return child;
  }
  function renderRecord() {
    observation.replaceChildren();
    const entry=records.find(r=>r.systemId===systems.value && r.portId===berth.value);
    const offers=entry && dealerReports[entry.portId];
    dealer.replaceChildren();
    dealer.hidden=!offers;
    if(offers){
      note(dealer,'strong',entry.name+' · Dealer bulletin');
      for(const [name,price] of offers.ships)note(dealer,'p',name+' · '+price.toLocaleString()+' cr');
      for(const [name,price] of offers.lots)note(dealer,'p',name+' · Rare · '+price.toLocaleString()+' cr');
      if(offers.choices){
        note(dealer,'strong',offers.choices.length?'Rare requisition · choose one':'Requisition unavailable today');
        for(const [name,price,supplier] of offers.choices)note(dealer,'p',name+' · '+supplier+' · '+price.toLocaleString()+' cr');
      }
      if(offers.chance)note(dealer,'p','Rare stock · '+offers.slots+' × '+offers.chance+'% daily · 00:00 UTC','atlas-record-time');
    }
    const image=entry && (berthArt[entry.portId] || arrivalArt['./arrivals/'+systems.value+'.jpg']);
    portrait.style.backgroundImage=image?'linear-gradient(0deg,#051018ed,transparent 110%),url("'+image+'")':'linear-gradient(110deg,#193441,#0a1b28)';
    if(!entry) {
      note(observation,'p','No port visit recorded. Dock here to record services and market prices.');
      return;
    }
    note(observation,'strong',[entry.name,entry.berth].filter(Boolean).join(' · '));
    note(observation,'p','Last observed '+seenAt.format(entry.observedAt),'atlas-record-time');
    if(entry.restriction)note(observation,'p',entry.restriction);
    const directory=note(observation,'details','','atlas-service-list');
    note(directory,'summary','Available services ('+entry.services.length+')');
    const services=note(directory,'ul','','atlas-services');
    for(const service of entry.services)note(services,'li',service);
    if(!entry.market.length){directory.open=true;note(observation,'p','No commodity quotes recorded at this berth.');return;}
    const table=note(observation,'table','');
    note(table,'caption','Recorded prices · credits per unit');
    const head=table.createTHead().insertRow();
    for(const label of ['Commodity','Buy','Sell','Stock'])note(head,'th',label).scope='col';
    const body=table.createTBody();
    for(const quote of entry.market) {
      const row=body.insertRow();
      for(const value of [quote.name,quote.ask,quote.bid,quote.stock])note(row,'td',value ?? '—');
    }
    const reachableIds=reachableSystems(origin,routes,chartLinks);
    const reachable=id=>reachableIds.has(id);
    if(!reachable(entry.systemId))return;
    const sale=bestRecordedSale(entry,records,reachable);
    if(!sale){
      note(observation,'p',records.some(r=>r.portId!==entry.portId && r.market.length)?
        'Recorded bids show no profitable sale from this berth.':'Visit another trading post to compare its bids.','atlas-record-time');
      return;
    }
    const {destination,offer,bid,profit}=sale;
    const lead=note(observation,'section','','atlas-market-lead');
    note(lead,'strong',offer.name+' · +'+profit+' cr per unit');
    note(lead,'p','Buy one here for '+offer.ask+' cr. Sell for '+bid+' cr at '+
      [destination.name,destination.berth,names[destination.systemId]].filter(Boolean).join(' · ')+'.');
    note(lead,'p','Bid recorded '+seenAt.format(destination.observedAt)+'. Confirm the price on arrival.','atlas-record-time');
    if(dockedAt!==entry.portId){
      const buy=note(lead,'button','Plot purchase berth');buy.type='button';buy.onclick=()=>plotTo(entry.systemId,entry.portId);
    }
    const sell=note(lead,'button','Plot sale berth');sell.type='button';sell.onclick=()=>plotTo(destination.systemId,destination.portId);
  }
  berth.onchange=()=>{manualSelection=true;renderRecord();};
  let origin,plotted,plottedSite,routes=[],chartLinks=[],names,mission,signature,manualSelection;
  let courseDriven=false,courseSetAt=-Infinity,pendingCourse=null,friends=[];
  let avoiding=false,activeRoute;
  // Owner 2026-11-28: choosing a system on the chart sets the course, but flight control only engages once the chart is closed.
  dialog.addEventListener('close',()=>{
    if(!pendingCourse)return;
    courseDriven=true;courseSetAt=performance.now();courseApi.set(pendingCourse,avoiding);pendingCourse=null;
  });
  function plotTo(system,site){
    const path=itinerary(origin,system,routes,chartLinks);
    if(!path.length || (path.length===1 && !site))return;
    pendingCourse=null;avoiding=false;
    plotted=path.length>1?system:null;plottedSite=plotted?site:null;
    if(path.length>1){plot('gate',path[1]);courseDriven=true;courseSetAt=performance.now();courseApi.set(system);}else plot(site);
    dialog.close();
  }
  // Choosing a system sets it as the destination; travel to the first gate engages when the chart is closed.
  // Choosing another replaces the course; the current system just shows the local port list.
  function setCourse(system,safer=false) {
    avoiding=safer;
    const path=itinerary(origin,system,routes,chartLinks,avoiding?stance:null);
    if(path.length<2){
      pendingCourse=null;
      if(courseDriven)courseApi.cancel();
      courseDriven=false;plotted=null;plottedSite=null;
      return;
    }
    plotted=system;plottedSite=null;
    pendingCourse=system;
    plot('gate',path[1]);
  }
  const drawMap=createMap(document.getElementById('routeMap'),id=>{
    manualSelection=true;
    systems.value=id;
    setCourse(id);
    detail();
  });
  function detail() {
    const fast=itinerary(origin,systems.value,routes,chartLinks);
    const safer=fast.slice(1,-1).some(id=>stance[id]?.stance==='hostile')?
      itinerary(origin,systems.value,routes,chartLinks,stance):fast;
    const active=!pendingCourse&&courseDriven&&activeRoute?.destination===systems.value&&activeRoute.route?.[0]?.id===origin;
    if(active)avoiding=!!activeRoute.safer;
    const path=active?activeRoute.route.map(row=>row.id):avoiding?safer:fast;
    const advice=courseAdvice({path,fast,safer,names,stances:stance,avoiding});
    warning.hidden=!advice.warning;warning.textContent=advice.warning;
    detour.hidden=!advice.action;detour.textContent=advice.action;
    pathLabel.textContent=path.length===1?'Current system':path.length?
      path.map(id=>names[id]).join(' → ')+' · '+advice.distance:
      'No charted route from here';
    const compactMark=compactMarks.get(systems.value);
    summary.textContent=compactMark ? 'Your '+compactMark.permit+' opens the final gate from '+compactMark.from+'.' :
      systemProfiles[systems.value]?.brief || 'Access cleared by local traffic control.';
    const forecast=systemProfiles[systems.value]?.traffic && trafficProfile(systems.value);
    traffic.hidden=!forecast;
    trafficLabel.textContent=forecast?.label ?? '';
    trafficOutlook.textContent=forecast?.activity ?? '';
    if(frontierRaiderSystems.has(systems.value)) summary.textContent+=' Raider activity outside port and gate patrols. Valuable cargo attracts more attacks.';
    cancel.hidden=!(plotted || courseDriven);
    courseNote.textContent=(pendingCourse||courseDriven)&&path.length>1?
      (pendingCourse?'Close the chart to engage':'Course set')+' via '+names[path[1]]+'. Steer to take the helm.':'';
    document.getElementById('atlasPosition').textContent='Current system · '+names[origin];
    document.getElementById('atlasWorldName').textContent=names[systems.value];
    const showingWakes=systems.value===origin&&gateWakes.length>0;
    liveIntel.hidden=!scannerHops&&!showingWakes;
    liveContacts.replaceChildren();
    if(showingWakes){
      note(liveContacts,'p','Gatepost wake bearings','atlas-record-time');
      const list=note(liveContacts,'ul','','atlas-services');
      for(const wake of gateWakes)note(list,'li',wake.name+' · Bearing '+wake.bearing+'° / '+wake.elevation+'° · Heading '+wake.heading+'° / '+wake.climb+'° · '+wake.speed+' m/s');
    }else if(scannerHops) {
      const report=shipIntel.find(entry=>entry.systemId===systems.value);
      if(parallaxActive)note(liveContacts,'p','Parallax estimate active. Updates every second.','atlas-record-time');
      if(report?.contacts.length) {
        note(liveContacts,'p','Live contacts · '+report.hops+' '+(report.hops===1?'hop':'hops')+' away','atlas-record-time');
        const list=note(liveContacts,'ul','','atlas-services');
        for(const contact of report.contacts)note(list,'li',contact.name+' · '+contact.kind.replaceAll('-',' '));
      } else {
        const status=report?'No active contacts detected.':systems.value===origin?'Scanner reporting on nearby systems.':
          'System outside '+scannerHops+'-hop scanner coverage.';
        note(liveContacts,'p',status,'atlas-record-time');
      }
    }
    const visits=records.filter(r=>r.systemId===systems.value);
    const prior=(!manualSelection && systems.value===plotted && plottedSite) ||
      (selectedSystem===systems.value && berth.value) || (systems.value===origin && dockedAt);
    berth.replaceChildren(...visits.map(r=>new Option([r.name,r.berth].filter(Boolean).join(' · '),r.portId)));
    if(visits.some(r=>r.portId===prior))berth.value=prior;
    selectedSystem=systems.value;
    document.getElementById('atlasPortLabel').hidden=visits.length<2;
    renderRecord();renderInfluence();
    drawMap(origin,systems.value,path,{...Object.fromEntries([...compactMarks].map(([id,mark])=>[id,mark.system])),...names},routes.filter(route=>!(route.hops>1)),mission?.systemId,chartLinks,new Set(records.map(r=>r.systemId)),stance,friends,compactMarks,overlay?personal:null);
    // The navy's attitude in words, directly under the brief: red systems say why (never colour alone).
    const attitude=stance[systems.value];
    const navy=attitude?.occupier??systemProfiles[systems.value]?.culture;
    authority.hidden=!influenceColors[navy];
    authority.textContent=authority.hidden?'':factionLabel(navy)+(attitude?.occupier?' occupation':' patrol area');
    authority.style.color=influenceColors[navy]??'';
    stanceLine.hidden=!attitude?.occupier&&!attitude?.reason;
    stanceLine.textContent=attitude?.reason||'Neutral patrols';
    stanceLine.className='atlas-stance '+(attitude?.stance ?? '');
    const lines=chartReports(attitude);
    const marker=standingMarker(systems.value,attitude,personal);
    if(marker)lines.unshift(marker.text);
    const supplies=attitude?.supplies??[];
    reports.hidden=!lines.length&&!supplies.length;reports.replaceChildren();
    for(const supply of supplies){
      const dispatch=note(reports,'div',undefined,'atlas-supply-dispatch');
      note(dispatch,'p',chartSupplyText(supply));
      if(supply.quote&&fast.length&&dockedAt!==supply.quote.portId){
        const action=note(dispatch,'button','Plot sale berth');
        action.type='button';action.onclick=()=>plotTo(systems.value,supply.quote.portId);
        action.setAttribute('aria-label','Plot sale berth for '+supply.name);
      }
    }
    for(const line of lines)note(reports,'p',line);
  }
  function refreshBattleReports(state) {
    const rows=reportsNow=situationRows(state,names);
    const order=JSON.stringify([state.systemId,rows.map(row=>[row.id,row.target,row.intercept])]);
    if(order!==battleOrder){
      battleOrder=order;battles.replaceChildren();battles.hidden=!rows.length;battleButtons=[];
      if(!rows.length)return;
      note(battles,'strong','Situation Reports');
      const list=note(battles,'div','','atlas-battle-list');
      for(const [index,{id,target,intercept}] of rows.entries()){
        const button=note(list,'button','');
        button.type='button';
        const label=note(button,'span','');
        if(target||intercept)note(button,'strong',target?(id===state.systemId?'Mark location':'Plot course'):'Plot intercept');
        button.onclick=()=>{
          if(!target&&!intercept){manualSelection=true;systems.value=id;setCourse(id);detail();return;}
          pendingCourse=null;avoiding=false;
          dialog.close();
          if(target){courseApi.rescue(target,reportsNow[index].source);return;}
          courseDriven=true;courseSetAt=performance.now();plotted=id;plottedSite=null;
          courseApi.set(id,false,true);
        };
        battleButtons.push(label);
      }
    }
    rows.forEach((row,index)=>{
      const button=battleButtons[index],label=row.name+' · '+row.text;
      if(button.textContent!==label)button.textContent=label;
    });
  }
  function refresh(state,opening=false) {
    activeRoute=state.course;
    if(state.dealerReports){dealerReports=state.dealerReports;recordVersion++;}
    if(Array.isArray(state.portIntel) && records!==state.portIntel) {
      records=state.portIntel;recordedLinks=state.portAtlasLinks ?? [];recordVersion++;
    }
    if(state.systemInfluence && typeof state.systemInfluence==='object') {
      influence=state.systemInfluence;recordVersion++;
    }
    if(state.systemStance && typeof state.systemStance==='object') {
      stance=state.systemStance;recordVersion++;
    }
    if(state.warEconomy && typeof state.warEconomy==='object') {
      war=state.warEconomy;recordVersion++;
    }
    // The room owns the course. When it drops it (cancelled, replaced, or lost), so does the chart.
    if(courseDriven && !pendingCourse && !state.course && performance.now()-courseSetAt>1500){courseDriven=false;plotted=null;plottedSite=null;avoiding=false;signature=undefined;}
    if(!opening && !dialog.open)return;
    personal=state.pilots?.find(p=>p.account)?.account??personal;
    const next=navigationObjective(state);
    const links=[...scanLinks(state),...recordedLinks,...compactLinks(state),...roadLinks(state)];
    const chips=friendChips(state.roster,id=>systemNames[id] ?? id);
    // A held compact (or the haven authorization) marks the end of its road on the chart (owner 2026-11-29).
    compactMarks=marksForState(state);
    const key=JSON.stringify([state.systemId,state.routes,next,links,recordVersion,personal.missionStanding,state.scannerHops,state.shipIntel,state.gateWakes,Boolean(state.parallaxEstimate),chips,[...compactMarks],activeRoute?.route,activeRoute?.safer]);
    if(!opening && signature===key){refreshBattleReports(state);return;}
    signature=key;mission=next;friends=chips;
    origin=state.systemId;routes=state.routes;chartLinks=links;
    scannerHops=state.scannerHops ?? 0;shipIntel=state.shipIntel ?? [];gateWakes=state.gateWakes ?? [];parallaxActive=Boolean(state.parallaxEstimate);
    names={...systemNames,[origin]:state.systemName};
    for(const {from,to,fromName,toName} of chartLinks) {
      names[from]=fromName;names[to]=toName;
    }
    for(const route of routes)names[route.destination]=route.name;
    for(const report of shipIntel)names[report.systemId]=report.name;
    refreshBattleReports(state);
    const previous=systems.value;
    systems.replaceChildren(...Object.entries(names).sort((a,b)=>a[1].localeCompare(b[1])).map(([id,name])=>new Option(name,id)));
    const preferred=manualSelection ? previous : plotted || mission?.systemId;
    systems.value=names[preferred]?preferred:origin;
    detail();
  }
  systems.onchange=()=>{manualSelection=true;setCourse(systems.value);detail();};
  detour.onclick=()=>{manualSelection=true;setCourse(systems.value,!avoiding);detail();};
  // Keyboard equivalent of clicking the map: Enter on the destination list (re)sets the course to the shown system.
  systems.onkeydown=event=>{
    if(event.key==='Enter' && !event.altKey && !event.ctrlKey && !event.metaKey){event.preventDefault();manualSelection=true;setCourse(systems.value);detail();}
  };
  cancel.onclick=()=>{
    pendingCourse=null;avoiding=false;
    courseApi.cancel();courseDriven=false;plotted=null;plottedSite=null;
    manualSelection=true;detail();
  };
  return {
    open(state,pilot) {
      if(!state || !pilot || dialog.open)return;
      dockedAt=pilot.docked?pilot.portId:null;
      personal=pilot.account??{};
      manualSelection=false;
      refresh(state,true);dialog.showModal();
    },
    refresh,
    marketIntel(){return {records,stance,war,recordedLinks,recordVersion};},
    resetIntel(){influence={};war={};stance={};dealerReports={};records=[];recordedLinks=[];recordVersion++;selectedSystem=undefined;},
    // Mission, journal, Mayday and trade "plot to" buttons land here: a remote system becomes a real course
    // (the room flies the ship and jumps, hop after hop); the site, if any, is plotted on arrival.
    setDestination(id,site){
      plotted=id;plottedSite=site;manualSelection=false;signature=undefined;avoiding=false;
      if(id && origin && id!==origin){courseDriven=true;courseSetAt=performance.now();courseApi.set(id);}
    },
    isDestination(id,site){return plotted===id && plottedSite===site;},
    arrived(state) {
      origin=state.systemId;routes=state.routes;
      if(!plotted)return;
      const path=itinerary(origin,plotted,routes,[...scanLinks(state),...recordedLinks,...compactLinks(state),...roadLinks(state)]);
      if(path.length>1)plot('gate',path[1]);
      else {
        if(path.length===1){
          const objective=navigationObjective(state);
          const localObjective=objective?.systemId===origin && (objective.siteId || objective.entityId);
          // A system-only course hands the helm back to a local tracked objective on arrival.
          plot(plottedSite || (localObjective ? null : state.sites.find(site=>site.kind==='port')?.id));
        }
        plotted=null;plottedSite=null;avoiding=false;
      }
    },
    clear(){plotted=null;plottedSite=null;courseDriven=false;pendingCourse=null;avoiding=false;activeRoute=null;}
  };
}
