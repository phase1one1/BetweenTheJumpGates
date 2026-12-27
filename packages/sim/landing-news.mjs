import copy from '../../content/systems/port-bulletins.json' with {type:'json'};
import {campaignAdvisory} from './campaign-era.mjs';
import {systemProfiles} from './galaxy-sortie.mjs';
import {prizeChampions} from './prize-champions.mjs';
import {currentCampaignDispatch} from './campaign-dispatches.mjs';
import {activeLocalEffects} from './local-effects.mjs';
import {fleetBulletin} from './encounter-memory.mjs';
import {resolveSystemAuthority} from './system-authority.mjs';
import {supplyDispatch} from './supply-dispatch.mjs';

function incidentBulletin(effect,readerFaction,routeName){
  const fleet=fleetBulletin(effect,readerFaction);
  if(fleet)return {...fleet,priority:1,source:routeName?routeName+' · '+fleet.source:fleet.source};
  const {headline,body}=effect.incident;
  const source=routeName??(effect.type==='price'?'Market desk':'Regional dispatch');
  return {priority:supplyDispatch(effect)?2:1,source,headline,body};
}

function prizeBulletin(world) {
  const ship=world?.targets.find(target=>target.boardable);
  if (!ship) return;
  const source='Port watch';
  if (ship.plundered) return {source,headline:ship.name+' boarded',body:'The boarding party has filed its cargo manifest. Pilots with an outstanding equipment delivery should check their assigned berth.'};
  if (ship.boardingState==='scuttled' || ship.hull<=0) return {source,headline:'Recovery closed · '+ship.name,body:'Traffic control has closed the recovery notice. The cargo is lost.'};
  if (ship.disabled) return {source,headline:ship.name+' adrift',body:'The drive is silent. Use Flight law & boarding to plot a close approach. One pilot can send the team while the wing covers.'};
  const champion=prizeChampions[ship.championKey];
  if(champion)return {source,headline:'Prize sighted · '+ship.name,body:champion.brief+' '+champion.watch+' Open Flight law & boarding to plot an intercept. Disable and board the runner for a chance to recover the '+champion.signatureName+'.'};
  return {source,headline:'Prize sighted · '+ship.name,body:'Freighters report a raider carrying sealed cargo. After departure, open Flight law & boarding and plot the intercept. Damaging its hull may knock out the drive.'};
}

// A battle over Babylon 5: a live mission's hostile ships are in its space. Flight control does not call the approach routine then.
const contested=world=>!!world?.traffic?.some(ship=>ship.missionRun&&ship.hostile&&!ship.destroyed&&!ship.disabled&&ship.hull>0&&!ship.missionDeparted);

// Build a docked pilot's edition from routes already admitted for this seat.
export function landingNews(region,world,state) {
  const items=[];
  const event=region.get('epsilon')?.objective;
  const report=copy.wire[event?.stage==='complete'?event.choice:'open'] || copy.wire.open;
  if(report!==copy.wire.open||!contested(region.get('epsilon')))items.push({source:'Epsilon flight control',...report});
  const local=copy.local[world.systemId];
  const current=currentCampaignDispatch(region,world.systemId);
  if(current)items.push({source:current.speaker,headline:current.headline,body:current.text});
  const graph=region.missionGraph;
  const {authorityFaction}=resolveSystemAuthority(world.systemId,graph);
  const reports=activeLocalEffects(graph).filter(e=>e.incident).reverse()
    .sort((a,b)=>Number(!!supplyDispatch(b))-Number(!!supplyDispatch(a)));
  const here=reports.find(e=>e.systemId===world.systemId);
  if(here)items.push(incidentBulletin(here,authorityFaction));
  if(world.civilianBulletin)items.push(world.civilianBulletin);
  if(world.darkBulletin)items.push({source:world.darkBulletin.source,headline:world.darkBulletin.headline,body:world.darkBulletin.body}); // P8: dark-contact rumour
  const prize=prizeBulletin(world);
  if(prize)items.push(prize);
  const zone=campaignAdvisory(region,world.systemId);
  if(!current){
    if (zone) items.push({source:state.systemName,headline:'Traffic advisory',body:zone});
    else if (local) items.push(local);
    else if (state.systemProfile?.brief) items.push({source:state.systemName,headline:state.systemProfile.landmark,body:state.systemProfile.brief});
  }
  const nearby=state.routes.filter(route=>!(route.hops>1)).flatMap(route=>{
    const current=currentCampaignDispatch(region,route.destination);
    const incident=reports.find(e=>e.systemId===route.destination);
    const bulletin=incident&&incidentBulletin(incident,authorityFaction,route.name);
    if(current){
      const story={priority:3,source:current.speaker,headline:current.headline,body:current.text};
      return bulletin?.priority===2?[story,bulletin]:[story];
    }
    if(bulletin?.priority===2)return [bulletin];
    const update=campaignAdvisory(region,route.destination);
    const dispatch=bulletin||region.get(route.destination)?.civilianBulletin;
    const report=copy.local[route.destination];
    const profile=systemProfiles[route.destination];
    if (update) return {priority:1,source:route.name,headline:'Lane advisory',body:update};
    if (dispatch) return {priority:1,...dispatch};
    const sighting=prizeBulletin(region.get(route.destination));
    if (sighting) return {priority:0,...sighting,source:route.name};
    if (report) return {priority:0,source:route.name,headline:report.headline,body:report.body};
    if (profile) return {priority:0,source:route.name,headline:profile.landmark,body:profile.brief};
  }).filter(Boolean).sort((a,b)=>b.priority-a.priority);
  return [...items,...nearby.slice(0,2)].map(({priority,...item})=>item);
}
