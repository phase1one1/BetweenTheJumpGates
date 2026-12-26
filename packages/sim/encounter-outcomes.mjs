import {goodNews} from './law-notice.mjs';
import {worldRegions} from './world-region.mjs';
import {recordIncidentEffect} from './local-effects.mjs';
import {settleStanding} from './mission-standing-effects.mjs';
import {standingNotices,suppliers} from './faction-benefits.mjs';
import {simNow} from './sim-random.mjs';
import {activeIncidentRelief,incidentPriceReport} from './incident-relief.mjs';
import {lossDispatch,rescueDispatch} from './encounter-dispatch.mjs';
import {fleetThanks,rescueStanding} from './encounter-memory.mjs';
import {seasonSupply} from './encounter-seasons.mjs';
import {civilianIncident} from './civilian-incidents.mjs';
import {battlePay} from './contract-pay.mjs';
import {shipThreat} from './ship-threat.mjs';
import {warLevel} from './war-economy.mjs';
import {routeScene} from './route-clashes.mjs';
import {battleRecoveryNotice,routeOutcome,routeRadioFree,sendRouteRadio} from './clash-aid.mjs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};

// Save-owned fallback for a participant who left before the fleet withdrew.
export const absentParticipants=new WeakMap();

const publicKey=id=>id==='rangers'?'ranger':id;
const callsign=pilot=>String(pilot.name||'an independent pilot').slice(0,32);
// The unit intercept pay is measured in: a standard-crew light raider.
const lightRaider=shipThreat('salt-jackal');
// A side is still there when it won or has a ship that can fight.
const sideHeld=(winner,waves,side)=>winner===side||waves.some(wave=>wave.faction===side&&
  wave.members.some(ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0&&ship.kind!=='freighter'));
const label=id=>suppliers[id]?.name??id;
const delta=n=>n>0?'+'+n:String(n);
const recent=account=>account.encounterHistory??[];
function remember(account,id,systemId,text,followup){
  const row={id,systemId,text:text.slice(0,180),...(followup&&{followup})};
  account.encounterHistory=[row,...recent(account)].slice(0,5);
}

const safer={type:'security',level:1};
const lessSafe={type:'security',level:-1};
const supply=(commodityId,multiplier)=>({type:'price',commodityId,commodityName:commodities.goods[commodityId].name,multiplier});

function rescueContact(rescue,theme){
  const ship=rescue.shipName;
  if(typeof ship!=='string'||!ship)return;
  const captain=rescue.captain;
  const name=(typeof captain==='string'&&captain&&captain!=='Unknown'?'Captain '+captain+' · '+ship:ship).slice(0,100);
  return {name,...(theme&&{theme})};
}

// A loss matters only after someone accepted the call. A pilot can ignore it
// freely, and attacking the ward cannot manufacture a market shortage.
export function recordEncounterLoss(world,event){
  const region=worldRegions.get(world);
  const graph=region?.missionGraph,systemId=world.systemId;
  const rescue=event.rescue,crew=rescue?.crew;
  if(region?.trainingReplay||rescue?.stage!=='lost'||!Array.isArray(crew)||!crew.some(row=>row.answered)||
    crew.some(row=>row.barred))return;
  const commodity=civilianIncident(event.theme)?.supply??seasonSupply(event.theme);
  const {headline,body}=lossDispatch(world,event);
  if(!commodity){
    recordIncidentEffect(graph,systemId,{id:event.id,headline,body},lessSafe);
    return;
  }
  let premium=.15;
  if(commodity==='medical-supplies')premium=warLevel(graph,systemId)>=3 ? .30 : .25;
  const relief={total:12,remaining:12,premium};
  const prior=activeIncidentRelief(graph,systemId,commodity);
  const setback=prior&&prior.relief.remaining<relief.total;
  const row=recordIncidentEffect(graph,systemId,{id:event.id,headline,body},{...supply(commodity,1+premium),relief});
  if(row)row.incident.body=body+(setback?' Another loss has pushed demand back to ':' The relief office is seeking ')+
    relief.total+' lots of '+row.commodityName.toLowerCase()+'. '+incidentPriceReport(graph,world,row);
}

// Hail commits can fail. Restore the original array references on rollback.
export function recordRescue(world,pilot,event,{credits,faction,amount,resolution,handoff,firstClaim,localSupply,transit}){
  const region=worldRegions.get(world),graph=region?.missionGraph;
  const account=pilot.account,id=event.id,systemId=world.systemId;
  if(region?.trainingReplay||recent(account).some(row=>row.id===id))return ()=>{};
  const old=account.encounterHistory,prior=graph?.localEffects;
  const title=event.theme?.title??event.rescue.shipName;
  const result=(handoff?'Radio handoff complete · ':'')+credits+' cr'+(amount?' · '+rescueStanding(faction,amount):'');
  remember(account,id,systemId,title+' · '+result+' · '+resolution,
    rescueContact(event.rescue,event.theme?.id));
  const delivery=localSupply&&supply(localSupply,.9);
  if(firstClaim||delivery){
    const civilian=civilianIncident(event.theme);
    const report=civilian?{headline:civilian.title,body:transit?'An independent pilot collected the transfer for onward delivery.':resolution+'.'}:
      rescueDispatch(world,event,pilot,!!delivery);
    const effect=delivery??(civilian?{type:'security',level:0}:safer);
    const row=recordIncidentEffect(graph,systemId,{id,...report},effect,{refine:!!delivery});
    if(row&&delivery)row.incident.body+=' '+incidentPriceReport(graph,world,row);
  }
  return ()=>{
    if(old===undefined)delete account.encounterHistory;else account.encounterHistory=old;
    if((firstClaim||delivery)&&graph){if(prior===undefined)delete graph.localEffects;else graph.localEffects=prior;}
  };
}

export function settleFleetEncounter(world,{id,row,credits=[],abstract,winner,waves=[]}){
  const region=worldRegions.get(world);
  if(abstract||region?.trainingReplay||!credits.length)return;
  const systemId=world.systemId,key='battle-'+systemId+'-'+id;
  const pilots=new Map();
  for(const local of region?.values()??[world]){
    for(const p of local.pilots?.values()??[])pilots.set(p.legalId??p.id,p);
  }
  const fleet=[];
  const participants=[];
  const scene=routeScene(row);
  for(const {pilotKey,beneficiary,rival,threat=0} of credits){
    const pilot=pilots.get(pilotKey)??absentParticipants.get(region)?.(pilotKey),account=pilot?.account;
    const side=publicKey(beneficiary),enemy=publicKey(rival);
    const publicRival=Object.hasOwn(suppliers,enemy);
    if(!account||recent(account).some(row=>row.id===key)||!Object.hasOwn(suppliers,side)||side===enemy)continue;
    // Only a verified route engagement can pay for defending against a
    // non-public force. Never invent an enemy standing or save a bogus rival.
    if(!publicRival&&(!scene||scene.a!==rival||scene.b!==beneficiary))continue;
    const changes=[{faction:side,amount:2}];
    if(publicRival)changes.push({faction:enemy,amount:-1});
    const rows=settleStanding(account,{},changes);
    const paid=sideHeld(winner,waves,beneficiary)?battlePay({beaten:Number.isFinite(threat)?threat/lightRaider:0,war:warLevel(region?.missionGraph,systemId)}):0;
    account.credits=(Number.isFinite(account.credits)?account.credits:0)+paid;
    const target=scene?.targets?.[rival===scene.a?0:1];
    const change=rows.map(r=>label(r.faction)+' '+delta(r.amount)).join(', ');
    const outcome=routeOutcome(scene,waves,winner,true);
    const thanks=target?callsign(pilot)+', thanks for the cover. '+(outcome?outcome+' ':'')+(paid?'Paid · '+paid+' cr. ':'')+(change?'Standing · '+change+'.':'Standing unchanged.'):null;
    const line=[thanks??label(side)+' fleet acknowledges your support',...(!thanks&&paid?[paid+' cr']:[]),
      ...(thanks?[]:rows.map(r=>label(r.faction)+' '+delta(r.amount)+' ('+r.after+')')),...standingNotices(rows)].join(' · ');
    remember(account,key,systemId,line,{name:label(side)+' fleet command',faction:side,...(publicRival&&{enemy})});
    account.lawNotice=goodNews(line);
    const now=simNow(region??world);
    if(pilots.has(pilotKey)&&(!scene||world.pilots.has(pilot.id)&&routeRadioFree(pilot,key,now,true))){
      const message=thanks??fleetThanks(side,enemy,systemId,callsign(pilot))+(paid?' Paid · '+paid+' cr.':'');
      sendRouteRadio(pilot,key,'thanks',message+battleRecoveryNotice(world,pilot,key),label(side)+' fleet command',systemId,now,side);
    }
    if(participants.length<3)participants.push(callsign(pilot));
    if(publicRival&&fleet.length<3)fleet.push({name:callsign(pilot),side,enemy});
  }
  if(participants.length){
    const incident=scene?.incident;
    const headline=incident?incident[0].toUpperCase()+incident.slice(1):'Fleet engagement ends';
    const body=participants.join(', ')+' intervened in the '+(incident??'fighting')+'. Patrol activity has increased.';
    recordIncidentEffect(region?.missionGraph,systemId,{id:key,...(fleet.length&&{fleet}),headline,body},safer);
  }
}
