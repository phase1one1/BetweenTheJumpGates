// Participation belongs to the battle, keyed by seat across reconnects. Only
// the server's damage path can add to it. Closing a battle consumes it once.
import {worldRegions} from './world-region.mjs';
import {simNow} from './sim-random.mjs';
import {routeScene} from './route-clashes.mjs';
import {routeClashScale} from './route-battle-fleet.mjs';
import {battleTheatre} from './battle-theatres.mjs';
import {routeBattleRadius,routeContactRange} from './route-battle-space.mjs';
import {travelAuthorized} from './location-access.mjs';
import {suppliers} from './faction-benefits.mjs';
import {battleCargoStatus,liveBattleCache} from './battle-aftermath.mjs';
import {livePassengerPod} from './passenger-pods.mjs';
import {radioLines} from './radio-lines.mjs';
import {createSeededRandom} from './sim-random.mjs';

const publicSide=id=>id==='rangers'?'ranger':id;
const standingSide=id=>Object.hasOwn(suppliers,publicSide(id));
const qualifies=row=>!row.barred && row.share>=.2 && row.last-row.first>=1;

const pilotKey=pilot=>pilot.legalId || pilot.id;
const routeSpeaker=world=>world.systemId==='epsilon'?'Babylon 5 Traffic Control':'Traffic control';
const reportedRoute=clash=>clash.phase==='abstract'&&!!clash.center;
const cueClash=(world,clash)=>!!routeScene(clash.row) ||
  (clash.row!=='centauri-narn-occupation' && !!battleTheatre(world));
const maxParticipants=32;
export const clashKey=clash=>clash.row+'-'+clash.count;
export const routeRadioKey=(world,clash)=>'battle-'+world.systemId+'-'+clashKey(clash);
const supportCalls=new WeakMap();
const priorCalls=new WeakMap();
const recentAssistance=new WeakMap();

export function routeRadioEligible(world,pilot,region=worldRegions.get(world)){
  return pilot?.account&&world.pilots.get(pilot.id)===pilot&&!pilot.docked&&!pilot.jump&&!pilot.hyper?.fight&&
    !pilot.disabled&&!pilot.trainingRecoverySeconds&&!pilot.replayBaseline&&!region?.trainingReplay&&
    (!region?.missionOnline||region.missionOnline.has(pilotKey(pilot)))&&
    travelAuthorized(region?.missionGraph,pilot.account,world.permit);
}

// The encounter slot also carries messages from patrols and other battles.
// Personal updates can replace earlier calls from this battle.
export function routeRadioFree(pilot,key,now,personal=false){
  const current=pilot.encounterHail;
  return !current||current.expiresAt<=now||current.id===key+'-open'||
    personal&&(current.id===key+'-help'||current.id===key+'-ack');
}

export function sendRouteRadio(pilot,key,kind,text,speaker,systemId,now,faction){
  const previous=pilot.encounterHail;
  if(previous?.expiresAt>now&&['open','help','ack'].some(stage=>previous.id===key+'-'+stage)){
    const prior=priorCalls.get(pilot);
    const live=prior?.key===key?prior.calls.filter(call=>call.expiresAt>now):[];
    priorCalls.set(pilot,{key,calls:[...live,{...previous,logOnly:true}].slice(-3)});
  }
  const shared=kind==='open'||kind==='closed';
  pilot.encounterHail={id:key+'-'+kind,speaker,text,systemId,expiresAt:now+20000,
    channel:shared?'battle':'direct',event:kind,...((faction||shared)&&{faction:faction??'control'})};
}

// A hit can follow an opener or precede settlement inside one snapshot
// interval. The cockpit shows the latest stage and Comms keeps the exchange.
export function earlierRouteCalls(pilot,systemId,now){
  return priorCalls.get(pilot)?.calls.filter(call=>call.systemId===systemId&&call.expiresAt>now)??[];
}

export function noteClashHit(world,pilot,target,damage,{collateral=false}={}){
  const clash=world.clash;
  if(!target.fleetFaction || clash?.phase!=='live' || clash.authored || clash.endedAt!=null ||
    !pilot?.account || pilot.replayBaseline || !Number.isFinite(damage) || damage<=0 ||
    target.retreating || target.withdrawal || target.inTransit || target.missionEntity ||
    target.bountyContract || !['escort','freighter'].includes(target.kind))return;
  const wave=world.fleetWaves.find(w=>clash.waveIds.includes(w.id)&&w.members.includes(target));
  if(!wave || !clash.sides.includes(wave.faction))return;
  const key=pilotKey(pilot),crew=clash.crew??=[];
  let row=crew.find(r=>r.pilotKey===key);
  if(!row){
    if(crew.length>=maxParticipants)return;
    row={pilotKey:key,rival:wave.faction,share:0};
    crew.push(row);
  }
  if(wave.faction!==row.rival)row.barred=true;
  // Shooting a protected convoy ship cannot earn support. It still counts
  // as hitting that side if the pilot also engages the attackers.
  if(target.kind==='freighter'){row.barred=true;return;}
  // Navy escorts also use the civilian captain table. Only an armed member
  // of these exact battle waves qualifies, and normal law still applies.
  if(row.barred || collateral || pilot.docked || pilot.jump || pilot.disabled || pilot.trainingRecoverySeconds)return;
  const health=target.maxHull+(target.maxArmor??0)+(target.maxShield??0);
  if(!(health>0))return;
  const alreadyQualified=qualifies(row);
  const previousShare=row.share;
  row.last=clash.elapsed;
  row.share=Math.min(1,row.share+damage/health);
  if(row.share>=.05)row.first??=clash.elapsed;
  const scene=routeScene(clash.row);
  if(alreadyQualified||!scene||!routeRadioEligible(world,pilot))return;
  const side=clash.sides.find(id=>id!==row.rival);
  const region=worldRegions.get(world);
  if(!standingSide(side)||region?.trainingReplay)return;
  const radio=routeRadioKey(world,clash),now=simNow(region??world),qualified=qualifies(row);
  if(!routeRadioFree(pilot,radio,now,qualified))return;
  const name=String(pilot.name||'Captain').slice(0,32);
  const speaker=suppliers[publicSide(side)].name+' fleet command';
  if(qualified){
    broadcast(world,clash,pilot,'ack',name+', steady fire. We’ll log your support when this is over.',speaker,side);
    return;
  }
  // A manually selected target can confirm intent on a smaller hit. For
  // unassisted aim, wait for the first meaningful pass. A lone finisher,
  // collision or blast outside the direct target does not trigger this call.
  const selected=pilot.input?.pdTarget==='traffic:'+target.id&&damage/health>=.01;
  const firstPass=previousShare<.05&&row.share>=.05;
  if(target.hull<=0||target.disabled||!(selected||firstPass))return;
  let heard=supportCalls.get(world);
  if(heard?.radio!==radio){heard={radio,pilots:new Set()};supportCalls.set(world,heard);}
  if(heard.pilots.has(key))return;
  heard.pilots.add(key);
  const variants=radioLines({event:'help',faction:side,sceneId:scene.id,year:world.campaignYear});
  const prior=recentAssistance.get(pilot);
  const fresh=variants.filter(line=>line!==prior);
  const random=createSeededRandom(clash.count,radio+'|'+key+'|help');
  const line=fresh[Math.floor(random()*fresh.length)];
  if(line)recentAssistance.set(pilot,line);
  const text=line?.replaceAll('{pilot}',()=>name)??name+', we see your fire. Keep clear of our ships.';
  broadcast(world,clash,pilot,'help',text,speaker,side);
}

export function takeClashCredits(clash){
  const crew=clash.crew??[];
  delete clash.crew;
  // At least a fifth of a ship across separate firing passes. A single
  // finishing blow or one burst of splash damage never earns credit.
  return crew.filter(qualifies)
    .map(({pilotKey,rival})=>({pilotKey,rival,beneficiary:clash.sides.find(side=>side!==rival)}));
}

function broadcast(world,clash,pilot,kind,text,speaker=routeSpeaker(world),faction){
  const region=worldRegions.get(world);
  if(!routeRadioEligible(world,pilot,region))return;
  sendRouteRadio(pilot,routeRadioKey(world,clash),kind,text,speaker,world.systemId,simNow(region??world),faction);
}

// Only the seat that heard the call can reacquire it. Never persist a second
// roster or send allegiance data for unidentified contacts.
export function battleCueFor(world,pilot){
  const clash=world?.clash;
  const region=worldRegions.get(world);
  if(!clash||!clash.center||clash.phase!=='live'&&!reportedRoute(clash)||clash.authored||clash.endedAt!=null||
    !pilot?.account||pilot.docked||pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds||
    pilot.replayBaseline||region?.trainingReplay||!travelAuthorized(region?.missionGraph,pilot.account,world.permit)||
    !clash.heard?.includes(pilotKey(pilot))||!cueClash(world,clash))return;
  if(reportedRoute(clash)){
    const {x,y,z}=clash.center;
    return {id:routeRadioKey(world,clash),x:Math.round(x),y:Math.round(y),z:Math.round(z),members:[],
      detail:'Close to 4 km to identify the ships.'};
  }
  const ships=[];
  for(const wave of world.fleetWaves){
    if(!clash.waveIds?.includes(wave.id))continue;
    for(const ship of wave.members){
      if(!ship.destroyed&&!ship.disabled&&!ship.departed&&!ship.queued&&!ship.inTransit)ships.push(ship);
    }
  }
  if(!ships.length)return;
  const major=routeClashScale(world,clash)?.size==='major';
  const cargo=!major&&ships.find(s=>s.kind==='freighter');
  const focus=axis=>Math.round(major?clash.center[axis]:cargo?cargo[axis]:ships.reduce((sum,s)=>sum+s[axis],0)/ships.length);
  const x=focus('x'),y=focus('y'),z=focus('z');
  // The transport can start farther out than the centre that triggered
  // the hail. Make the cue available immediately on that first call.
  const distance=Math.hypot(x-pilot.x,y-pilot.y,z-pilot.z);
  if(!Number.isFinite(distance)||distance>4500&&routeBattleRadius(clash.center)<10000&&
    Math.hypot(clash.center.x-pilot.x,clash.center.y-pilot.y,clash.center.z-pilot.z)>routeContactRange)return;
  const known=clash.sides.filter(standingSide);
  const detail=known.length===2?'Sustain fire on one side’s warships for +2 standing with the other and −1 with your target. Hit both sides and neither credits you. Local law applies.':
    known.length===1?'Cover the '+suppliers[publicSide(known[0])].name+'. Sustained fire on the attackers earns +2 standing. Local law applies.':
    'Stay clear. Neither side offers standing.';
  return {id:routeRadioKey(world,clash),x,y,z,members:ships.map(s=>s.id),detail};
}

export function hailClash(world,clash,flying,names,after=null){
  const [a,b]=clash.sides.map(f=>names[f]);
  const scene=routeScene(clash.row);
  const major=routeClashScale(world,clash)?.size==='major';
  const fleets=a+' and '+b+' battle fleets';
  const route=cueClash(world,clash),reported=reportedRoute(clash);
  for(const pilot of flying){
    if(after){
      broadcast(world,clash,pilot,'closed',scene?.unidentified?'Traffic control has closed the report of unidentified ships.':a+' and '+b+' forces have broken contact. '+after);
      continue;
    }
    const heard=clash.heard??=[],key=pilotKey(pilot);
    if(heard.includes(key)||heard.length>=maxParticipants)continue;
    let dx=clash.center.x-pilot.x,dy=clash.center.y-pilot.y,dz=clash.center.z-pilot.z;
    if(route){
      const region=worldRegions.get(world);
      if(!routeRadioEligible(world,pilot,region)||
        !reported&&Math.hypot(dx,dy,dz)>routeContactRange||
        !routeRadioFree(pilot,routeRadioKey(world,clash),simNow(region??world)))continue;
      // Late arrivals must not hear a call for a ship already gone.
      if(!major&&!reported&&scene?.cargo&&!world.fleetWaves.some(w=>clash.waveIds.includes(w.id)&&
        w.members.some(s=>s.kind==='freighter'&&!s.destroyed&&!s.disabled&&!s.departed)))continue;
    }
    heard.push(key);
    const cue=route&&battleCueFor(world,pilot);
    if(cue){dx=cue.x-pilot.x;dy=cue.y-pilot.y;dz=cue.z-pilot.z;}
    const clock=(Math.round((Math.atan2(dx,dz)-pilot.yaw)*6/Math.PI)%12+12)%12||12;
    const range=(Math.hypot(dx,dy,dz)/1000).toFixed(1);
    const bearing=clock+' o’clock, '+range+' km. ';
    if(reported){
      const title=major?fleets:scene?.title??a+' and '+b+' fleets';
      broadcast(world,clash,pilot,'open','Report of '+title+', '+bearing+'Use Locate battle in Comms for a bearing.');
    }else if(major){
      broadcast(world,clash,pilot,'open',fleets+' exchanging fire at '+bearing+'Locate battle follows the fleet action.');
    }else if(scene){
      broadcast(world,clash,pilot,'open',scene.title+', '+bearing.trimEnd());
    }else broadcast(world,clash,pilot,'open',a+' and '+b+' fleets exchanging fire at '+bearing+
      'Keep clear or back one side. Sustained support earns +2 standing with them, −1 with their rival. Hit both and neither credits you. Local laws apply.');
  }
}

// Share the same observed facts with witnesses and credited pilots.
export function routeOutcome(scene,waves){
  if(!scene)return null;
  if(!scene.cargo)return scene.closed??null;
  const ship=waves.flatMap(w=>w.members).find(s=>s.kind==='freighter');
  return 'Fire has ceased. The '+scene.cargo+' '+battleCargoStatus(ship)+'.';
}

export function battleRecoveryNotice(world,pilot,key){
  const pod=livePassengerPod(world,key),contact=pod??liveBattleCache(world,key);
  if(!contact||world.pilots.get(pilot.id)!==pilot||pilot.docked||
    Math.hypot(contact.x-pilot.x,contact.y-pilot.y,contact.z-pilot.z)>5000)return '';
  return pod?' Passenger pod transmitting. Open the rescue channel to retrieve it.':
    ' Cargo canister on scopes. Recover it through Flight law & boarding.';
}

// Once at settlement, after personal acknowledgements.
export function closeRouteRadio(world,clash,flying,waves){
  const scene=routeScene(clash.row);
  if(!scene||clash.authored)return;
  const key=routeRadioKey(world,clash),now=simNow(worldRegions.get(world)??world);
  const support=supportCalls.get(world);
  const text=routeOutcome(scene,waves);
  for(const pilot of flying){
    const helped=support?.radio===key&&support.pilots.has(pilotKey(pilot));
    if(!routeRadioFree(pilot,key,now,true))continue;
    if(!helped&&(!clash.heard?.includes(pilotKey(pilot))||
      Math.hypot(clash.center.x-pilot.x,clash.center.y-pilot.y,clash.center.z-pilot.z)>4000))continue;
    broadcast(world,clash,pilot,'closed',text+battleRecoveryNotice(world,pilot,key)+(helped?' Standing unchanged.':''));
  }
}

export function cancelRouteRadio(world,clash){
  if(!cueClash(world,clash))return;
  const key=routeRadioKey(world,clash);
  for(const pilot of world.pilots.values()){
    const id=pilot.encounterHail?.id;
    if(id===key+'-open'||id===key+'-help'||id===key+'-ack')delete pilot.encounterHail;
  }
}
