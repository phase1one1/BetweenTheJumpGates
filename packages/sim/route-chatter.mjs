import {routeOutcome,routeRadioEligible,routeRadioFree,routeRadioKey} from './clash-aid.mjs';
import {standingOf,thresholds} from './faction-standing.mjs';
import {factionNames} from './fleet-roster.mjs';
import {radioLines} from './radio-lines.mjs';
import {routeClashScale} from './route-battle-fleet.mjs';
import {routeScene} from './route-clashes.mjs';
import {bulletinsHeld} from './story-quiet.mjs';
import {createSeededRandom,simNow} from './sim-random.mjs';
import {worldRegions} from './world-region.mjs';

const battles=new WeakMap(),inbox=new WeakMap(),recentLines=new WeakMap();
const damageLayers=new Set(['shield','armor','hull']);
const silent=new Set(['unidentified','shadow','vorlon']);
const budgets={patrol:[3,5],tactical:[5,8],warships:[6,10],fleet:[8,12],major:[12,18]};
const priorities={attack:20,cover:20,cargo:44,challenge:48,reply:70,incoming:62,reinforce:58,
  shields:45,critical:54,disabled:59,loss:67,retreat:63,distress:96,kill:92,friendly:46,hostile:46,neutral:14};
const publicFaction=faction=>faction==='rangers'?'ranger':faction;
const nearby=(pilot,ship)=>Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)<=4000;
const onScopes=ship=>!ship.destroyed&&!ship.departed&&!ship.missionDeparted&&!ship.inTransit&&!ship.queued&&ship.hull>0;
const transmitting=ship=>onScopes(ship)&&!ship.disabled;
const withdrawing=ship=>ship.retreating||ship.withdrawal||ship.missionVortex?.kind==='depart';
const epsilonSecurity=sceneId=>sceneId==='epsilon-runner-intercept'||sceneId==='epsilon-freight-rescue';
const battle={channel:'battle'},direct={channel:'direct'},distress={channel:'distress'};
const controlled={faction:'control',speaker:'Traffic control'};

function voice(scene,side,ship){
  if(ship?.kind==='freighter')return {faction:'civilian',speaker:scene.cargo??'Civilian transport'};
  if(silent.has(side)||scene.unidentified&&side===scene.a)return controlled;
  if(epsilonSecurity(scene.id)&&side===scene.b)return {faction:'security',speaker:'Babylon 5 Security'};
  if(side==='outlaw')return {faction:side,speaker:'Raider channel'};
  const name=factionNames[side]??'Fleet';
  const role=side===scene.b&&scene.cargo?' escort':' wing';
  return {faction:side,speaker:ship?.name??name+role};
}

function stateFor(world,clash){
  const key=routeRadioKey(world,clash);
  let state=battles.get(world);
  if(state?.key===key)return state;
  const [min,max]=budgets[routeClashScale(world,clash)?.size??'patrol'];
  const random=createSeededRandom(clash.count,key+'|radio-budget');
  state={key,ships:new Map(),pending:new Map(),listeners:new WeakMap(),cap:min+Math.floor(random()*(max-min+1))};
  battles.set(world,state);
  return state;
}

function queue(state,world,clash,event,voice,subject,options=battle){
  const key=event+'|'+voice.faction+'|'+(options.recipient??'');
  state.pending.set(key,{event,...voice,tick:world.tick,until:clash.elapsed+2.5,subject,...options});
}

function available(candidate){
  const ship=candidate.subject;
  if(!ship)return true;
  switch(candidate.event){
    case 'incoming':return !!ship.inTransit&&!ship.destroyed;
    case 'shields':return transmitting(ship)&&ship.shield===0;
    case 'critical':return transmitting(ship)&&ship.hull<=ship.maxHull*.3;
    case 'disabled':return onScopes(ship)&&ship.disabled;
    case 'distress':return onScopes(ship)&&(ship.disabled||ship.hull<=ship.maxHull*.3);
    case 'retreat':return transmitting(ship)&&!!withdrawing(ship);
    default:return transmitting(ship);
  }
}

function observeShips(world,clash,waves,state,scene){
  const opening=state.ships.size===0;
  for(const {faction:side,members} of waves)for(const ship of members){
    const before=state.ships.get(ship.id);
    const airworthy=transmitting(ship),lost=ship.destroyed&&!ship.departed&&!ship.missionDeparted&&ship.hull<=0&&ship.finisherId;
    const current={ship,side,airworthy,lost,disabled:ship.disabled,critical:ship.hull<=ship.maxHull*.3,
      withdrawing:!!withdrawing(ship),inbound:!!ship.inTransit,distressSent:before?.distressSent};
    state.ships.set(ship.id,current);
    const own=voice(scene,side,ship);
    if(!before&&!opening&&current.inbound&&ship.missionVortex?.kind==='arrive'){
      queue(state,world,clash,'incoming',controlled,ship);
    }else if(!opening&&airworthy&&(!before||before.inbound)){
      queue(state,world,clash,'reinforce',own,ship);
    }
    if(!before)continue;
    if(lost&&!before.lost&&!before.disabled){
      const witness=members.find(other=>other!==ship&&other.kind==='escort'&&transmitting(other));
      queue(state,world,clash,'loss',witness?voice(scene,side,witness):controlled,witness);
      const pilot=world.pilots.get(ship.finisherId);
      const action=pilot&&clash.crew?.find(row=>row.pilotKey===(pilot.legalId||pilot.id));
      if(ship.kind==='escort'&&action?.rival===side&&!action.barred){
        const wing=waves.find(wave=>wave.faction!==side);
        const speaker=wing?.members.find(other=>other.kind==='escort'&&transmitting(other));
        const response=speaker&&voice(scene,wing.faction,speaker);
        if(response&&response.faction!=='control'){
          queue(state,world,clash,'kill',response,speaker,{...direct,recipient:pilot.id});
        }
      }
    }else if(current.disabled&&!before.disabled&&onScopes(ship)){
      queue(state,world,clash,'disabled',controlled,ship);
    }else if(current.critical&&!before.critical&&airworthy){
      queue(state,world,clash,'critical',own,ship);
    }
    if(!current.distressSent&&ship.kind==='freighter'&&onScopes(ship)&&
      (current.critical&&!before.critical||current.disabled&&!before.disabled)){
      current.distressSent=true;
      queue(state,world,clash,'distress',own,ship,distress);
    }
    if(airworthy&&ship.kind!=='freighter'&&current.withdrawing&&!before.withdrawing){
      queue(state,world,clash,'retreat',own,ship);
    }
  }
}

function observeImpacts(world,state,scene){
  const latest=new Map();
  for(let i=world.impacts.length-1;i>=0;i--){
    const hit=world.impacts[i];
    if(hit.expiresAt<=world.tick||!damageLayers.has(hit.layer))continue;
    const victim=state.ships.get(hit.targetId);
    if(!victim)continue;
    const source=state.ships.get(hit.ownerId);
    if(hit.shieldBreak&&transmitting(victim.ship)){
      const response=voice(scene,victim.side,victim.ship),key='shields|'+response.faction;
      if(!latest.has(key))latest.set(key,{event:'shields',...response,...battle,tick:hit.tick,subject:victim.ship});
    }
    if(!source||source.side===victim.side)continue;
    const cargo=victim.ship.kind==='freighter';
    const event=cargo?'cargo':source.side===scene.a?'attack':'cover';
    const subject=cargo?victim.ship:source.ship;
    const response=voice(scene,cargo?victim.side:source.side,subject),key=event+'|'+response.faction;
    if(!latest.has(key))latest.set(key,{event,...response,...battle,tick:hit.tick,subject});
  }
  return [...latest.values()];
}

function recognition(state,scene,pilot,listener){
  if(!listener.recognized){
    let choice,distance=Infinity;
    for(const {ship,side,airworthy} of state.ships.values()){
      if(!airworthy||ship.kind!=='escort'||withdrawing(ship)||!nearby(pilot,ship))continue;
      const response=voice(scene,side,ship);
      if(response.faction==='control'||response.faction==='outlaw')continue;
      const r=Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z);
      if(r>=distance)continue;
      const score=response.faction==='security'?0:standingOf(pilot.account,publicFaction(side));
      const event=score>=thresholds.friendly?'friendly':score<=thresholds.hostile?'hostile':'neutral';
      choice={event,...response,...direct,tick:listener.entered,subject:ship};
      distance=r;
    }
    return choice;
  }
}

function exchange(state,scene,listener,clash){
  const challenged=listener.challengedAt!==undefined;
  if(listener.replied||clash.elapsed>(challenged?listener.challengedAt+30:55))return;
  const event=challenged?'reply':'challenge',side=challenged?scene.b:scene.a;
  for(const {ship,side:faction,airworthy} of state.ships.values()){
    if(faction!==side||!airworthy||withdrawing(ship)||ship.kind!=='escort'||
      state.ships.get(ship.npcTarget)?.side!==(side===scene.a?scene.b:scene.a))continue;
    const response=voice(scene,side,ship);
    return {event,...response,...battle,tick:listener.entered,subject:ship};
  }
}

function send(world,state,listener,pilot,candidate,scene,now,fallback){
  const {event,faction,speaker,channel}=candidate;
  const key=state.key+'|'+(pilot.legalId||pilot.id)+'|'+listener.sent;
  const random=createSeededRandom(world.clash.count,key+'|'+event);
  const name=String(pilot.name||'Captain').slice(0,32);
  const variants=radioLines({event,faction,sceneId:scene.id,year:world.campaignYear})
    .map(text=>text.replaceAll('{pilot}',()=>name)).filter(text=>!listener.lines.has(text));
  const prior=recentLines.get(pilot)??[];
  const fresh=variants.filter(text=>!prior.includes(text));
  const lines=fresh.length?fresh:variants.filter(text=>text!==prior.at(-1));
  const text=lines[Math.floor(random()*lines.length)]??fallback;
  if(!text)return false;
  listener.lines.add(text);
  recentLines.set(pilot,[...prior,text].slice(-24));
  const call={id:state.key+'-chatter-'+(++listener.sent),speaker,text,systemId:world.systemId,faction,event,channel,
    expiresAt:now+6000,...(channel==='distress'&&{urgent:true})};
  inbox.set(pilot,{key:state.key,call,candidate});
  if(channel==='battle')listener.ambient++;
  if(channel==='direct'&&['friendly','neutral','hostile'].includes(event))listener.recognized=true;
  if(event==='challenge')listener.challengedAt=world.clash.elapsed;
  if(event==='reply')listener.replied=true;
  listener.lastEvent=event;
  listener.lastAt=world.clash.elapsed;
  listener.next=world.clash.elapsed+10+random()*5;
  return true;
}

export function advanceRouteChatter(world,clash,flying,waves){
  const region=worldRegions.get(world);
  if(region?.trainingReplay||waves.length!==2||clash.authored)return;
  const scene=routeScene(clash.row)??{id:clash.row,a:clash.sides[0],b:clash.sides[1]};
  const state=stateFor(world,clash),now=simNow(region??world);
  observeShips(world,clash,waves,state,scene);
  for(const [key,event] of state.pending)if(event.until<clash.elapsed||!available(event))state.pending.delete(key);
  const listeners=[];
  for(const pilot of flying){
    if(!routeRadioEligible(world,pilot,region))continue;
    let listener=state.listeners.get(pilot);
    if(!listener){
      listener={entered:world.tick,sent:0,ambient:0,next:0,lines:new Set()};
      state.listeners.set(pilot,listener);
    }
    const hail=pilot.encounterHail;
    if(!routeRadioFree(pilot,state.key,now)||hail?.id===state.key+'-open'&&now<hail.expiresAt-16000)continue;
    listeners.push({pilot,listener});
  }
  if(!listeners.length)return;
  const impacts=observeImpacts(world,state,scene);
  const events=[...state.pending.values(),...impacts];
  for(const {pilot,listener} of listeners){
    const ready=clash.elapsed>=listener.next;
    const reserveReady=clash.elapsed-(listener.lastAt??-Infinity)>=7;
    const personal=ready&&recognition(state,scene,pilot,listener);
    const exchangeLine=ready&&exchange(state,scene,listener,clash);
    const availableNow=[...events,...(personal?[personal]:[]),...(exchangeLine?[exchangeLine]:[])].filter(candidate=>
      candidate.tick>=listener.entered&&available(candidate)&&(!candidate.recipient||candidate.recipient===pilot.id)&&
      (candidate.channel!=='battle'||listener.ambient<state.cap)&&
      (candidate.channel==='distress'||candidate.event==='kill'||ready||
        reserveReady&&(candidate.event==='incoming'||candidate.event==='reinforce'&&listener.lastEvent!=='incoming'))&&
      (candidate.tick!==listener.lastTick||candidate.event!==listener.lastEvent));
    const priority=candidate=>priorities[candidate.event]-(candidate.event===listener.lastEvent?12:0);
    availableNow.sort((a,b)=>priority(b)-priority(a)||b.tick-a.tick);
    for(const candidate of availableNow){
      if(!send(world,state,listener,pilot,candidate,scene,now))continue;
      listener.lastTick=candidate.tick;
      break;
    }
  }
}

export function closeRouteChatter(world,clash,flying,waves,decided){
  const region=worldRegions.get(world),state=battles.get(world);
  if(!state||region?.trainingReplay||clash.authored||state.key!==routeRadioKey(world,clash))return;
  const scene=routeScene(clash.row)??{id:clash.row,a:clash.sides[0],b:clash.sides[1]};
  const cargo=waves.flatMap(wave=>wave.members).find(ship=>ship.kind==='freighter');
  const winner=waves.find(wave=>wave.faction===clash.winner)?.members.find(ship=>ship.kind==='escort'&&transmitting(ship));
  const event=cargo?.departed?'rescue':decided&&winner?'victory':'closed';
  const response=event==='rescue'?controlled:event==='victory'?voice(scene,clash.winner,winner):controlled;
  const candidate={event,...response,...battle,final:true};
  const now=simNow(region??world);
  for(const pilot of flying){
    const listener=state.listeners.get(pilot);
    if(!listener?.sent||!routeRadioEligible(world,pilot,region)||!routeRadioFree(pilot,state.key,now))continue;
    send(world,state,listener,pilot,candidate,scene,now,routeOutcome(scene,waves,clash.winner)??'The engagement has ended. Keep clear of the area.');
  }
}

export function routeChatterFor(world,pilot,now,priority=false){
  const row=inbox.get(pilot),clash=world.clash;
  if(!row||row.call.systemId!==world.systemId||bulletinsHeld(world,pilot,clash))return;
  if(priority&&row.call.channel!=='distress'||row.call.expiresAt<=now||!routeRadioEligible(world,pilot)||
    !routeRadioFree(pilot,row.key,now)||!available(row.candidate)||
    !row.candidate.final&&(clash?.phase!=='live'||clash.endedAt!=null||row.key!==routeRadioKey(world,clash))){
    inbox.delete(pilot);
    return;
  }
  return row.call;
}
