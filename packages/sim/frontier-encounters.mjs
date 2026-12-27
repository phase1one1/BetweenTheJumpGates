import {passingNames} from './contract-variety.mjs';
import {systemProfiles} from './galaxy-sortie.mjs';
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';
import {encounterPositionClear,encounterRouteClear,liveMissionTraffic,pendingAuthoredFleetEncounter} from './encounter-locations.mjs';
import {groupAlert,pilotHits,provokedPilot} from './npc-wing.mjs';
import {crewShip} from './npc-pilots.mjs';
import {shipSpeedScale} from './ship-speed.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {fleetFits,npcShipCount,shipBudgetFor,activeFleetContacts} from './faction-fleet.mjs';
import {frontierPatrolRadius,raiderProbability,securedRaiderChance} from './raider-encounters.mjs';
import {civilianEscortCovered,stepDistress} from './distress-rescue.mjs';
import {simRandom} from './sim-random.mjs';
import {eligibleSeasonIncidents,seasonTheme,seasonThemes,seasonIncidentMode} from './encounter-seasons.mjs';
import {worldRegions} from './world-region.mjs';
import {requestRouteClash} from './fleet-ops.mjs';
import {battleTheatre} from './battle-theatres.mjs';
import {localRouteLanes} from './route-clashes.mjs';
import {resolveSystemAuthority} from './system-authority.mjs';
import {civilianIncident,civilianTheme,civilianThemes,epsilonPassageBand} from './civilian-incidents.mjs';
import {callDue,callKind,freshCall,noteCall,noteCallHeard} from './call-variety.mjs';
import {planCivilianEscort,stepCivilianEscort,stepClinicReturn} from './civilian-escort.mjs';
import {chanceQuiet,holdCall} from './story-quiet.mjs';

const trafficInterval=45;
const quietRouteChance=.075;
const departureRecoveryChance=.155,departureSmugglingChance=.07,departureTheatreShare=.4;
// A result that is a call, not a raid, is kept this often on the frontier roll and on an arrival.
const callShare=.5;
// The established frontier risk and raid sizes saturate on the original survey scale.
const frontierRiskRadius=20000;
// A raider on a freighter that a pilot hits turns on that pilot for this long after the last hit, like a mission raider on its ward.
const provokeSeconds=10;
const raidSight=1600;
// A standalone flight has local radio only. A regional host can relay a call
// from the far side of a gate using the same encounter budget.
export const adjacentRescueDispatch=new WeakMap();
// Docking cancels a delayed gate opportunity. A genuine station departure
// starts a separate offer once the pilot clears the protected approach.
const lastPassage=new WeakMap();
const stationDepartures=new WeakMap();
const gateArrivals=new WeakMap();
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const radius=point=>Math.hypot(point.x,point.y,point.z);
const available=pilot=>!pilot.docked && !pilot.disabled && !pilot.jump && !pilot.trainingRecoverySeconds;
const protectedApproach=(world,pilot,kinds=['port','gate'])=>world.sites.some(s=>kinds.includes(s.kind) && range(s,pilot)<s.radius+650);
const onRoute=(world,pilot,lanes)=>lanes && world.gate && range(world.gate,pilot)<2600;
const freightLane=(world,seasonal)=>seasonal || world.campaignYear>=2258 && !world.dockingClosed &&
  world.systemId!=='epsilon' && world.systemId!=='markab' && !worldRegions.get(world)?.trainingReplay &&
  world.sites.some(site=>site.kind==='port' && !site.surface);
const localRoutesOpen=world=>world.campaignYear>=2258 && world.systemId!=='markab' && !world.tradeRestricted &&
  !world.dockingClosed && !worldRegions.get(world)?.trainingReplay;

export function noteStationDeparture(world,pilot,port){
  if(!localRoutesOpen(world))return;
  const lane=localRouteLanes(world).find(lane=>lane.port===port);
  if(!lane)return;
  const passage={world,dockCount:pilot.dockCount};
  lastPassage.set(pilot,passage);
  gateArrivals.delete(pilot);
  stationDepartures.set(pilot,{...passage,lane});
}

export function noteGateArrival(world,pilot){
  if(world.systemId!=='epsilon'||!localRoutesOpen(world)||pilot.replayBaseline)return;
  const [lane]=localRouteLanes(world);
  if(lane)gateArrivals.set(pilot,{world,dockCount:pilot.dockCount,lane});
}

function clearedPassage(world,passages){
  let cleared;
  for(const pilot of world.pilots.values()){
    const passage=passages.get(pilot);
    if(!passage)continue;
    // Docking, loss of control or leaving the system ends this passage.
    // All wingmates clearing in the same tick share one opportunity.
    if(passage.world!==world || passage.dockCount!==pilot.dockCount || !available(pilot)){
      passages.delete(pilot);
    }else if(!protectedApproach(world,pilot)){
      passages.delete(pilot);
      if(!cleared || !callDue(world,cleared.pilot)&&callDue(world,pilot))cleared={pilot,lane:passage.lane};
    }
  }
  return cleared;
}

function routeArrival(world,lanes,oldGateLanes){
  let arrival,theatre;
  for(const pilot of world.pilots.values()){
    const previous=lastPassage.get(pilot);
    if(previous && previous.world!==world)lastPassage.delete(pilot);
    if(previous?.world===world && previous.pending && previous.dockCount===pilot.dockCount){
      if(world.clash?.phase==='live'||world.clash?.phase==='abstract'||pilot.docked||pilot.jump||
        previous.year!==world.campaignYear||previous.theatre!==(theatre??=battleTheatre(world)))delete previous.pending;
      else if(!world.frontierEncounter && !(world.frontierClock<0) && available(pilot) &&
        !protectedApproach(world,pilot) && !arrival && !frontierOccupied(world) && !pendingAuthoredFleetEncounter(world)){
        arrival=previous.pending;
        delete previous.pending;
      }
      continue;
    }
    if(!available(pilot) || previous?.world===world && previous.dockCount===pilot.dockCount)continue;
    const gateEntry=onRoute(world,pilot,oldGateLanes) && !protectedApproach(world,pilot);
    let lane,closest=500;
    if(previous?.world!==world)for(const candidate of lanes){
      const {port,dx,dy,dz,length}=candidate;
      const x=pilot.x-port.x,y=pilot.y-port.y,z=pilot.z-port.z,along=x*dx+y*dy+z*dz;
      // Wider route eligibility at mid-lane lets a protected pilot see a
      // shoulder incident. Prefer the old gate roll anywhere it is legal.
      if(along<length*(gateEntry?.12:.38) || along>length*(gateEntry?.96:.62))continue;
      const distance=Math.hypot(x-along*dx,y-along*dy,z-along*dz);
      if(distance>=closest)continue;
      lane=candidate;closest=distance;
    }
    // Through traffic can turn for its next jump inside the protected gate
    // approach. Stage NPCs on the shoulder, never a raid inside the gate.
    if(!lane && !gateEntry && !(pilot.gateStage && previous?.world!==world && lanes.length && (theatre??=battleTheatre(world))))continue;
    lastPassage.set(pilot,{world,dockCount:pilot.dockCount});
    if(!arrival || gateEntry && !arrival.gateEntry || gateEntry===arrival.gateEntry && !callDue(world,arrival.pilot) && callDue(world,pilot))arrival={pilot,lane,gateEntry,
      battleLane:previous?.world!==world&&(lane??lanes[0])};
  }
  return arrival;
}

function routeOrigins(lane,pilot){
  const {port,length,dx,dy,dz,yaw}=lane;
  const center={x:port.x+.48*length*dx,y:port.y+.48*length*dy,z:port.z+.48*length*dz};
  const heading=Math.cos(pilot.yaw-yaw)>=0?yaw:yaw+Math.PI;
  const side=Math.sin(pilot.yaw-yaw)>=0?-1:1;
  return [1250*side,-1250*side,1750*side,-1750*side].map(offset=>({
    x:center.x+offset*Math.cos(yaw),y:center.y+220,z:center.z-offset*Math.sin(yaw),yaw:heading}));
}

// One shared roll per surveyed system. A wing flying together sees one event.
export function frontierProbability(pilot){
  const depth=Math.max(0,Math.min(1,(radius(pilot)-frontierPatrolRadius)/(frontierRiskRadius-frontierPatrolRadius)));
  const cargoRisk=raiderProbability(pilot.account);
  return depth ? cargoRisk+(1-cargoRisk)*.52*depth : 0;
}

function newShip(event,role,kind,hullId,name,position){
  const fit=fleetFits[hullId];
  const member={id:event.id+'-'+event.members++,frontierEventId:event.id,frontierRole:role,
    name,kind,hullId,...position,yaw:0,pitch:0,vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
    faction:['freighter','escort-receiver'].includes(role)?'civilian':'outlaw',status:'Cruising'};
  if(role==='escort-receiver'){
    member.motivation='Receive the escort handoff';
    member.flightPlan='Meet the escorted ship at the marked rendezvous';
  }else if(role==='freighter'){
    member.motivation='Deliver the consignment';
    member.flightPlan='Make for the gate under cover';
  }else if(role==='smuggler'){
    member.motivation='Run contraband through the outer belt';
    member.flightPlan=kind==='freighter'?'Reach the transfer gate':'Cover the runner’s departure';
  }else{
    member.motivation='Seize a cargo shipment';
    member.flightPlan='Intercept the carrier in the belt';
  }
  crewShip(member,member.faction);
  commissionCaptain(member,role==='smuggler'?'smuggler':role==='raider'?'pirate':'civilian',undefined,undefined,event.systemId);
  return member;
}

function rendezvousPoint(world,position,mode,heading,alongShoulder,protectLane=false){
  const breakout=mode==='breakout';
  const toward=breakout&&!alongShoulder?Math.atan2(world.gate.x-position.x,world.gate.z-position.z):heading;
  const distance=breakout?1650:mode==='escort'?850:480;
  for(const turn of [0,.55,-.55,1.1,-1.1,1.65,-1.65]){
    const yaw=toward+turn;
    const point={x:position.x+Math.sin(yaw)*distance,y:position.y+80,z:position.z+Math.cos(yaw)*distance};
    if((!protectLane||!protectedApproach(world,point)) && encounterRouteClear(world,position,point,protectLane?400:85))return point;
  }
}

export function launchFrontierEncounter(world,pilot,type,random=simRandom(world),relay=false,theme=null,route=null){
  if(world.frontierEncounter || !['raid','smuggling','distress'].includes(type))return;
  const sequence=(world.frontierSequence??0)+1;
  const event={id:world.systemId+'-frontier-'+sequence,systemId:world.systemId,type,members:0,attackerIds:[],remainingSeconds:120};
  const civilian=civilianIncident(theme);
  const mode=type==='distress' && (civilian?.mode??(route?.recovery?'recovery':seasonIncidentMode(theme)));
  if(theme && (type==='distress'||civilian))event.theme=theme;
  if(mode)event.mode=mode;
  const members=[];
  let origin=route?.origin??pilot;
  if(relay)event.relay='Babylon 5 Traffic Control';
  if(relay&&!route){
    // Traffic Control relays incidents on the east and west freight lanes. The
    // ships are clear of B5's long hull, the gate axis and the Kilo approach.
    const side=random()<.5?-1:1;
    origin={x:side*1900,y:160+random()*180,z:250+random()*550,yaw:side*Math.PI/2};
  }
  const angle=(origin.yaw||0)+(random()-.5)*1.8;
  // Near the survey boundary offset the entire group together; clamping each
  // fighter independently would pile their formation against the limit.
  const anchorScale=Math.min(1,(SYSTEM_RADIUS-1050)/Math.max(1,radius(origin)));
  const station=(forward,side,height)=>{
    const center={x:origin.x*anchorScale+forward*Math.sin(angle)+side*Math.cos(angle),
      y:origin.y*anchorScale+height,z:origin.z*anchorScale+forward*Math.cos(angle)-side*Math.sin(angle)};
    // Choose clear space above or below the approach when an ore body occupies the lane.
    for(const offset of [0,150,-150,300,-300,450,-450]){
      const candidate={...center,y:center.y+offset};
      const clear=route ? !route.nearby.some(other=>range(other,candidate)<400) : range(pilot,candidate)>135;
      if(clear && (!civilian||!protectedApproach(world,candidate)) && encounterPositionClear(world,candidate,route?120:65))return candidate;
    }
  };
  const {freighter:freighterName,calls}=passingNames(random(),{systemId:world.systemId,year:world.campaignYear??2258,culture:systemProfiles[world.systemId]?.culture});
  if(type!=='raid'){
    const bulk=type==='distress'?mode!=='breakout'&&civilian?.id!=='diplomatic-passage':random()<.35;
    const position=station(490,0,55);
    if(!position)return;
    const freight=newShip(event,type==='distress'?'freighter':'smuggler','freighter',bulk?'bulk-freighter':'cargo',
      civilian?.id==='medical-transfer'?'MV Aster Vale':civilian?.id==='diplomatic-passage'?'Courier Silver Laurel':
        (type==='distress'?freighterName:'Flagged runner '+freighterName.replace(/^MV /,'')),position);
    freight.status=type==='distress'?'Broadcasting distress':'Customs warrant · contraband courier';
    if(mode){
      if(mode==='escort'&&civilian){
        const job=planCivilianEscort(world,freight,event,route?.origin.yaw??angle,route?.nearby);
        if(!job)return;
        const receiver=newShip(event,'escort-receiver','freighter','cargo',job.receiverName,job.origin);
        receiver.faction=job.faction;
        receiver.status=job.kind==='clinic'?'Launching from Babylon 5':'Standing by at the outbound gate';
        job.receiverId=receiver.id;
        event.escort=job;
        event.rendezvous=job.waypoint;
        members.push(receiver);
      }else if(mode!=='inspection'){
        event.rendezvous=rendezvousPoint(world,position,mode,route?.origin.yaw??angle,!!route,!!civilian);
        if(!event.rendezvous)return;
      }
      if(mode==='recovery')Object.assign(freight,{disabled:true,status:'Drifting · drive offline',flightPlan:'Hold position for recovery'});
      else if(mode==='inspection')Object.assign(freight,{status:'Awaiting verification',flightPlan:'Hold position for inspection'});
      else Object.assign(freight,{status:mode==='escort'?'Awaiting escort':'Running for rendezvous',
        flightPlan:event.escort?'Meet '+event.escort.receiverName+' at '+event.escort.destinationName:'Reach the off-lane rendezvous'});
    }else if(route && type==='distress'){
      event.rendezvous=rendezvousPoint(world,position,'defense',angle);
      if(!event.rendezvous)return;
      freight.flightPlan='Hold clear of the shipping lane under attack';
    }
    event.freighterId=freight.id;members.push(freight);
    if(type==='smuggling'){
      const position=station(425,95,72);
      if(!position)return;
      const guard=newShip(event,'smuggler','escort','salt-jackal','Flagged escort '+calls[0],position);
      guard.status='Customs warrant · armed smuggling escort';
      members.push(guard);
    }
  }
  if(type!=='smuggling' && (mode==='breakout'||!mode)){
    const count=mode==='breakout'?1:type==='raid' && radius(pilot)>frontierRiskRadius*.75 && random()<.4?3:2;
    for(let i=0;i<count;i++){
      const position=station(700+65*i,(i%2?1:-1)*(145+35*i),50+38*i);
      if(!position)return;
      const ship=newShip(event,'raider','raider',i===0?'salt-jackal':'starfury',
        'Raider '+calls[i%calls.length],position);
      Object.assign(ship,{responseDelay:type==='distress'?(route?3:relay?28:mode==='breakout'?6:12)+i*4:4+i*2,alertSeconds:120,
        aggressor:type==='raid'?pilot.id:null,npcTarget:type==='distress'?event.freighterId:null,status:'Raider strike flight'});
      event.attackerIds.push(ship.id);members.push(ship);
    }
  }
  if((battleTheatre(world)||event.escort)&&npcShipCount(world,{includeIncoming:true})+members.length>shipBudgetFor(world.systemId,world.warLevel))return;
  world.frontierSequence=sequence;
  world.frontierEncounter=event;
  (world.raiders??=[]).push(...members);
  if(type==='raid')pilot.account.lawNotice='Multiple raider signatures closing on your ship.';
  if(type==='smuggling')pilot.account.lawNotice='Customs bulletin: confirmed smuggling convoy nearby. Seizure authorized.';
  if(type==='distress')stepDistress(world,event,0);
  noteCallHeard(world,event,members.find(ship=>ship.id===event.freighterId));
  return event;
}

function launchRouteOpportunity(world,pilot,lane,random){
  const smuggling=random()<.22;
  const theme=!smuggling && random()<.75 ? seasonTheme(world) : null;
  const recovery=!smuggling && !theme && random()<.55;
  return placeRouteOpportunity(world,pilot,lane,random,{smuggling,theme,recovery});
}

function launchQuietRouteOpportunity(world,pilot,lane,random){
  const theme=seasonTheme(world,'recovery');
  const smuggling=random()<(theme ? .35 : .5);
  const civilian=!smuggling&&!theme?civilianTheme(world,'assistance',random()):null;
  return placeRouteOpportunity(world,pilot,lane,random,{smuggling,theme:smuggling?null:theme??civilian,recovery:!smuggling,peaceful:true});
}

function rollStationDeparture(world,{pilot,lane},random){
  const roll=random();
  if(roll<departureRecoveryChance){
    const theme=seasonTheme(world,'recovery',roll/departureRecoveryChance);
    placeRouteOpportunity(world,pilot,lane,random,{theme,recovery:true,peaceful:true});
  }else if(roll<departureRecoveryChance+departureSmugglingChance){
    placeRouteOpportunity(world,pilot,lane,random,{smuggling:true,peaceful:true});
  }else if(roll<departureRecoveryChance+departureSmugglingChance+
      (battleTheatre(world)?.outlook.chance??0)*departureTheatreShare){
    requestRouteClash(world,lane,pilot);
  }
}

function rollEpsilonPassage(world,{pilot,lane},random){
  const roll=random();
  const band=epsilonPassageBand(roll,battleTheatre(world).outlook.chance);
  if(band==='security')requestRouteClash(world,lane,pilot);
  if(band==='quiet'||band==='security')return;
  const theme=civilianTheme(world,band,random());
  placeRouteOpportunity(world,pilot,lane,random,{theme,smuggling:theme.id==='customs',peaceful:true});
}

const callRow=theme=>({theme});
const fighting=call=>['attack','breakout'].includes(callKind(call));
// The other calls this system could make now. A peaceful offer has no attackers in it.
function callPool(world,random,peaceful){
  // Babylon 5 tells its seasonal stories through its own civilian families.
  const epsilon=world.systemId==='epsilon',calls=epsilon?[]:[{},...seasonThemes(world).map(callRow)];
  const occupied=resolveSystemAuthority(world.systemId,{year:world.campaignYear,belligerents:world.belligerents}).occupation;
  if(world.warLevel>0 || occupied)calls.push({recovery:true});
  else calls.push(...civilianThemes(world,random).map(callRow));
  return peaceful?calls.filter(call=>!fighting(call)):calls;
}

function placeRouteOpportunity(world,pilot,lane,random,{peaceful=false,...drawn}){
  if(!callDue(world,pilot))return;
  // A story without room here (an escort needs a clear route) makes way for another.
  const tried=[],told=call=>call.theme?.id??callKind(call);
  const others=()=>callPool(world,random,peaceful).filter(call=>!tried.includes(told(call)));
  for(let call=drawn;tried.length<3;call=undefined){
    const next=freshCall(pilot,call,others,random);
    if(!next)return;
    const event=placeCall(world,pilot,lane,random,next);
    if(event)return event;
    tried.push(told(next));
  }
}

function placeCall(world,pilot,lane,random,{smuggling,theme,recovery}){
  const civilian=civilianIncident(theme);
  const themeMode=seasonIncidentMode(theme);
  const count=smuggling || themeMode==='breakout'||civilian?.mode==='escort'?2:recovery || civilian || themeMode==='recovery'?1:3;
  if(npcShipCount(world,{includeIncoming:!!civilian})+count>shipBudgetFor(world.systemId,world.warLevel))return;
  const nearby=[...world.pilots.values()].filter(available).concat(world.traffic,world.ambientTraffic,world.raiders,world.targets,activeFleetContacts(world))
    .filter(other=>other&&!other.destroyed&&!other.inTransit);
  // Pick shoulders at admission, outside the pilot corridor and the gate
  // throat. Keep the previous scheduler's normal placement for off-lane rolls.
  for(const origin of routeOrigins(lane,pilot)){
    const event=launchFrontierEncounter(world,pilot,smuggling?'smuggling':'distress',random,world.systemId==='epsilon',theme,{origin,recovery,nearby});
    if(event)return event;
  }
}

export function frontierContactView(world,pilot){
  const event=world.frontierEncounter;
  if(!event || event.type==='distress' || !available(pilot) || event.type==='smuggling'&&holdCall(world,pilot,event.id,false))return null;
  const active=world.raiders.filter(ship=>ship.frontierEventId===event.id && !ship.disabled && !ship.destroyed && !ship.withdrawal);
  const target=event.type==='smuggling'?active.find(ship=>ship.id===event.freighterId):
    active.filter(ship=>ship.aggressor===pilot.id).sort((a,b)=>range(a,pilot)-range(b,pilot))[0];
  if(!target || range(pilot,target)>(event.relay?8000:5000))return null;
  if(event.type==='raid')return {id:event.id,targetId:target.id,name:target.name,heading:'Hostile intercept',
    line:target.name+' is closing on you. Break away or engage.'};
  return {id:event.id,targetId:target.id,name:target.name,heading:(event.relay??'Customs')+' · wanted convoy',
    ...(civilianIncident(event.theme)&&{family:civilianIncident(event.theme).id,title:event.theme.title}),
    line:'Customs to all pilots: seizure authorized on '+target.name+'. Armed escort with her, making for the gate.'};
}

function headForGate(ship){
  if(ship.withdrawal || ship.disabled || ship.destroyed)return;
  Object.assign(ship,{withdrawal:'approach',gateOffset:ship.flightCrew.phase*5-30,aggressor:null,npcTarget:null,
    alertSeconds:0,status:'Withdrawing to the jumpgate'});
}

function steer(ship,goal,speed,dt){
  const distance=range(ship,goal);
  if(distance<1){ship.vx=ship.vy=ship.vz=0;return;}
  const amount=Math.min(speed*shipSpeedScale,distance/dt);
  ship.vx=(goal.x-ship.x)*amount/distance;ship.vy=(goal.y-ship.y)*amount/distance;ship.vz=(goal.z-ship.z)*amount/distance;
  ship.yaw=Math.atan2(ship.vx,ship.vz);ship.pitch=Math.atan2(ship.vy,Math.hypot(ship.vx,ship.vz));
  ship.x+=ship.vx*dt;ship.y+=ship.vy*dt;ship.z+=ship.vz*dt;
}

export function releaseFrontierEncounter(world){
  const event=world.frontierEncounter;
  if(!event)return;
  // An unassisted drifting ship never became a boardable prize.
  if(event.mode==='recovery')world.raiders=world.raiders.filter(ship=>ship.id!==event.freighterId || !ship.disabled);
  if(event.escort?.receiverDeparted&&event.escort.kind==='clinic')
    world.raiders=world.raiders.filter(ship=>ship.id!==event.escort.receiverId);
  for(const ship of world.raiders)if(ship.frontierEventId===event.id)headForGate(ship);
  world.frontierEncounter=null;
  world.frontierClock=-60;
}

function frontierOccupied(world){
  if(world.frontierEncounter || world.tradeRestricted || world.storyClash || ['live','abstract'].includes(world.clash?.phase))return true;
  if(liveMissionTraffic(world))return true;
  // Disabled prizes can stay behind. Keep the moving frontier roster bounded
  // and let a transfer intercepted in this system finish on its own.
  let moving=0;
  for(const ship of world.raiders??[]){
    if(ship.disabled || ship.destroyed)continue;
    if((ship.transitEventId || ship.standingHunterFaction) && !ship.withdrawal)return true;
    if(ship.frontierEventId && ++moving>=4)return true;
  }
  return false;
}

// Where the live scheduler could accrue time toward a roll. The pacing report
// uses the same clearance and suppression checks as the scheduler.
export function frontierOpportunity(world,seasonal=eligibleSeasonIncidents(world).length>0,lanes=freightLane(world,seasonal)){
  if(frontierOccupied(world))return null;
  let pilot,relayPilot,caller,chance=0,callerRisk=0;
  for(const candidate of world.pilots.values()){
    if(!available(candidate))continue;
    if(world.systemId==='epsilon'&&callDue(world,candidate))relayPilot??=candidate;
    const route=onRoute(world,candidate,lanes);
    const laneRisk=world.warLevel>=1 ? .28 : seasonal ? .12 : .06;
    const risk=Math.max(frontierProbability(candidate),route?laneRisk:0);
    const calls=risk>callerRisk && callDue(world,candidate);
    if(risk<=chance && !calls || protectedApproach(world,candidate))continue;
    if(calls){caller=candidate;callerRisk=risk;}
    if(risk>chance&&!chanceQuiet(world,candidate)){pilot=candidate;chance=risk;}
  }
  // A raid finds the most exposed pilot, a call the most exposed one who is due a call.
  if(pilot)return {pilot,chance,relay:false,caller};
  // The relay only ever passes on calls, so it waits for a pilot who is due one.
  if(relayPilot)return {pilot:relayPilot,chance:.55*callShare,relay:true,caller:relayPilot};
  return null;
}

export function advanceFrontierEncounters(world,dt,move,random=simRandom(world)){
  if(dt<=0)return;
  const event=world.frontierEncounter;
  if(event)noteCallHeard(world,event,world.raiders?.find(ship=>ship.id===event.freighterId)??world.traffic.find(ship=>ship.id===event.freighterId));
  const before=world.frontierClock??0;
  // A miss or completed incident cools down through docking and travel. Only
  // the positive clock for a new periodic roll requires exposed flying time.
  if(!event && before<0)world.frontierClock=Math.min(0,before+dt);
  if(!event&&!world.pilots.size)return;
  const epsilon=world.systemId==='epsilon';
  const departure=clearedPassage(world,stationDepartures);
  const gateArrival=epsilon&&clearedPassage(world,gateArrivals);
  const passage=departure||gateArrival;
  if(passage && localRoutesOpen(world) && (!epsilon||battleTheatre(world)) &&
      (departure||before>=0) && !frontierOccupied(world) && !pendingAuthoredFleetEncounter(world) &&
      !world.raiders?.some(ship=>ship.kind==='raider' && ship.aggressor && !ship.disabled && !ship.destroyed && !ship.withdrawal)){
    if(epsilon){
      world.frontierClock=-30;
      rollEpsilonPassage(world,passage,random);
    }else rollStationDeparture(world,departure,random);
    return;
  }
  const seasonal=eligibleSeasonIncidents(world).length>0;
  const lanes=freightLane(world,seasonal);
  const local=localRoutesOpen(world);
  const arrival=!epsilon&&routeArrival(world,local?localRouteLanes(world):[],lanes);
  const theatre=arrival?.battleLane&&battleTheatre(world);
  if(arrival?.battleLane && (event || before<0 || frontierOccupied(world) || pendingAuthoredFleetEncounter(world))){
    if(!['abstract','live'].includes(world.clash?.phase) && theatre){
      const passage=lastPassage.get(arrival.pilot);
      // A deferred opportunity can only become an optional battle. Never
      // turn an old gate crossing into a personal attack after a contract.
      Object.assign(passage,{pending:{...arrival,gateEntry:false,lane:null,deferred:true},year:world.campaignYear,theatre});
    }
    if(!event)return;
  }
  if(!event){
    if(epsilon&&(world.dockingClosed||worldRegions.get(world)?.trainingReplay))return;
    if(before<0)return;
    let subject,caller,relay=false,preferredBattle;
    if(arrival){
      if(frontierOccupied(world)||pendingAuthoredFleetEncounter(world))return;
      // Preserve the old gate roll and its mix. The added chance on the real
      // lane only offers incidents the pilot is free to pass by.
      world.frontierClock=-30;
      const oldChance=world.warLevel>=1?.48:seasonal?.16:.07;
      const routeChance=world.warLevel>=1?.52:.43;
      const roll=random();
      subject=caller=arrival.pilot;
      // The theatre band starts at the upper edge of the ordinary route
      // chance and wraps. The existing gate lottery still gets its raid.
      preferredBattle=theatre&&(roll-routeChance+1)%1<theatre.outlook.chance;
      if(arrival.deferred && !preferredBattle)return;
      if(!arrival.gateEntry || roll>=oldChance){
        if(preferredBattle&&requestRouteClash(world,arrival.battleLane,subject))return;
        if(arrival.lane && roll<routeChance*callShare && launchRouteOpportunity(world,subject,arrival.lane,random))world.frontierClock=0;
        // Only use a slice of previously quiet outcomes. No extra admission roll, no
        // change to the chance of a personal raid, no reroll on redocking.
        if(arrival.battleLane && roll>=routeChance && roll<routeChance+quietRouteChance){
          if(arrival.lane && world.warLevel===0 &&
            !resolveSystemAuthority(world.systemId,{year:world.campaignYear,belligerents:world.belligerents}).occupation &&
            launchQuietRouteOpportunity(world,subject,arrival.lane,random))world.frontierClock=0;
        }
        return;
      }
    }else{
      const opportunity=frontierOpportunity(world,seasonal,lanes);
      if(!opportunity)return;
      ({pilot:subject,relay,caller}=opportunity);
      world.frontierClock=before+dt;
      const check=Math.floor(world.frontierClock/trafficInterval);
      if(check<1 || check===Math.floor(before/trafficInterval) || pendingAuthoredFleetEncounter(world))return;
      // Keep Traffic Control's timed relay on long flights and the normal
      // cargo risk in the outer system.
      if(random()>=opportunity.chance)return;
    }
    world.frontierClock=0;
    const roll=random();
    const nearFreight=seasonal || onRoute(world,subject,lanes);
    const baseRaid=nearFreight ? .2 : .38,baseSmuggling=nearFreight ? .35 : .68;
    const raid=securedRaiderChance(baseRaid,world.security);
    // Leave the interval and entry roll alone. Divide the remaining cases
    // between smuggling and distress using their normal relative weights.
    const smuggling=baseSmuggling+(raid-baseRaid)*(1-baseSmuggling)/(1-baseRaid);
    const type=relay?(roll<.35?'smuggling':'distress'):roll<raid?'raid':roll<smuggling?'smuggling':'distress';
    if(preferredBattle&&type!=='raid'&&requestRouteClash(world,arrival.battleLane,subject))return;
    if(type==='raid'&&chanceQuiet(world,subject))return;
    if(type!=='raid'){
      // Half of the calls stay silent, in the same proportion for both types. The relay's own chance is already halved.
      const [from,to]=type==='smuggling'?[raid,smuggling]:[smuggling,1];
      if(!relay && roll>=from+(to-from)*callShare || !caller || !callDue(world,caller))return;
      subject=caller;
    }
    const dispatch=relay && type==='distress' && adjacentRescueDispatch.get(world);
    if(dispatch && random()<.25 && dispatch(subject,random)){
      noteCall(world,subject,{});
      world.frontierClock=-60;
      return;
    }
    const drawn={smuggling:type==='smuggling',theme:seasonal && type==='distress' && random()<.75 ? seasonTheme(world) : null};
    const theme=type==='distress'?freshCall(subject,drawn,()=>[{},...seasonThemes(world).map(callRow)],random).theme:null;
    launchFrontierEncounter(world,subject,type,random,relay,theme);
    return;
  }
  if(event.mode==='recovery'){
    const drifting=world.raiders.find(ship=>ship.id===event.freighterId && !ship.destroyed);
    if(drifting){
      if(event.rescue?.assisted){
        drifting.disabled=false;drifting.status='Drive restarted · awaiting rescue handoff';
        drifting.flightPlan='Await the rescue handoff, then depart';
        drifting.vx=drifting.vy=drifting.vz=0;
      }else if(event.rendezvous)steer(drifting,event.rendezvous,4,dt);
    }
    return;
  }
  if(event.mode==='escort'){
    if(event.escort){
      const job=event.escort;
      const ship=world.raiders.find(row=>row.id===event.freighterId);
      const receiver=world.raiders.find(row=>row.id===job.receiverId);
      if(job.phase==='complete'&&job.kind==='clinic'){
        if(ship)headForGate(ship);
        stepClinicReturn(event,receiver,dt,steer);
      }else if(job.phase==='onward'){
        if(ship)headForGate(ship);
        if(receiver&&job.kind==='clinic')stepClinicReturn(event,receiver,dt,steer);
      }else{
        job.elapsed=(job.elapsed??0)+dt;
        const ward=ship??(job.phase==='departing'?receiver:null);
        const covered=ward&&civilianEscortCovered(world,event,ward,dt);
        stepCivilianEscort(world,event,ship,receiver,dt,covered,steer,headForGate);
      }
      return;
    }
    const ship=world.raiders.find(row=>row.id===event.freighterId && !row.destroyed && !row.disabled);
    if(ship && !event.extracted){
      const covered=civilianEscortCovered(world,event,ship);
      ship.status=covered?'Making for the rendezvous':'Holding for escort';
      if(covered){
        steer(ship,event.rendezvous,24,dt);
        if(range(ship,event.rendezvous)<1)event.extracted=true;
      }else ship.vx=ship.vy=ship.vz=0;
    }
    return;
  }
  if(event.mode==='inspection')return;
  const ships=world.raiders.filter(s=>s.frontierEventId===event.id && !s.disabled && !s.destroyed && !s.withdrawal);
  event.remainingSeconds=Math.max(0,event.remainingSeconds-dt);
  if(event.type!=='distress' && (!ships.length || !event.remainingSeconds)){releaseFrontierEncounter(world);return;}
  const freight=ships.find(c=>c.id===event.freighterId)??world.traffic.find(c=>c.id===event.freighterId && c.hull>0 && !c.destroyed);
  const attacker=event.type==='smuggling' && ships.find(c=>c.aggressor)?.aggressor;
  const flying=[...world.pilots.values()].filter(available);
  for(const ship of ships){
    if(ship.kind==='freighter'){
      if(event.mode==='breakout' && event.rendezvous){
        steer(ship,event.rendezvous,24,dt);
        if(!event.extracted && range(ship,event.rendezvous)<1){
          event.extracted=true;
          ship.status='At off-lane rendezvous';
          for(const pursuer of ships)if(event.attackerIds.includes(pursuer.id))headForGate(pursuer);
        }
        continue;
      }
      // A champion freighter has a real defensive battery. If a pilot attacks
      // it, let the existing alert AI defend before resuming its flight plan.
      if(ship.captainTier==='champion' && ship.aggressor && move(world,ship,dt))continue;
      if(ship.frontierRole==='smuggler' && attacker){headForGate(ship);continue;}
      // A run for the gate ends at its protected approach: no raid goes on inside it. The runner leaves at once. A freighter has
      // reached safety, so its raiders break off and it waits there for its rescue crew, clear of the gate throat.
      if(!event.rendezvous && protectedApproach(world,ship,['gate'])){
        ship.vx=ship.vy=ship.vz=0;
        if(event.type!=='distress')headForGate(ship);
        else for(const pursuer of ships)if(event.attackerIds.includes(pursuer.id))headForGate(pursuer);
        continue;
      }
      if(event.type!=='distress' || ships.some(s=>s.frontierRole==='raider'))
        steer(ship,event.rendezvous??world.gate,ship.frontierRole==='smuggler'?38:18,dt);
      else ship.vx=ship.vy=ship.vz=0;
      continue;
    }
    if(ship.withdrawal)continue;
    if(attacker){ship.aggressor=attacker;ship.alertSeconds=60;}
    if(ship.aggressor && (!world.pilots.has(ship.aggressor) || !available(world.pilots.get(ship.aggressor))))ship.aggressor=null;
    if(ship.frontierRole==='raider' && event.type==='distress'){
      const foe=provokedPilot(world,ship,flying,true,provokeSeconds,dt);
      if(foe){
        if(ship.aggressor!==foe.id)ship.responseDelay=.75;
        ship.aggressor=foe.id;ship.npcTarget=null;
      }else ship.aggressor=null;
    }
    if(ship.frontierRole==='raider' && !ship.aggressor && !ship.npcTarget){
      // The strike flight fights as one group: a pilot any of them sees, or is hit by, is every raider's target (npc-wing.mjs).
      const closest=event.type==='raid' && groupAlert(ships.filter(mate=>mate.frontierRole==='raider'),{
        hitBy:mate=>pilotHits(world).get(mate.id)?.filter(available),sees:mate=>flying.filter(p=>range(p,mate)<raidSight&&!chanceQuiet(world,p))})
        .contacts.sort((a,b)=>range(a,ship)-range(b,ship))[0];
      if(closest)ship.aggressor=closest.id;
      else if(event.type==='distress' && freight)ship.npcTarget=freight.id;
      else {headForGate(ship);continue;}
    }
    if(ship.aggressor || ship.npcTarget){
      const start={x:ship.x,y:ship.y,z:ship.z};
      // Fighters' ordinary attack runs can fly through a bulk freighter. Hold a
      // firing stand-off while attacking it; pilot dogfights keep their normal tactics.
      ship.alertSeconds=120;move(world,ship,dt,event.type==='distress' && ship.npcTarget ? {strafe:false,preferred:500,matchVelocity:true} : undefined);
      for(const axis of ['x','y','z'])ship['v'+axis]=(ship[axis]-start[axis])/dt;
    }else if(freight){
      const theta=freight.yaw+Math.sin(world.tick/160+ship.flightCrew.phase)*.18;
      steer(ship,{x:freight.x+82*Math.cos(theta),y:freight.y+30,z:freight.z-82*Math.sin(theta)},55,dt);
    }else headForGate(ship);
  }
}
