import {forceAmbush,forcedAmbushFromEnv} from '../../packages/sim/hyperspace-ambush.mjs';
import {worldsOf} from '../../packages/sim/hyperspace.mjs';
import {eachLaneWorld,withLanePilot} from '../../packages/sim/hyperspace-lane-world.mjs';
import {forceSites,forcedSitesFromEnv} from '../../packages/sim/hyperspace-sites.mjs';
import {attachMissionEngine} from './mission-engine.mjs';
import {missionDepartureBlocked} from '../../packages/sim/mission-system.mjs';
import {createPlaytestLog} from './playtest-log.mjs';
import {createDiagLog} from './diag-log.mjs';
import {useMonotonicRoomClock} from './room-clock.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {assertContentValid} from '../../packages/sim/content-validation.mjs';
import {attachFlightComms} from './flight-comms.mjs';
import {visiblePortIntel} from '../../packages/sim/port-intel.mjs';
import {projectDealerIntel} from './dealer-intel.mjs';
import {approachLinks} from './approach-links.mjs';
import {patronsDeparted,travelAuthorized} from '../../packages/sim/location-access.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {landingNews} from '../../packages/sim/landing-news.mjs';
import {activateMageTool} from '../../packages/sim/mage-tools.mjs';
import {cancelEliteMageTool} from '../../packages/sim/elite-mage-tools.mjs';
import {dispatchLawOrder,prizeLawContext,projectPrizeLaw} from './law-order.mjs';
import {advanceBoarding} from '../../packages/sim/boarding.mjs';
import {discardPrizeOffer} from '../../packages/sim/prize-command.mjs';
import {createArrivalPasses} from './arrival-passes.mjs';
import {createExchange} from './exchange.mjs';
import {createTradeRequests} from './trade-requests.mjs';
import {attachBondedStorage} from './bonded-storage.mjs';
import {configureDuels,disconnectDuel,duelView,requestDuel,tickDuels} from '../../packages/sim/pilot-duels.mjs';
import {attachRestrictedSystems} from './restricted-systems.mjs';
import {mine} from '../../packages/sim/mining.mjs';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import {recoverFromNpcDefeat} from '../../packages/sim/combat-strike.mjs';
import {replayLibrary,replayStartReason,replayCargoReason,replayCarryBack,prepareCampaignReplay,addReplayFollower,projectCampaignReplay,applyCampaignReplay} from '../../packages/sim/campaign-replay.mjs';
import {apartLibrary,prepareApartFlight,settleApartFlight} from '../../packages/sim/apart-flight.mjs';
import {campaignFinished,campaignRecordFor} from '../../packages/sim/campaign-record.mjs';
import { once } from 'node:events';
import { access } from 'node:fs/promises';
import { createServer } from 'node:http';
import { isIPv4 } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CloseCode, Room, Server, ServerError, matchMaker } from '@colyseus/core';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {dealerLots} from '../../packages/sim/ship-shop.mjs';
import {dealerHonorLots} from '../../packages/sim/faction-dealer.mjs';
import {changeTrainingAllocation,trainingView} from '../../packages/sim/pilot-training-account.mjs';
import {cancelPilotTechnique,pilotTechniqueView,requestPilotTechniqueForWorld,setPilotTrainingContext} from '../../packages/sim/pilot-training-runtime.mjs';
import {ACTIVE_SLOTS} from '../../packages/sim/pilot-training-active.mjs';
import {resolvePilotLoadoutSafe} from '../../packages/sim/flight-content.mjs';
import {refreshTrainingPower} from '../../packages/sim/pilot-training-power.mjs';
import {portById,refusePortOrder} from '../../packages/sim/port-services.mjs';
import {transactionalPortOrder} from './retrofit-transaction.mjs';
import { WebSocketTransport } from '@colyseus/ws-transport';
import express from 'express';
import {cancelCourse,createRegion,dropOutOfHyperspace,flyWithWingmate,joinRegion,locate,pilotPlace,pilotRoster,plotCourse,regionalState,requestBeacon,requestBlindExit,requestHopSkip,requestJump,setWingJumpReady,tickRegion,wingJumpOptions} from '../../packages/sim/regional.mjs';
import { clearInput, confirmRecovery, interactionPoint, removePilot, setInput } from '../../packages/sim/flight.mjs';
import {hullRadius} from '../../packages/sim/formations.mjs';
import {trafficContacts} from '../../packages/sim/flight-traffic.mjs';
import {planetAltitude} from '../../packages/sim/planet-flight.mjs';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';
import {gatePoint} from '../../packages/sim/gate-frame.mjs';
import {accountParts,stateParts,withoutSent} from '../../packages/sim/sent-on-change.mjs';

const clientDist = fileURLToPath(new URL('../client/dist/', import.meta.url));
const joinPath = '/game/matchmake/joinOrCreate/epsilon';
const reconnectPath = /^\/game\/matchmake\/reconnect\/[\w-]{1,64}$/;
const socketPath = /^\/game\/[\w-]{1,64}\/[\w-]{1,64}$/;
const pilotRoutes = new Set(['/game/pilots/list','/game/pilots/create','/game/pilots/claim','/game/pilots/forget','/game/pilots/clear-memberships']);
const worldRoutes=new Set(['/game/worlds/list','/game/worlds/create','/game/worlds/duplicate']);
const reconnectHoldSeconds = 20;
/** A commit unconfirmed for longer than this shows the client's "Saving…" indicator. */
export const SAVING_INDICATOR_MS = 500;
// Fixed-window request limiter (review SRV-7). Keys are pruned when the table grows.
export function createRateLimiter(limit,windowMs,now=()=>Date.now()) {
  const hits = new Map();
  return key => {
    const at = now();
    if (hits.size > 2048) for (const [k,v] of hits) if (at-v.start>=windowMs) hits.delete(k);
    let entry = hits.get(key);
    if (!entry || at-entry.start>=windowMs) { entry = {start:at,count:0}; hits.set(key,entry); }
    return ++entry.count <= limit;
  };
}
const inviteFormat = /^[\x21-\x7e]{16,128}$/;
const hash = (text) => createHash('sha256').update(text).digest();
const storyKey = client => client.auth?.seatKey || client.sessionId;
const acceptsInvite = (inviteHash,invite) => !inviteHash ||
  (typeof invite === 'string' && inviteFormat.test(invite) && timingSafeEqual(inviteHash,hash(invite)));

// A stationary arrival holds clear of the gate axis and of existing ships and sites.
function replayFlightArrival(world,pilot) {
  const gate=world?.gate;
  if(!gate || !['x','y','z'].every(axis=>Number.isFinite(gate[axis])))return null;
  const radius=hullRadius(pilot.hullId),objects=[...world.pilots.values(),...trafficContacts(world),...(world.targets??[]),...(world.sites??[])];
  for(let ring=0;ring<12;ring++)for(const side of [-1,1]){
    const point=gatePoint(gate,side*(500+radius+ring*350),0,-650);
    if(systemBodies(world.systemId).some(body=>planetAltitude(point,[body])<body.clearance+radius))continue;
    if(objects.every(other=>{
      if(!['x','y','z'].every(axis=>Number.isFinite(other[axis])))return true;
      const size=other.hullId?hullRadius(other.hullId):(other.radius??0);
      return Math.hypot(point.x-other.x,point.y-other.y,point.z-other.z)>=radius+size+60;
    }))return point;
  }
  return null;
}

function hostSettings(env) {
  const bind = env.B5_BIND_HOST ?? '127.0.0.1';
  const rawPort = env.B5_PORT ?? '2567';
  const port = Number(rawPort);
  if (!isIPv4(bind) || !/^\d{1,5}$/.test(rawPort) || port < 1 || port > 65535) {
    throw new Error('Set B5_BIND_HOST to an IPv4 address and B5_PORT to an integer from 1 through 65535.');
  }

  const publicOrigin = env.B5_PUBLIC_ORIGIN;
  const origins = new Map();
  if (publicOrigin !== undefined) {
    const url = new URL(publicOrigin);
    if (!['http:','https:'].includes(url.protocol) || publicOrigin !== url.origin || url.hostname === '0.0.0.0' ||
      (url.protocol === 'https:' && bind !== '127.0.0.1') || (url.protocol === 'http:' && url.port === '443')) {
      throw new Error('Use the exact browser origin. An HTTPS relay requires a loopback backend.');
    }
    origins.set(url.host, url.origin);
  } else if (bind !== '127.0.0.1' || port === 443) {
    throw new Error('Set B5_PUBLIC_ORIGIN explicitly for this bind address and port.');
  } else {
    for (const name of ['127.0.0.1', 'localhost']) {
      const url = new URL(`http://${name}:${port}`);
      origins.set(url.host, url.origin);
    }
  }

  const invite = env.B5_INVITE;
  if ((publicOrigin || invite !== undefined) && !inviteFormat.test(invite ?? '')) {
    throw new Error('Set B5_INVITE to a private string of 16–128 printable ASCII characters without spaces.');
  }
  return { bind, port, origins, inviteHash: invite && hash(invite) };
}

export function createFlightRoom(hostHash,inviteHash,save,saves,arrivals,incidentSeed,entry,accessSave=save,hostEnv=process.env,replays,replayRoom=false) {
  const mayManage = client => client.auth?.canManageSettings===true ||
    (!!hostHash && accessSave?.roster?.remembersHost(client.auth?.device)===true);
  return class FlightRoom extends Room {
    maxClients = 4;// a replay room holds the starter and up to 3 followers (co-op replay, owner 2026-12-05)
    maxMessagesPerSecond = 60;
    seatReservationTimeout = 8;
    autoDispose = false;

    static onAuth(_token, options) {
      if(replayRoom)return replays.claim(options?.ticket);
      const device = save?.roster && saves.saveSeatKey(options?.deviceKey);
      const remembered = accessSave?.roster?.remembers(device);
      if (!remembered && !acceptsInvite(inviteHash,options?.invite)) return false;
      if(entry && options?.worldId!==entry.id)throw new ServerError(403,'World selection does not match this flight.');
      const canManageSettings=!!hostHash && acceptsInvite(hostHash,options?.hostKey);
      if (save?.roster) {
        const owner = saves.saveSeatKey(options?.ownerKey);
        const selected = owner && save.roster.authorize(owner,options?.pilotId);
        if (!selected) throw new ServerError(403,'Choose a pilot from your roster.');
        return {...selected,canManageSettings,device};
      }
      const raw = typeof options?.name === 'string' ? options.name : '';
      const name = Array.from(raw.normalize('NFC').replace(/[\p{C}]/gu, '').trim()).slice(0, 24).join('');
      const fit = describeLoadout(options?.loadoutId);
      if (!fit || fit.hangarOnly) throw new ServerError(400,'Select a departure fit. Additional outfits are available in the station hangar.');
      const seatKey = save ? saves.saveSeatKey(options?.sortieKey) : undefined;
      if (save && !seatKey) throw new ServerError(400,'This saved sortie requires browser storage. Enable storage and reload before joining.');
      return { canManageSettings,name: name || 'Pilot', loadoutId:fit.id, seatKey };
    }

    async onCreate(options) {
      useMonotonicRoomClock(this.clock);
      if(replayRoom){this.replayKey=options?.key;this.replayContexts=new Map();await this.setPrivate();return;}
      this.setup();
    }

    setup(replay) {
      if(entry)entry.room=this;
      this.region = replay?.region ?? createRegion();
      this.region.missionOnline=new Set();
      this.region.crewNotice=(pilot,line)=>{
        try{this.clients.find(c=>c.sessionId===pilot.id)?.send('comms',{name:'Wing operations',line});}
        catch(error){diagLog.serverError(error,'crewNotice');}
      };
      const registerMessage=this.onMessage.bind(this);
      this.onMessage=(type,handler)=>registerMessage(type,(client,...args)=>{
        // Each replay pilot has a context of their own; the starter's context (replayContext) owns the room.
        if(replayRoom && (!this.replayContext || this.replayContext.closed || !this.replayContexts.get(client.sessionId) || this.replayContexts.get(client.sessionId).closed))return;
        if(replayRoom && ['fullMomentum','aimAssist','testMode','mageTool','duel','exchange','tradeRequest','wingGift'].includes(type))return;
        // A replay rewinds mission state only: ports offer repair, rearm and the local fine, nothing that buys, sells or stores, and no loot is taken.
        // What it does not offer is refused with a reason, never in silence (owner 2026-12-27: "Clicking does nothing").
        if(replayRoom && type==='bondedStorage'){
          const seq=args[0]?.seq;
          client.send('bondedStorage',{available:false,ok:false,reason:'Outfits cannot be fitted or stored here. Return to the campaign first.',revision:0,items:[],options:{},count:0,lastSeq:0,...(Number.isSafeInteger(seq)&&{requestSeq:seq})});
          return;
        }
        if(replayRoom && type==='portOrder' && !['repair','rearm','settleWarrant'].includes(args[0]?.action)){
          refusePortOrder(locate(this.region,client.sessionId)?.pilots.get(client.sessionId),args[0],'Only repairs, ammunition and local fines are handled here. Return to the campaign for the rest.');
          return;
        }
        if(replayRoom && type==='lawOrder' && args[0]?.action==='takeLoot')return;
        if(replayRoom && type==='missionOrder' && (args[0]?.action==='accept'||String(args[0]?.action).startsWith('word')||args[0]?.runId!==this.replayContext.replay.checkpoint.sessionRunId))return;
        if(!replayRoom && replays?.parked(this,client) && type!=='campaignReplay')return;
        if(this.region.storageFatal){client.send('comms',{name:'Storage',line:'Save status is uncertain. Restart the host before continuing.'});return;}
        const result=handler(client,...args);
        if(replayRoom&&type==='missionOrder'){
          const replay=this.replayContext.replay;
          const run=replay.region.missionGraph.runs.find(r=>r.id===replay.checkpoint.sessionRunId);
          if(args[0]?.action==='abandon'&&run?.stage==='failure')this.replayContext.abandoned=true;
          replays.settle(this.replayContext);
        }
        return result;
      });
      this.onMessage('campaignReplay',(client,request)=>replays.order(this,client,request,replayRoom));
      this.region.get('epsilon').incidentSeed=incidentSeed;
      this.portIntelSent=new WeakMap();
      this.rosterSent=new WeakMap();
      this.partsSent=new WeakMap();// seat -> what it already has of the parts sent on change (sent-on-change.mjs)
      this.exchange=createExchange(this.region,save && (()=>save.commit(this.region)));
      this.onMessage('exchange',(client,order)=>this.exchange.order(client.sessionId,order));
      this.tradeRequests=createTradeRequests(this.region,this.exchange);
      this.onMessage('tradeRequest',(client,order)=>this.tradeRequests.order(client.sessionId,order));
      if(save) this.onMessage('wingGift',(client,order)=>save.gifts.order(this.region,client.sessionId,order));
      const checkpoint=save && (()=>save.commit(this.region));
      this.replayCheckpoint=checkpoint;
      configureDuels(this.region,checkpoint);
      this.onMessage('duel',(client,order)=>{
        const pilot=locate(this.region,client.sessionId)?.pilots.get(client.sessionId);
        if(!requestDuel(this.region,pilot,order))
          client.send('comms',{name:'Duel channel',line:'Order declined. Check the range, available credits and latest terms.'});
      });
      const incomingHail=attachFlightComms(this,checkpoint);
      attachRestrictedSystems(this.region);
      if(!replayRoom)attachRewardLedger(this.region,undefined,checkpoint);
      save?.restore(this.region);
      if(!replayRoom)attachMissionRewardAdapter(this.region);
      this.missions=attachMissionEngine(this,missionDefinitions,checkpoint);
      save?.migrateRegion?.(this.region,missionDefinitions);
      this.playtestLog=replayRoom?{tick(){}}:createPlaytestLog({env:hostEnv,definitions:missionDefinitions});
      // Diagnostic watchdog: client stall/error reports, slow ticks and slow save checkpoints go to logs/diag/<save>.jsonl.
      // Replays write there too: they share the process, so a slow replay stalls the campaign.
      const diagLog=createDiagLog({env:hostEnv,room:replayRoom?'campaign-replay':entry?.roomName??'epsilon'});
      this.diagLog=diagLog;// onDrop/onReconnect are methods outside this scope
      saves?.observeCheckpoints?.((ms,phases)=>diagLog.checkpoint(ms,phases));
      saves?.observeCommits?.(record=>diagLog.commit(record));
      this.onMessage('clientDiag',(client,records)=>diagLog.clientDiag(records,client.auth?.name,client.sessionId));
      // Result screen "How was it?" (optional): one play-log line. The log checks the values and that the run is this pilot's.
      this.onMessage('felt',(client,message)=>{
        const pilot=locate(this.region,client.sessionId)?.pilots.get(client.sessionId);
        if(pilot)this.playtestLog.felt?.(this.region,pilot,message);
      });
      attachBondedStorage(this,checkpoint);
      const applyMomentum=enabled=>{
        this.region.fullMomentum=enabled;
        for(const world of this.region.values())world.fullMomentum=enabled;
      };
      applyMomentum(this.region.fullMomentum===true);
      this.onMessage('fullMomentum',(client,enabled)=>{
        if(!mayManage(client) || typeof enabled!=='boolean' || enabled===this.region.fullMomentum)return;
        applyMomentum(enabled);
        save?.commit(this.region);
      });
      // Sticky-reticle aim assist is on unless the host turns it off; clients read it from state.
      this.onMessage('aimAssist',(client,enabled)=>{
        if(!mayManage(client) || typeof enabled!=='boolean' || enabled===(this.region.aimAssist!==false))return;
        this.region.aimAssist=enabled;
        save?.commit(this.region);
      });
      const setTestMode=enabled=>{
        this.region.testMode=enabled;
        for(const world of this.region.values())world.testMode=enabled;
      };
      setTestMode(this.region.testMode===true);
      this.onMessage('testMode',(client,enabled)=>{
        if(!mayManage(client) || typeof enabled!=='boolean' || enabled===this.region.testMode)return;
        setTestMode(enabled);
        save?.commit(this.region);
      });
      const prizeWorlds=[...this.region.values()];
      for (const world of prizeWorlds) world.randomPrize=()=>randomInt(100)/100;
      const commitPrize=save && (()=>save.commit(this.region));
      const prizes={...prizeLawContext,replay:replayRoom,onError:error=>diagLog.serverError(error,'hijack settlement')};
      const trainingRejections=new WeakMap();
      const trainingContext=pilot=>({
        aimAssist:this.region.aimAssist!==false,duel:duelView(this.region,pilot)?.status==='active',
        lifecycleSafe:this.region.missionOnline.has(pilot.legalId||pilot.id),
      });
      this.onMessage('pilotTechnique',(client,slot)=>{
        const world=locate(this.region,client.sessionId),pilot=world?.pilots.get(client.sessionId);
        if(!pilot)return;
        if(slot==='cancel'){cancelPilotTechnique(pilot);return;}
        if(!ACTIVE_SLOTS.includes(slot))return;
        const result=requestPilotTechniqueForWorld(world,pilot,slot,trainingContext(pilot));
        if(result.accepted){trainingRejections.delete(pilot);save?.commit(this.region);}
        else trainingRejections.set(pilot,{slot,reason:result.reason,until:Date.now()+2500});
      });
      this.onMessage('pilotTrainingAllocation',(client,request)=>{
        const world=locate(this.region,client.sessionId),pilot=world?.pilots.get(client.sessionId);
        if(!pilot)return;
        if(replayRoom){client.send('pilotTrainingAllocationResult',{ok:false,reason:'Training is unavailable during replay.'});return;}
        const before=pilot.account.training;
        const condition={shield:pilot.shield,maxShield:pilot.maxShield,capacitor:pilot.capacitor,maxCapacitor:pilot.maxCapacitor,cargoCapacity:pilot.cargoCapacity};
        const parkedPower=(pilot.account.parkedShips??[]).map(ship=>[ship,ship.shield,ship.capacitor]);
        const result=changeTrainingAllocation(pilot,request,{activeTechnique:!!pilotTechniqueView(world,pilot).technique});
        if(result.ok)try{
          const fit=resolvePilotLoadoutSafe(pilot);
          if(!fit)throw Error('Pilot fit unavailable');
          refreshTrainingPower(pilot,fit,before?.ranks,ship=>describeLoadout(ship.loadoutId,pilot.account.training?.ranks));
          save?.commit(this.region);
        }catch(error){
          if(before===undefined)delete pilot.account.training;else pilot.account.training=before;
          Object.assign(pilot,condition);
          for(const [ship,shield,capacitor] of parkedPower){
            if(shield===undefined)delete ship.shield;else ship.shield=shield;
            if(capacitor===undefined)delete ship.capacitor;else ship.capacitor=capacitor;
          }
          diagLog.serverError(error,'pilotTrainingAllocation');
          client.send('pilotTrainingAllocationResult',{ok:false,reason:'Saving failed. Try again.'});
          return;
        }
        client.send('pilotTrainingAllocationResult',result);
      });
      this.onMessage('mageTool',(client)=>{
        const world=locate(this.region,client.sessionId);
        if(!save && !world?.testMode)return;
        const pilot=world?.pilots.get(client.sessionId);if(!pilot)return;
        const before=structuredClone(pilot.account),hull=pilot.hull;
        if(!activateMageTool(pilot,Date.now(),world.testMode,world))return;
        try {save?.commit(this.region);} catch(error) {cancelEliteMageTool(pilot);pilot.account=before;pilot.hull=hull;throw error;}
      });
      this.onMessage('lawOrder',(client,order)=>{
        const world=locate(this.region,client.sessionId),pilot=world?.pilots.get(client.sessionId);
        // A pilot flown on a hyperspace lane acts in the instance's lane world (hyperspace-lane-world.mjs), where the sites' wrecks are.
        withLanePilot(this.region,world,pilot,(laneWorld,seat)=>dispatchLawOrder(laneWorld,seat,order,{commit:commitPrize,prizes,collect:member=>this.missions.collect(member)}));
      });
      this.onMessage('mine',(client,order)=>mine(locate(this.region,client.sessionId),client.sessionId,
        typeof order?.targetId==='string' ? order.targetId : undefined));
      this.onMessage('jumpRequest',(client,request)=>requestJump(locate(this.region,client.sessionId),client.sessionId,request,
        request?.group===true ? {lead:this.clients[0]===client,online:new Set(Array.from(this.clients,seat=>seat.sessionId))} : undefined));
      // One-click travel: the server plans the gate route, flies the ship to the first gate and keeps the course.
      this.onMessage('plotCourse',(client,request)=>plotCourse(locate(this.region,client.sessionId),client.sessionId,
        {destination:typeof request?.destination==='string' ? request.destination.slice(0,64) : undefined,
          safer:request?.safer===true,intercept:request?.intercept===true,manual:request?.manual===true}));
      this.onMessage('cancelCourse',client=>cancelCourse(locate(this.region,client.sessionId),client.sessionId));
      // On a hyperspace lane: leave at the next system (a ship cannot turn back or stop mid-leg).
      this.onMessage('hyperSkip',client=>requestHopSkip(locate(this.region,client.sessionId),client.sessionId));
      // Shift+X on the lane: a blind exit to a random point of the nearest route system (no payload to check; the sim validates the state).
      this.onMessage('hyperBeacon',client=>requestBeacon(locate(this.region,client.sessionId),client.sessionId));
      this.onMessage('hyperBlind',client=>requestBlindExit(locate(this.region,client.sessionId),client.sessionId));
      this.onMessage('hyperFollow',(client,id)=>flyWithWingmate(locate(this.region,client.sessionId),client.sessionId,typeof id==='string'?id:undefined));
      this.onMessage('hyperDropOut',client=>dropOutOfHyperspace(locate(this.region,client.sessionId),client.sessionId));
      this.onMessage('wingJumpReady',(client,ready)=>setWingJumpReady(locate(this.region,client.sessionId),client.sessionId,ready));
      this.onMessage('input', (client, intent) => {
        const world=locate(this.region,client.sessionId),pilot=world?.pilots.get(client.sessionId);
        setInput(world,client.sessionId,intent?.interact&&missionDepartureBlocked(this.region,pilot)?{...intent,interact:false}:intent);
      });
      this.onMessage('confirmRecovery',(client,generation)=>{
        if(confirmRecovery(locate(this.region,client.sessionId),client.sessionId,generation))save?.commit(this.region);
      });
      this.onMessage('portOrder', (client, order) => {
        const world=locate(this.region,client.sessionId);
        if (world) transactionalPortOrder(world.pilots.get(client.sessionId),order,world,
          {lead:!replayRoom && this.clients[0]===client},
          save?()=>save.commit(this.region):undefined,
          ()=>{this.region.storageFatal=true;this.broadcast('comms',{name:'Storage',line:'Retrofit save status is uncertain. Restart the host before continuing.'});});
      });
      this.setFixedTimestep(diagLog.timeTick(({ dt, tick: frame }) => {
        if(this.region.storageFatal){
          if(!this.storageFatalNotified){
            this.storageFatalNotified=true;
            // Unconfirmed actions are not in the stored campaign: the restart loads it without them (async commit).
            const line=save?.commitPending?'The campaign could not be saved. Your last actions were not stored and will be undone when the host restarts. Restart the host before continuing.':'Save status is uncertain. Restart the host before continuing.';
            this.broadcast('comms',{name:'Storage',line});
          }
          return;
        }
        // The campaign stands still while nobody is connected, and while every connected pilot is away in a mission replay (a replay is a
        // world of its own in this process). One pilot who stays behind, joins or comes back early sets it going again.
        if(this.clients.length?!replayRoom&&this.clients.every(seat=>replays?.parked(this,seat)):entry)return;
        const checkpointsBefore=save?.checkpointCount;
        // Every step is guarded (review SRV-1): a throw escaping this timer would shut the whole host down.
        try{this.exchange.tick();}catch(error){diagLog.serverError(error,'exchange.tick');}
        try{this.tradeRequests.tick();}catch(error){diagLog.serverError(error,'tradeRequests.tick');}
        if(this.region.storageFatal)return;
        // One bad seat or ship must not kill the host (owner crash 2026-11-28): log the stack and keep the loop running.
        for(const world of worldsOf(this.region))setPilotTrainingContext(world,trainingContext);
        try{tickRegion(this.region,dt,{note:diagLog.part});}catch(error){diagLog.serverError(error,'tick');}
        diagLog.phase('region');
        if(this.region.storageFatal)return;
        try{this.missions.tick(dt);}catch(error){diagLog.serverError(error,'missions.tick');}
        diagLog.phase('missions');
        if(replayRoom)replays.settle(this.replayContext);
        try{this.playtestLog.tick(this.region,dt);}catch(error){diagLog.serverError(error,'playtestLog.tick');}
        if(this.region.storageFatal)return;
        if(frame%15===0)for(const world of this.region.values())for(const pilot of world.pilots.values()){
          if(!this.region.missionOnline.has(pilot.legalId||pilot.id))continue;
          try{this.missions.collect(pilot);}catch(error){this.region.missionGraph.notice='Reward could not be saved. It will retry after reconnect.';}
          if(this.region.storageFatal)return;
        }
        try{tickDuels(this.region);}catch(error){diagLog.serverError(error,'duels');}
        for (const world of worldsOf(this.region)) try{advanceBoarding(world,commitPrize,undefined,prizes);}catch(error){diagLog.serverError(error,'boarding');}
        try{eachLaneWorld(this.region,world=>advanceBoarding(world,commitPrize,undefined,prizes));}catch(error){diagLog.serverError(error,'lane boarding');}
        if(frame%30===0)try{this.exchange.expire();}catch(error){diagLog.serverError(error,'exchange.expire');}
        diagLog.phase('other');
        if (frame % 2 === 0 && this.clients.length) {
          const onlinePilots=new Set(Array.from(this.clients,seat=>seat.sessionId).filter(id=>locate(this.region,id)));
          const snapshots=[];
          // One seat's snapshot throwing must not freeze that pilot silently or skip the others: log it with its stack.
          for(const seat of this.clients) try {
            const state=regionalState(this.region,seat.sessionId);
            if (!state) continue;
            // A pilot in a hyperspace ambush fight is held by a temporary combat world that is not in the region map.
            const world=locate(this.region,seat.sessionId);
            state.canManageSettings=mayManage(seat);
            if(this.playtestLog.enabled)state.playLog=true;// the result screen asks only when the answer is kept
            if(replayRoom){
              state.campaignReplay={active:true,runId:this.replayContext.runId};
              if(this.region.emptyPorts)state.emptyPort=true;
              // A follower's client shows who they are following (small text beside Leave replay).
              const own=this.replayContexts.get(seat.sessionId);
              if(own?.leader)state.campaignReplay.following=own.leader.client.auth?.name||own.leader.pilot.name;
            }
            state.serverTick=frame;
            // A commit that has waited on the database for more than 500 ms (normally 25-60 ms): the client shows "Saving…".
            if(save && save.commitWaitMs>SAVING_INDICATOR_MS)state.saving=true;
            state.fullMomentum=this.region.fullMomentum;
            state.aimAssist=this.region.aimAssist!==false;
            state.testMode=!!world.testMode;
            const pilot=world.pilots.get(seat.sessionId);
            try {projectPrizeLaw(state,world,pilot,prizes);}
            catch(error){diagLog.serverError(error,'prize flight options',seat.auth?.name);}
            const ownShip=state.pilots.find(ship=>ship.id===seat.sessionId);
            if(ownShip){
              if(pilot.hireHold)ownShip.hireHold=true;
              const rejection=trainingRejections.get(pilot);
              ownShip.training={...trainingView(pilot.account),...pilotTechniqueView(world,pilot),editable:!replayRoom,
                ...(rejection&&Date.now()<rejection.until&&{lastRejection:{slot:rejection.slot,reason:rejection.reason}})};
            }
            for(const visible of [...state.targets,...state.traffic]){
              if(!visible.lootManifest)continue;
              const source=[...world.targets,...world.traffic,...(world.ambientTraffic || [])].find(ship=>ship.id===visible.id);
              visible.lootManifest={...visible.lootManifest,items:visible.lootManifest.items.filter(item=>!source?.lootOwners?.[item.id] || source.lootOwners[item.id]===(pilot.legalId || pilot.id))};
            }
            if(this.clients[0]===seat && onlinePilots.size>1)state.wingJumpOptions=wingJumpOptions(world,pilot,onlinePilots);
            if (pilot.docked) {
              const port=world.privatePort ?? portById.get(pilot.portId);
              const lots=[...dealerLots(world,port,pilot),...(!replayRoom?dealerHonorLots(world,port,pilot):[])];
              if(lots.length)state.rareConsignments=lots;
              state.landingNews=landingNews(this.region,world,state);
            }
            state.dockingClosed=!!world.dockingClosed;
            state.tradeRestricted=!!world.tradeRestricted;
            if (pilot.docked && !world.tradeRestricted) state.marketStock=world.marketStock?.[pilot.portId] ?? {};
            state.exchange=this.exchange.view(seat.sessionId);
            const tradeRequest=this.tradeRequests.view(seat.sessionId);
            if(tradeRequest)state.tradeRequest=tradeRequest;
            state.duel=duelView(this.region,pilot);
            // Friendly-pilot roster (owner 2026-11-29): per recipient, hostile pilots left out. Sent when who/where/status changes and at
            // most about once a second otherwise (positions refresh); the client keeps the last one. Nothing is saved.
            {
              const roster=pilotRoster(this.region,seat.sessionId);
              const key=JSON.stringify(roster.map(({x,y,z,...rest})=>rest)),sent=this.rosterSent.get(seat),at=Date.now();
              if(!sent || sent.key!==key || at-sent.at>=1000){state.roster=roster;this.rosterSent.set(seat,{key,at});}
            }
            const incoming=incomingHail(seat,world);
            if(incoming)state.incomingHail=incoming;
            if(save) state.wingGifts=save.gifts.view(this.region,seat.sessionId);
            Object.assign(state,arrivals.urls(world,pilot));
            snapshots.push({seat,state,account:pilot.account,pilot});
          } catch(error){diagLog.serverError(error,'snapshot',seat.auth?.name);}
          for(const {seat,state,account,pilot} of snapshots) try {
            const intelKey=JSON.stringify([account.portIntelRevision ?? 0,account.patrons?.compact,account.patrons?.haven,patronsDeparted(this.region.missionGraph)]);
            if(this.portIntelSent.get(seat)!==intelKey) {
              state.portIntel=visiblePortIntel(this.region,account);
              const known=new Map();
              for(const {systemId} of state.portIntel)for(const edge of approachLinks(this.region,this.region.get(systemId),account))
                known.set(edge.to,edge);
              state.portAtlasLinks=[...known.values()];
              this.portIntelSent.set(seat,intelKey);
            }
            try {projectDealerIntel(this.region,seat,pilot,state);}
            catch(error){diagLog.serverError(error,'dealer intel',seat.auth?.name);}
            this.missions.project(pilot,state);
            if(!this.partsSent.has(seat))this.partsSent.set(seat,new Map());
            withoutSent(state,stateParts,this.partsSent.get(seat));
            const own=state.pilots.find(ship=>ship.id===seat.sessionId);
            if(own)withoutSent(own.account,accountParts,this.partsSent.get(seat));
            seat.send('state',state);
          } catch(error){
            this.partsSent.delete(seat);this.missions.resend(pilot);// the client did not get what this snapshot was marked as carrying
            diagLog.serverError(error,'project/send',seat.auth?.name);
          }
        }
        diagLog.phase('snapshots');
        // Timer and progress checkpoints serialize the whole campaign (about 2 MB, 6-9 ms; diag 2026-12-02). They run after the snapshots
        // are on the wire, on a snapshot frame, and never in a tick that already ran a checkpoint (a commit waits for PostgreSQL, 25-60 ms):
        // the next snapshot is due two frames later, and a tick never serializes the campaign twice.
        if(!this.region.storageFatal)
          try{save?.tick(this.region,frame,{hold:frame%2!==0 || save.checkpointCount!==checkpointsBefore});}catch(error){diagLog.serverError(error,'save.tick');}
        diagLog.phase('save');
      }), 30);
      // With patches disabled before a simulation interval exists, Colyseus
      // installs a fallback clock timer that consumes our accumulator's time.
      // Install the simulation clock first, then disable schema patches.
      this.patchRate = null;
    }

    // Colyseus calls this for an error thrown by a message handler, lifecycle method or timer. Log it and keep the room running
    // (review SRV-1); a storage failure still stops the room through region.storageFatal.
    onUncaughtException(error,methodName) {
      try{(this.diagLog??{serverError(e,where){console.error(where,e);}}).serverError(error,'room.'+methodName);}catch{}
    }

    onJoin(client) {
      if(replayRoom){
        const context=replays.consume(client.auth?.key,this.roomId);
        if(!context || (context.leader??context).key!==this.replayKey || context.closed)throw new ServerError(403,'Replay ticket is invalid or expired.');
        if(context.leader){
          // A follower joins the starter's replay; the starter always joins first, because followers are invited only after that.
          const lead=context.leader;
          if(lead.closed || lead.room!==this || !lead.replay)throw new ServerError(409,'The replay has already ended.');
          const result=replays.addFollower(context,client.sessionId);
          if(!result.ok){replays.finish(context);throw new ServerError(409,result.reason || 'Replay is no longer available.');}
          context.replay=lead.replay;context.replaySessionId=client.sessionId;context.room=this;this.replayContexts.set(client.sessionId,context);
          try{
            this.missions.admit(result.pilot);
            clearTimeout(context.timer);
          }catch(error){replays.finish(context);throw error;}
          return;
        }
        const result=replays.prepare(context,client.sessionId);
        if(!result.ok){replays.finish(context);throw new ServerError(409,result.reason || 'Replay is no longer available.');}
        context.replay=result;context.replaySessionId=client.sessionId;context.room=this;this.replayContext=context;this.replayContexts.set(client.sessionId,context);
        try{
          this.setup(result);
          const pilot=locate(this.region,client.sessionId)?.pilots.get(client.sessionId);
          if(!pilot)throw new ServerError(409,'Replay could not be started.');
          this.region.missionOnline.add(pilot.legalId||pilot.id);
          this.missions.admit(pilot);
          clearTimeout(context.timer);
        }catch(error){replays.finish(context);throw error;}
        // Everyone else connected to the origin world follows (up to 3), now that the replay region exists.
        try{replays.invite(context);}catch(error){console.error('Replay invite:',error);}
        return;
      }
      if(this.region.storageFatal)throw new ServerError(503,'Restart the host before continuing.');
      const {name,loadoutId,seatKey} = client.auth;
      if (save) {
        if (!save.join(this.region,client.sessionId,seatKey,name,loadoutId)) {
          throw new ServerError(409,'This saved pilot already has an active seat. Close the other tab, then allow up to '+reconnectHoldSeconds+' seconds for its link to expire before resuming.');
        }
      } else joinRegion(this.region,client.sessionId,name,loadoutId);
      const pilot=locate(this.region,client.sessionId).pilots.get(client.sessionId);
      pilot.legalId=storyKey(client);
      this.region.missionOnline.add(pilot.legalId);
      try{this.missions.admit(pilot);}catch(error){
        this.region.missionOnline.delete(pilot.legalId);
        try{if(!this.region.storageFatal)save?.leave(this.region,client.sessionId);}catch(leaveError){this.diagLog?.serverError(leaveError,'join-rollback-leave',client.auth?.name);}
        finally{removePilot(locate(this.region,client.sessionId),client.sessionId);}
        throw error;
      }
    }

    onDrop(client, code) {
      if(replayRoom){arrivals.clear(client.sessionId);replays.finish(this.replayContexts.get(client.sessionId),'connectionLost');return;}
      replays?.finishOrigin(this,client);
      try{this.diagLog?.seat('seat-drop',client.auth?.name,code);}catch{}
      this.region.missionOnline.delete(storyKey(client));
      if(this.region.storageFatal)return;
      this.portIntelSent.delete(client);this.rosterSent.delete(client);this.partsSent.delete(client);
      this.exchange.leave(client.sessionId);this.tradeRequests.leave(client.sessionId);arrivals.clear(client.sessionId);
      const world = locate(this.region,client.sessionId);
      if (world) {
        discardPrizeOffer(world.pilots.get(client.sessionId));
        disconnectDuel(this.region,world.pilots.get(client.sessionId));
        clearInput(world,client.sessionId);
        setWingJumpReady(world,client.sessionId,false);
      }
      if ([CloseCode.ABNORMAL_CLOSURE, CloseCode.GOING_AWAY, CloseCode.MAY_TRY_RECONNECT].includes(code)) {
        // Connections lost before the SDK finishes its join have no recoverable seat.
        this.allowReconnection(client, reconnectHoldSeconds).catch(() => {});
      }
    }

    onReconnect(client) {
      try{this.diagLog?.seat('seat-rejoin',client.auth?.name);}catch{}
      this.portIntelSent.delete(client);this.rosterSent.delete(client);this.partsSent.delete(client);
      if(this.region.storageFatal)throw new ServerError(503,'Restart the host before continuing.');
      const pilot=locate(this.region,client.sessionId)?.pilots.get(client.sessionId);
      if(!pilot)throw new ServerError(409,'The saved pilot is no longer available.');
      this.region.missionOnline.add(storyKey(client));
      try{this.missions.admit(pilot);}catch(error){this.region.missionOnline.delete(storyKey(client));throw error;}
    }

    onLeave(client) {
      if(replayRoom){arrivals.clear(client.sessionId);replays.finish(this.replayContexts.get(client.sessionId),'connectionLost');return;}
      replays?.finishOrigin(this,client);
      this.region.missionOnline.delete(storyKey(client));
      if(this.region.storageFatal)return;
      this.exchange.leave(client.sessionId);this.tradeRequests.leave(client.sessionId);arrivals.clear(client.sessionId);
      const world = locate(this.region,client.sessionId);
      if (!world) return;
      discardPrizeOffer(world.pilots.get(client.sessionId));
      disconnectDuel(this.region,world.pilots.get(client.sessionId));
      // A failed save must not leave a ghost ship in the world (review SRV-4): the pilot is always removed.
      try{save?.leave(this.region,client.sessionId);}
      catch(error){this.diagLog?.serverError(error,'leave',client.auth?.name);}
      finally{removePilot(world,client.sessionId);}
    }

    onDispose() {
      if(replayRoom){replays.finish(this.replayContext);return;}
      return save?.close();
    }
  };
}

/** `testStorage` (tests only): a function (saves module) => save, used instead of SQLite or PostgreSQL. */
export async function startHost(env = process.env, staticRoot = clientDist, {testStorage} = {}) {
  const { bind, port, origins, inviteHash } = hostSettings(env);
  const hostHash = env.B5_HOST_KEY ? hash(env.B5_HOST_KEY) : null;
  // ENG-8: log every content problem at boot. A content error never blocks the owner's host by default (content changes daily and
  // the fast test tier, content-validation.test.mjs, is the gate); B5_STRICT_CONTENT=1 makes errors refuse the start.
  try{assertContentValid();}catch(error){if(env.B5_STRICT_CONTENT==='1')throw error;console.error('Content validation:',error.message);}
  await access(join(staticRoot, 'index.html')).catch(() => {
    throw new Error('Build the flight client before starting the host.');
  });
  if (env.B5_PILOT_DATABASE_URL !== undefined && (!env.B5_PILOT_DATABASE_URL || !env.B5_DEV_SAVE)) {
    throw new Error('Set a PostgreSQL pilot database URL and a named save together.');
  }
  if (env.B5_IMPORT_SQLITE === '1' && !env.B5_PILOT_DATABASE_URL) {
    throw new Error('Set the PostgreSQL pilot database URL before importing a SQLite campaign.');
  }
  // Test only: force every hyperspace leg to be ambushed. Allowed on a temporary host (no named save, no database) and nowhere else.
  forceAmbush(forcedAmbushFromEnv(env));
  forceSites(forcedSitesFromEnv(env));
  const saves = env.B5_DEV_SAVE === undefined ? undefined : await import('./sortie-save.mjs');
  const save = testStorage && saves ? await testStorage(saves)
    : env.B5_PILOT_DATABASE_URL
    ? await saves.openPilotCampaign(env.B5_DEV_SAVE,env.B5_PILOT_DATABASE_URL,env.B5_IMPORT_SQLITE==='1')
    : saves?.openSortieSave(env.B5_DEV_SAVE);
  let catalog;
  try{
    if(env.B5_WORLDS==='1' && env.B5_PILOT_DATABASE_URL)catalog=await (await import('./world-catalog.mjs')).openWorldCatalog(env.B5_PILOT_DATABASE_URL,env.B5_DEV_SAVE,saves,save);
  }catch(error){await save?.close();throw error;}
  const arrivals=createArrivalPasses();
  const http = createServer({ requestTimeout: 10_000, headersTimeout: 5_000, maxHeaderSize: 8192 });
  const transport = new WebSocketTransport({
    server: http,
    maxPayload: 8*1024,
    beforeUpgrade(request) {
      const origin = origins.get(request.headers.get('host'));
      const url = new URL(request.url);
      if (!origin || request.headers.get('origin') !== origin || !socketPath.test(url.pathname)) {
        return new Response(null, { status: 403 });
      }
    },
  });
  const server = new Server({
    transport,
    greet: false,
    gracefullyShutdown: import.meta.main,
    express(app) {
      app.disable('x-powered-by');
      app.get('/game/arrival/:token',arrivals.serveArrival);
      app.get('/game/social/:token',arrivals.serveSocial);
      app.get('/game/health', (_request, response) => response.send('ready'));
      app.get('/game/sortie', (_request,response) => {
        response.set('Cache-Control','no-store').json({saved:Boolean(save),...(save?.roster && {pilotRoster:true}),...(catalog && {worlds:true})});
      });
      if(catalog){
        app.post([...worldRoutes],express.json({limit:'2kb'}),async(request,response)=>{
          const body=request.body,device=saves.saveSeatKey(body?.deviceKey);
          const remembered=save.roster.remembers(device);
          const privateHost=!!hostHash && acceptsInvite(hostHash,body?.hostKey);
          const manage=privateHost||save.roster.remembersHost(device);
          if(!remembered && !acceptsInvite(inviteHash,body?.invite))return response.status(403).json({error:'Server invite rejected.'});
          try{
            if(device && privateHost)save.roster.updateMembership(device,'rememberHost');
            else if(device && !remembered)save.roster.updateMembership(device,'remember');
            if(request.path.endsWith('/list'))return response.json({worlds:catalog.list(),canManage:manage});
            if(!manage)return response.status(403).json({error:'Host access is required to create or duplicate worlds.'});
            if(request.path.endsWith('/duplicate') && !body?.sourceId)return response.status(400).json({error:'Choose a source world to duplicate.'});
            const result=await catalog.create(body?.name,request.path.endsWith('/duplicate')?body?.sourceId:undefined,registerWorld);
            return response.status(201).json(result);
          }catch(error){return response.status(400).json({error:error.message});}
        },(_error,_request,response,_next)=>response.status(400).json({error:'Invalid world request.'}));
      }
      if (save?.roster) {
        const ipLimit = createRateLimiter(240,60_000), ownerLimit = createRateLimiter(30,60_000);
        app.post([...pilotRoutes],express.json({limit:'2kb'}),async (request,response)=>{
          const body = request.body;
          if (!ipLimit(request.ip ?? 'unknown')) return response.status(429).json({error:'Too many requests. Wait a moment.'});
          const accessSave=save;
          const selected=catalog && catalog.entries.get(body?.worldId ?? 'main');
          if(catalog && !selected)return response.status(404).json({error:'World not found.'});
          const worldSave=selected?.save ?? save;
          response.set('Cache-Control','no-store');
          const device = saves.saveSeatKey(body?.deviceKey);
          const remembered = device && accessSave.roster.remembers(device);
          const validInvite = acceptsInvite(inviteHash,body?.invite);
          const privateHost = !!hostHash && acceptsInvite(hostHash,body?.hostKey);
          const rememberedHost = !!hostHash && accessSave.roster.remembersHost(device);
          const owner = saves.saveSeatKey(body?.ownerKey);
          if (!owner) return response.status(400).json({error:'A valid owner key is required.'});
          if (!ownerLimit(owner)) return response.status(429).json({error:'Too many requests. Wait a moment.'});
          try {
            if (request.path.endsWith('/clear-memberships')) {
              if (!privateHost && !rememberedHost) return response.sendStatus(403);
              save.roster.updateMembership(null,'clear');
              await save.settled?.();// seat and membership changes answer only once stored (the tick never waits)
              return response.json({ok:true});
            }
            if (request.path.endsWith('/forget')) {
              if (remembered) save.roster.updateMembership(device,'forget');
              await save.settled?.();
              return response.json({ok:true});
            }
            if (!remembered && !validInvite) return response.status(403).json({error:'Campaign invite rejected.'});
            if (request.path.endsWith('/list')) {
              if (device && privateHost && !rememberedHost) save.roster.updateMembership(device,'rememberHost');
              else if (device && inviteHash && !remembered) save.roster.updateMembership(device,'remember');
              const hostAccess = rememberedHost || (!!device && privateHost);
              return response.json({...worldSave.roster.list(owner,body?.sortieKey),
                ...(device && (inviteHash || hostAccess) && {remembered:true}),...(hostAccess && {rememberedHost:true})});
            }
            if (request.path.endsWith('/claim')) {
              const pilot = worldSave.roster.claim(owner,body?.sortieKey);
              if (!pilot) return response.status(403).json({error:'No claimable legacy pilot matches this browser key.'});
              await worldSave.settled?.();
              return response.json({pilot});
            }
            const name = saves.pilotName(body?.name);
            const fit = typeof body?.loadoutId === 'string' && describeLoadout(body.loadoutId);
            if (!name || !fit || fit.hangarOnly) return response.status(400).json({error:'Enter a pilot name and select a departure ship.'});
            const pilot = worldSave.roster.create(owner,name,fit.id);
            if (pilot?.limit) return response.status(409).json({error:pilot.limit==='owner'?'This browser already has the most pilots it may keep ('+saves.MAX_PILOTS_PER_OWNER+').':'This campaign already has the most pilots it may hold ('+saves.MAX_PILOTS_PER_CAMPAIGN+').'});
            if (!pilot) return response.status(409).json({error:'You already have a pilot with this name.'});
            await worldSave.settled?.();
            return response.status(201).json({pilot});
          } catch (error) {
            console.error(error.message);
            return response.status(503).json({error:'The pilot campaign could not be saved.'});
          }
        },(_error,_request,response,_next)=>response.status(400).json({error:'Invalid pilot request.'}));
      }
      app.use('/game', (_request, response) => response.sendStatus(404));
      app.get('/', (_request, response) => response.sendFile('index.html', { root: staticRoot }));
      app.use(express.static(staticRoot, { dotfiles: 'deny', index: false, redirect: false }));
    },
  });
  // Replay tickets exist only in this host process. The origin connection remains the authority for
  // the parked seat; neither the ticket nor the disposable region can address a different pilot.
  const tickets=new Map(),contexts=new Map(),contextsByKey=new Map(),replayRooms=new Set();
  const replays={
    parked:(room,client)=>contexts.has(client),
    claim(ticket){
      const context=typeof ticket==='string' && tickets.get(ticket);
      if(!context || context.closed || Date.now()>context.expires)return false;
      return {key:context.key};
    },
    consume(key,roomId){
      const context=contextsByKey.get(key);
      if(!context || context.closed || context.roomId!==roomId || Date.now()>context.expires || tickets.get(context.ticket)!==context)return null;
      tickets.delete(context.ticket);return context;
    },
    withPilot(context,fn){
      context.world.pilots.set(context.client.sessionId,context.pilot);
      try{return fn();}finally{if(!context.closed)context.world.pilots.delete(context.client.sessionId);}
    },
    prepare(context,sessionId){return this.withPilot(context,()=>context.apartId?prepareApartFlight(context.origin.region,context.pilot,context.apartId,missionDefinitions,{sessionId}):prepareCampaignReplay(context.origin.region,context.pilot,context.runId,missionDefinitions,{sessionId}));},
    settle(context){
      if(!context || context.closed || context.settlement)return;
      const replay=context.replay,run=replay?.region.missionGraph.runs.find(r=>r.id===replay.checkpoint.sessionRunId);
      if(!run || !['success','failure'].includes(run.stage))return;
      if(replay.checkpoint.apart){
        for(const flown of [context,...(context.followers??[])])if(!flown.closed&&!flown.settlement)try{flown.settlement=settleApartFlight(flown.pilot,replay,flown.checkpoint);}
        catch(error){flown.settlement={ok:true,apart:true,status:run.stage,applied:false,reason:'The flight could not be saved.'};flown.origin.diagLog?.serverError(error,'apart flight settle');}
        return;
      }
      let preview;
      try{
        preview=this.withPilot(context,()=>projectCampaignReplay(context.origin.region,context.pilot,replay,missionDefinitions));
        if(context.abandoned){context.settlement={...preview,applied:false,reason:'The replay was abandoned; the official outcome is unchanged.'};return;}
        if(context.origin.region.storageFatal){context.settlement={...preview,applied:false,reason:'Campaign storage is unavailable; the official outcome was not updated.'};return;}
        const result=this.withPilot(context,()=>applyCampaignReplay(context.origin.region,context.pilot,replay,missionDefinitions,context.checkpoint));
        context.settlement={...preview,applied:result.applied,reason:result.reason};
      }catch{
        const uncertain=context.origin.region.storageFatal===true;
        const reason=uncertain?'Campaign save status is uncertain. Restart the host before continuing.':'Campaign storage could not be updated; the official outcome was not updated.';
        context.settlement={...preview,ok:!!preview?.ok&&!uncertain,applied:false,reason};
      }
    },
    finish(context,reason,returnLocation=false){
      if(!context || context.closed)return;
      context.closed=true;clearTimeout(context.timer);tickets.delete(context.ticket);contexts.delete(context.client);contextsByKey.delete(context.key);
      const lead=context.leader;
      // A follower always returns to the berth or spot they were parked at; only the starter imports the reached location.
      // A flight that stands apart from the campaign gives back the berth and the ship as they were.
      const apart=!!(context.apartId||lead?.apartId);
      if(lead||apart)returnLocation=false;if(!lead)replayRooms.delete(context.roomId);
      const live=context.origin.region,replay=context.replay?.region;
      const replayPilot=replay&&locate(replay,context.replaySessionId)?.pilots.get(context.replaySessionId);
      const place=replayPilot&&pilotPlace(replay,replayPilot);
      // In transit, the last reached lane node is the authoritative system. A missing replay
      // or live world falls back to the departure berth, as on an interrupted connection.
      const systemId=place?.kind==='system'?place.systemId:place?.near;
      const pilot=context.pilot;
      const candidate=returnLocation&&live.get(systemId);
      const allowed=candidate && travelAuthorized(live.missionGraph,pilot.account,candidate.permit);
      const port=allowed && replayPilot.docked && !candidate.dockingClosed && candidate.sites.find(site=>
        site.id===replayPilot.portId && site.kind==='port' && !site.destroyed && portById.get(site.id)?.systemId===candidate.systemId);
      const point=port?interactionPoint(port):allowed&&replayFlightArrival(candidate,pilot);
      const destination=point && ['x','y','z'].every(axis=>Number.isFinite(point[axis]))?candidate:null;
      if(destination){
        Object.assign(pilot,{docked:!!port,portId:port?.id??null,x:point.x,y:point.y,z:point.z,
            yaw:port?pilot.yaw:Math.PI,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,jump:null,course:null,gateStage:null,
            lockTarget:null,lockProgress:0});
      }
      (destination??context.world).pilots.set(context.client.sessionId,pilot);
      // The replay flew the real ship: bring back damage, ammunition, credits spent and fines paid; a ship lost there is lost for real.
      if(replayPilot&&!apart)try{
        const carried=replayCarryBack(pilot,replayPilot,destination??context.world);
        if(carried.error)context.origin.diagLog?.serverError(carried.error,'replay carry-back');
        if(carried.lost){pilot.hull=0;recoverFromNpcDefeat(destination??context.world,pilot);}
      }catch(error){context.origin.diagLog?.serverError(error,'replay carry-back');}
      context.origin.region.missionOnline.add(context.pilot.legalId||context.pilot.id);
      context.origin.portIntelSent.delete(context.client);context.origin.rosterSent.delete(context.client);context.origin.partsSent.delete(context.client);
      // Back in the shared world: rejoin any mission that started while they were away.
      try{context.origin.missions?.admit(context.pilot);}catch(error){context.origin.diagLog?.serverError(error,'replay return admit');}
      if(destination)try{context.checkpoint?.();}catch(error){context.origin.diagLog?.serverError(error,'replay return checkpoint');}
      try{context.client.send('campaignReplay',{action:'returned',ok:true,...(reason&&{reason})});}catch{}
      if(lead){
        // Only this pilot leaves the replay room; the replay goes on for the others.
        try{
          const seat=context.room?.clients.find(c=>c.sessionId===context.replaySessionId);
          const rw=replay&&locate(replay,context.replaySessionId);
          if(rw)removePilot(rw,context.replaySessionId);
          replay?.missionOnline.delete(context.pilot.legalId||context.pilot.id);
          if(seat)setTimeout(()=>{try{seat.leave();}catch{}},100).unref?.();
        }catch(error){context.origin.diagLog?.serverError(error,'replay follower leave');}
        return;
      }
      // The starter leaving ends the replay for everyone.
      for(const follower of context.followers??[])try{this.finish(follower);}catch(error){context.origin.diagLog?.serverError(error,'replay follower return');}
      if(context.room)setTimeout(()=>void context.room.disconnect(),100).unref?.();
    },
    addFollower(context,sessionId){return addReplayFollower(context.leader.replay,context.pilot,missionDefinitions,{sessionId});},
    // Park a pilot for a replay: out of the shared world and its missions, ticket in hand.
    park(room,context){
      const {client,pilot,world}=context;
      contexts.set(client,context);contextsByKey.set(context.key,context);tickets.set(context.ticket,context);
      room.region.missionOnline.delete(pilot.legalId||pilot.id);clearInput(world,client.sessionId);
      room.exchange.leave(client.sessionId);room.tradeRequests.leave(client.sessionId);disconnectDuel(room.region,pilot);
      world.pilots.delete(client.sessionId);
      context.timer=setTimeout(()=>this.finish(context),30000);context.timer.unref?.();
    },
    // Called once the starter is in the replay: every other pilot connected to the origin world follows, up to 3.
    invite(context){
      const room=context.origin,title=context.replay?.run?.title??'the mission';
      context.followers=[];
      for(const seat of room.clients){
        if(context.followers.length>=3)break;
        if(seat===context.client||contexts.has(seat))continue;
        const world=locate(room.region,seat.sessionId),pilot=world?.pilots.get(seat.sessionId);
        // Skip pilots who cannot be parked cleanly: no pilot yet, in a combat or hyperspace world, or holding cargo or a trade.
        if(!pilot||room.region.get(world.systemId)!==world||pilot.jump||pilot.hyper||pilot.account?.missionCargo||pilot.account?.encounterTransit||pilot.account?.tradeEscrow||!(pilot.hull>0)||pilot.trainingRecoverySeconds>0)continue;
        if(replayCargoReason(pilot,missionDefinitions.find(d=>d.id===context.replay.checkpoint.missionId)??{nodes:{}}))continue;
        const follower={key:randomBytes(24).toString('hex'),ticket:randomBytes(32).toString('hex'),origin:room,client:seat,world,pilot,runId:context.runId,checkpoint:room.replayCheckpoint,
          expires:Date.now()+30000,leader:context,follower:true,roomId:context.roomId};
        context.followers.push(follower);
        this.park(room,follower);
        try{seat.send('campaignReplay',{action:'start',ok:true,roomId:context.roomId,ticket:follower.ticket,following:context.client.auth?.name||context.pilot.name,title});}catch{}
      }
    },
    finishOrigin(room,client){const context=contexts.get(client);if(context?.origin===room)this.finish(context);},
    async order(room,client,request,isReplay){
      const action=request?.action,reply=data=>client.send('campaignReplay',{action,...data});
      if(isReplay){
        const context=room.replayContexts.get(client.sessionId);
        if(!context || context.closed || context.room!==room)return;
        if(action==='return'){reply({ok:true});this.finish(context,undefined,true);return;}
        if(action!=='preview')return reply({ok:false,reason:'Unknown replay action.'});
        if(context.replay?.checkpoint.apart){this.settle(context.leader??context);return reply(context.settlement??{ok:false,reason:'Finish the flight first.'});}
        // Settlement is today's rule, for the starter only: the overwrite is keyed to the starter's own last completed run and rewards.
        // A follower was never a member of that run, so they are never entitled to overwrite anything.
        if(context.leader)return reply({ok:false,reason:'You followed this replay. Only the pilot who started it can change the campaign outcome.'});
        try{
          this.settle(context);
          const result=context.settlement??this.withPilot(context,()=>projectCampaignReplay(context.origin.region,context.pilot,context.replay,missionDefinitions));
          reply(result);
        }catch{reply({ok:false,reason:'The campaign could not be updated. Your original flight remains at its berth.'});}
        return;
      }
      if(action==='cancel'){
        const context=contexts.get(client);
        if(!context || context.origin!==room)return reply({ok:false,reason:'No replay is open.'});
        const interrupted=request?.reason==='connectionLost';
        reply({ok:true});this.finish(context,interrupted?'connectionLost':undefined,!interrupted);return;
      }
      if(action==='library'){
        if(contexts.has(client))return reply({ok:false,reason:'Return from the current replay first.'});
        const pilot=locate(room.region,client.sessionId)?.pilots.get(client.sessionId);
        if(!pilot)return reply({ok:false,reason:'Your pilot is unavailable.'});
        try{return reply({ok:true,library:replayLibrary(room.region,pilot,missionDefinitions),apart:apartLibrary(room.region,pilot,missionDefinitions),finished:campaignFinished(room.region.missionGraph,missionDefinitions)});}
        catch{return reply({ok:false,reason:'The replay library is unavailable.'});}
      }
      if(action==='record'){
        const pilot=!contexts.has(client)&&locate(room.region,client.sessionId)?.pilots.get(client.sessionId);
        const record=pilot?campaignRecordFor(room.region,pilot,missionDefinitions,room.replayCheckpoint):null;
        return reply(record?{ok:true,record}:{ok:false,reason:'Finish the campaign to read this record.'});
      }
      if(action!=='start')return reply({ok:false,reason:'Unknown replay action.'});
      if(contexts.has(client))return reply({ok:false,reason:'A replay is already open.'});
      const world=locate(room.region,client.sessionId),pilot=world?.pilots.get(client.sessionId);
      const berth=world?.sites.find(site=>site.id===pilot?.portId);
      if(!pilot?.docked || !berth || berth.destroyed || berth.kind!=='port')return reply({ok:false,reason:'Dock at an open port before starting a replay.'});
      // Active missions no longer block a replay (co-op replay, owner 2026-12-05): with auto-join every pilot belongs to every active shared
      // mission, so that check blocked everyone online. Parking is a disconnect for the mission engine, and the pilot rejoins on return.
      // Mission cargo still blocks: it belongs to a run the parked ship cannot deliver.
      if(pilot.account.missionCargo)
        return reply({ok:false,reason:'Finish your active mission and deliver its cargo before starting a replay.'});
      const trade=room.tradeRequests.view(client.sessionId);
      if(pilot.account.tradeEscrow || room.exchange.view(client.sessionId) || trade?.incoming || trade?.outgoing)
        return reply({ok:false,reason:'Finish or cancel your current trade before starting a replay.'});
      const apartId=typeof request.missionId==='string'?request.missionId:'';
      let available;
      try{available=apartId?apartLibrary(room.region,pilot,missionDefinitions).some(row=>row.missionId===apartId):replayLibrary(room.region,pilot,missionDefinitions).some(row=>row.replayable===true&&row.runId===request.runId);}
      catch{return reply({ok:false,reason:'The replay library is unavailable.'});}
      if(!available)return reply({ok:false,reason:'Only your completed chapter missions can be replayed.'});
      const shortfall=apartId?replayCargoReason(pilot,missionDefinitions.find(d=>d.id===apartId)):replayStartReason(room.region,pilot,request.runId,missionDefinitions);
      if(shortfall)return reply({ok:false,reason:shortfall});
      if(!(pilot.hull>0)||pilot.trainingRecoverySeconds>0)return reply({ok:false,reason:'Your ship is wrecked. Repair or recover it before starting a replay.'});
      try{room.replayCheckpoint?.();}catch{return reply({ok:false,reason:'Your flight could not be saved. Try again.'});}
      const context={key:randomBytes(24).toString('hex'),ticket:randomBytes(32).toString('hex'),origin:room,client,world,pilot,...(apartId?{apartId}:{runId:request.runId}),checkpoint:room.replayCheckpoint,expires:Date.now()+30000};
      this.park(room,context);
      try{
        const listing=await matchMaker.createRoom('campaign-replay',{key:context.key});
        context.roomId=listing.roomId;context.room=matchMaker.getLocalRoomById(listing.roomId);replayRooms.add(listing.roomId);
        if(context.closed){replayRooms.delete(listing.roomId);await context.room?.disconnect();return;}
        reply({ok:true,roomId:listing.roomId,ticket:context.ticket});
      }catch{this.finish(context);reply({ok:false,reason:'The replay room could not be opened. Your flight is back at its berth.'});}
    },
  };
  const registeredRooms=new Set();
  async function registerWorld(entry){
    server.define(entry.roomName,createFlightRoom(hostHash,inviteHash,entry.save,saves,arrivals,entry.campaign,entry,save,env,replays));
    try{
      await matchMaker.createRoom(entry.roomName,{});
      registeredRooms.add(entry.roomName);
    }catch(error){server.removeRoomType(entry.roomName);throw error;}
  }
  if(!catalog)server.define('epsilon',createFlightRoom(hostHash,inviteHash,save,saves,arrivals,env.B5_CAMPAIGN_SEED ?? env.B5_DEV_SAVE ?? 'epsilon',undefined,save,env,replays));
  server.define('campaign-replay',createFlightRoom(null,null,undefined,undefined,arrivals,'replay',undefined,undefined,env,replays,true));
  try {
    await server.serverless();
    if(catalog)for(const entry of catalog.entries.values())await registerWorld(entry);
    else {await matchMaker.createRoom('epsilon',{});registeredRooms.add('epsilon');}
  } catch(error){
    await save?.close();await catalog?.close();
    await server.gracefullyShutdown(false,error);throw error;
  }
  http.once('close',()=>{void catalog?.close();});

  // Guard both Express and the built-in matchmaking router before reading any body.
  const dispatch = http.listeners('request');
  http.removeAllListeners('request');
  http.on('request', (req, res) => {
    const host = req.headersDistinct.host ?? [];
    const origin = req.headersDistinct.origin ?? [];
    const permittedOrigin = host.length === 1 && origins.get(host[0]);
    const reject = (status) => res.writeHead(status, { Connection: 'close' }).end();
    if (!permittedOrigin || origin.length > 1 || (origin.length === 1 && origin[0] !== permittedOrigin)) {
      return reject(403);
    }

    if (req.method === 'POST') {
      if (origin.length !== 1) return reject(403);
      const pilotRequest = (save?.roster && pilotRoutes.has(req.url)) || (catalog && worldRoutes.has(req.url));
      const joining=req.url.startsWith('/game/matchmake/joinOrCreate/') && registeredRooms.has(req.url.slice('/game/matchmake/joinOrCreate/'.length));
      const replayJoin=req.url.startsWith('/game/matchmake/joinById/') && replayRooms.has(req.url.slice('/game/matchmake/joinById/'.length));
      if (!pilotRequest && !joining && !replayJoin && !reconnectPath.test(req.url)) return reject(404);
      const length = Number(req.headers['content-length']);
      if (!Number.isSafeInteger(length) || length < 1 || req.headers['transfer-encoding']) return reject(400);
      if (length > 2048) return reject(413);
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') return reject(415);
      // joinOrCreate on the SDK always targets the room created at startup.
      if (!pilotRequest) req.url = req.url.slice('/game'.length).replace('/joinOrCreate/', '/join/');
    } else if ((req.method !== 'GET' && req.method !== 'HEAD') || !req.url.startsWith('/') || req.url.startsWith('//')) {
      return reject(404);
    }

    delete req.headers['x-forwarded-proto'];
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (req.method === 'POST') res.setHeader('Cache-Control', 'no-store');
    for (const listener of dispatch) listener.call(http, req, res);
  });

  const listening = once(http, 'listening');
  transport.listen(port, bind);
  try {
    await listening;
  } catch (error) {
    await server.gracefullyShutdown(false, error);
    throw error;
  }
  return { server, origins: [...origins.values()] };
}

if (import.meta.main) {
  const { origins } = await startHost();
  console.log(`Epsilon flight session listening at ${origins[0]}`);
}
