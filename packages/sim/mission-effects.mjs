// Node effect dispatch split out of mission-scenarios.mjs (no behaviour change): spawn, transit, retarget, cargo, credits, flags and the rest.
import {neighbors,systemNames} from './galaxy-sortie.mjs';
import {isEscortWard} from './escort-ward.mjs';
import {runOpposition} from './combat-rank-scaling.mjs';
import {joinedFrom,planWaves,waveDue} from './mission-waves.mjs';
import {holdForWing,queueWing,stepMissionDecks,transferWing} from './mission-carriers.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {applyCampaignZones} from './campaign-era.mjs';
import {fleetFits,currentHullId} from './faction-fleet.mjs';
import {unknownHulls} from './fleet-roster.mjs';
import {formationSlots} from './formations.mjs';
import {applyDistrict,isGroundBuilding,raiseBuilding} from './ground-building.mjs';
import {clearFleetSpawn} from './fleet-clearance.mjs';
import {pilotSystemId} from './regional.mjs';
import {stageContactEffect,stageAccessEffect} from './consequences.mjs';
import {stageGrant} from './mission-grants.mjs';
import {stagePsiHeatEffect,syncPsiYear} from './psi-heat.mjs';
import {breakCompact} from './compact-break.mjs';
import {stageCompactEnd} from './mission-compact-end.mjs';
import {authorizedLocation} from './location-access.mjs';
import {testMissionPredicate} from './mission-graph.mjs';
import {BREAK_OFF_HULL_FRACTION} from './npc-engagement.mjs';
import {oppositeSlot,wardArrivalPose} from './ward-gate.mjs';
import {abreastLanes,columnPlaces,spawnLanes} from './convoy-lanes.mjs';
import {arrivalPose,runHeading} from './gate-run.mjs';
import {arrivalMode} from './mission-transit.mjs';
import {addLocalEffect,effectText} from './local-effects.mjs';
import {rememberOutcome} from './mission-outcomes.mjs';
import {joinArrival,orderSharedDeparture} from './mission-shared-point.mjs';
import {beginVortexArrival,beginJumpOut,markMissionDeparted} from './jump-fx.mjs';
import {startBodyStrike} from './body-strike.mjs';
import {startChargeBeam} from './charge-beam.mjs';
import {changeStandoff} from './mission-standoff.mjs';
import {setStationLights} from './station-lights.mjs';
import {applyCripple,wardSpec} from './mission-cripple.mjs';
import {applyCount} from './mission-counter.mjs';
import {startScriptedStrike} from './scripted-strike.mjs';
import {detonateRocks} from './mission-asteroid-blast.mjs';
import {destroyShip} from './ship-destruction.mjs';
import {startHailBurst} from './hail-burst.mjs';
import {startStationEffect} from './station-breakup.mjs';
import {applyBattleDamage,DISABLED_DAMAGE} from './battle-damage.mjs';
import {missionActions,objectiveVerb} from './mission-objective-lines.mjs';
import {leafObjectives,missionRoles,optionalOpen} from './mission-detection.mjs';
import {missionPilotKey,missionPilots,findMissionEntities,cargoPickupPilot,landCargo} from './mission-entities.mjs';
// Rank-scaled intercept and strike contracts: their marked attackers break off below BREAK_OFF_HULL_FRACTION and run for the jumpgate.
// The contract fails when the marked leader, or more than half the marked ships, get away (mission-system.mjs objectiveResult).
const FLEEING_CONTRACTS=new Set(['intercept','strike']);
const MISSION_FLEE_SPEED=90;// m/s before the ship-speed scale, the attackers' own pace
const fleesInContract=(run,effect,spec)=>Boolean(effect.hostile&&spec.role==='attacker'&&!spec.standFast&&run.definitionSnapshot?.contract?.rankScaled&&FLEEING_CONTRACTS.has(run.definitionSnapshot.contract.variant));
function random(seed){
  let value=2166136261;
  for(const char of seed)value=Math.imul(value^char.charCodeAt(0),16777619);
  return (value>>>0)/4294967296;
}
// How long an attacker holds its fire on the ward: `remaining` counts from a pilot's arrival, `wait` is the longest it waits for one.
const escortStaging=effect=>({remaining:effect.escortGraceSeconds,arrived:false,...(effect.escortWaitSeconds!==undefined&&{wait:effect.escortWaitSeconds})});
const roleCache=new WeakMap();
function roleTable(definition){
  if(!definition)return new Map();
  let table=roleCache.get(definition);if(!table){table=missionRoles(definition);roleCache.set(definition,table);}
  return table;
}
// Groups that matter only to an optional scan: they get their mark in the step that offers it, not while the pilot can do nothing with them.
const laterCache=new WeakMap();
function scanOnly(definition,group){
  if(!definition)return false;
  let groups=laterCache.get(definition);
  if(!groups){const without=missionRoles(definition,{optionalScans:false});groups=new Set([...roleTable(definition).keys()].filter(key=>!without.has(key)));laterCache.set(definition,groups);}
  return groups.has(group);
}
const actionCache=new WeakMap();
function actionTable(definition){
  if(!definition)return new Map();
  let table=actionCache.get(definition);if(!table){table=missionActions(definition);actionCache.set(definition,table);}
  return table;
}
// The groups a mission needs alive: every ship that one of its objectives disables, boards or takes something from.
const aliveCache=new WeakMap();
function wantedAlive(definition){
  if(!definition)return new Set();
  let groups=aliveCache.get(definition);
  if(!groups){
    groups=new Set(Object.values(definition.nodes??{}).flatMap(node=>[...leafObjectives(node.objective),...leafObjectives(node.optional?.objective)]).filter(item=>['disable','board','recover'].includes(item.type)).map(item=>item.group));
    aliveCache.set(definition,groups);
  }
  return groups;
}
// What the running step wants done with a group, or undefined when it doesn't name it.
function stepVerb(run,group){
  const node=run.definitionSnapshot?.nodes?.[run.node];
  return objectiveVerb([...leafObjectives(node?.objective),...(optionalOpen(node,run)?leafObjectives(node.optional.objective):[])].find(item=>item.group===group&&objectiveVerb(item)));
}
// The running step wants something of this group later on (an optional goal with `after`): until then its ships are only targets.
const notYet=(run,group)=>{const node=run.definitionSnapshot?.nodes?.[run.node];return node?.optional?.after!==undefined&&node.optional.objective.group===group&&!optionalOpen(node,run);};
// A ship says what the running step wants of it; a step that doesn't name it leaves the verb of the first step that does.
function missionMarks(run,group,role,shipRole){
  if(!role||shipRole==='set-piece'||scanOnly(run.definitionSnapshot,group)&&!stepVerb(run,group))return {};
  const action=role==='target'&&(stepVerb(run,group)??(notYet(run,group)?undefined:actionTable(run.definitionSnapshot).get(group)));
  return {missionRole:role,...(action&&{missionAction:action})};
}
// A step that takes a hit on a group as a turn of the story (a failure branch with `turn` on `groupDamaged`) leaves it to the pilot whether to
// fire on it: those ships carry `missionOpenFire`, and firing on them is no crime (npc-engagement.mjs deliberateAttack).
const openFire=(run,group)=>!!run.definitionSnapshot?.nodes?.[run.node]?.failureBranches?.some(branch=>branch.turn&&branch.when?.groupDamaged===group);
const unhurt=ship=>ship.hull+(ship.armor??0)+(ship.shield??0)>=(ship.maxHull??0)+(ship.maxArmor??0)+(ship.maxShield??0)-1e-3;
// Whether a step that can still come names a group.
function wantedLater(run,group){
  const nodes=run.definitionSnapshot?.nodes??{},seen=new Set(),open=[run.node];
  while(open.length){
    const id=open.pop(),node=nodes[id];if(!node||seen.has(id))continue;
    seen.add(id);
    if([...leafObjectives(node.objective),...leafObjectives(node.optional?.objective)].some(item=>item.group===group&&objectiveVerb(item)))return true;
    open.push(...[node.onSuccess,node.onFailure,...(node.branches??[]).map(b=>b.next),...(node.failureBranches??[]).map(b=>b.next),...(node.choices??[]).map(b=>b.next)].filter(next=>typeof next==='string'));
  }
  return false;
}
// A new step can want something else from a ship already out there: first scanned, then disabled; or disabled in one branch and destroyed in the other.
// `opened`: the event that has just fired; an optional goal that waited for it (`after`) now names its ships.
export function markStep(region,run,opened){
  const optional=run.definitionSnapshot?.nodes?.[run.node]?.optional;
  if(opened!==undefined&&optional?.after!==opened)return;
  for(const group of Object.keys(run.groups??{})){
    // Once he has fired, the shots still in the air change nothing: the mark stays on a ship that was hit under it.
    const open=openFire(run,group);
    for(const ship of findMissionEntities(region,run,group))if(open)ship.missionOpenFire=true;else if(ship.missionOpenFire&&unhurt(ship))delete ship.missionOpenFire;
    const verb=stepVerb(run,group);
    // Scanned, stopped, and named by no step from here on: nobody wants anything more from it.
    if(!verb&&!wantedLater(run,group))for(const ship of findMissionEntities(region,run,group))if(ship.missionAction==='Scan'&&ship.disabled){delete ship.missionAction;delete ship.missionRole;}
    if(!verb)continue;
    for(const ship of findMissionEntities(region,run,group)){
      if(scanOnly(run.definitionSnapshot,group)&&!ship.missionRole&&!ship.destroyed){ship.missionRole='target';ship.missionAction=verb;}
      if(verb==='Recover')ship.missionAction=verb;// also on a ship that was protected until it was crippled
      if(ship.missionRole==='target'&&(ship.missionAction||opened!==undefined&&group===optional.objective.group))ship.missionAction=verb;
      if(verb==='Destroy')delete ship.takeAlive; // nobody wants this one alive any more
    }
  }
}
// Spawns `specs` as one wing of a group at `position` (the whole group is one wing unless mission-waves.mjs splits it); `first` is the group's next ordinal.
function spawnWing(run,effect,world,specs,ids,first,position,role,hostileReleased=false,suffix=''){
  const staged=!!effect.hostileOnRelease&&!hostileReleased,hostile=!!effect.hostile&&!staged;
  const slots=formationSlots(specs.map(spec=>currentHullId(spec.hullId)),effect.formation==='line'?'line':'wedge',0,null,false,true);
  for(const [index,spec] of specs.entries()){const ordinal=first+index;
    const hullId=currentHullId(spec.hullId),fit=fleetFits[hullId],id=run.id+':'+effect.group+':'+ordinal+suffix;
    const phase=random(id)*Math.PI*2;
    const spacing=-35+slots[index].x,trail=slots[index].t; // the leader keeps its historical 35 m offset; a lone ship is placed exactly as before
    const [x,y,z]=position;
    // A friendly spawn bound to a hostile group is support (kind 'escort', which carries its hull's guns); other friendlies are unarmed.
    const ship={id,name:spec.name || fit.name,kind:hostile?'raider':staged||effect.carrierGroup||effect.attackGroup||effect.defendGroup||effect.route?.batteriesOnly||effect.route?.holdWeapons?'escort':'freighter',
      hullId,x:x+spacing,y:y+Math.sin(phase)*14+slots[index].y,z:z+trail,yaw:0,pitch:0,roll:0,
      // The crew tier (`spec.tier`, default standard) scales hull, armour, shield and damage below (commissionCaptain), as it does for traffic.
      vx:0,vy:0,vz:0,speed:0,hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
      missionEntity:true,missionRun:run.id,missionGroup:effect.group,missionShipRole:spec.role,...((!staged||role==='avoid')&&missionMarks(run,effect.group,role,spec.role)),...(openFire(run,effect.group)&&{missionOpenFire:true}),
      ...(Object.values(run.definitionSnapshot?.nodes??{}).some(node=>node.objective?.type==='escort'&&node.objective.group===effect.group&&node.onDisabled)&&{missionCooperativePayload:true}),
      missionRoute:effect.route && {...effect.route},missionOffset:spacing,missionTrail:trail,missionPhase:phase,...(effect.slot&&{missionSlot:[...effect.slot]}),
      responseDelay:2+random(id+':reaction')*2,alertSeconds:hostile?3600:0,
      motivation:run.title,status:staged?'Holding fire':hostile?'Intercepting mission convoy':'Mission convoy under way',
      legalRole:hostile?'pirate':'civilian',faction:spec.faction || (unknownHulls.has(hullId)?'unknown':hostile?'outlaw':staged?undefined:'civilian'),
      missionAttackGroup:effect.attackGroup,missionDefendGroup:effect.defendGroup,...(effect.defendFightersOnly&&{missionDefendFightersOnly:true}),...(Number.isFinite(effect.defendRadius)&&effect.defendRadius>0&&{missionDefendRadius:Math.min(effect.defendRadius,10000)}),missionHostile:hostile,...(hostile&&effect.awake&&{missionAwake:true}),disabled:!!spec.disabled,...(spec.disabled&&{missionDerelict:true}),...(fleesInContract(run,effect,spec)&&{missionFlees:true}),
      ...(effect.escortGraceSeconds!==undefined&&{missionEscortStaging:escortStaging(effect)}),
      boardable:true,boardingAttempts:0,disableAttempts:0,boardingRetryAt:0,boardingEndsAt:0,stock:spec.stock??2,cargoStock:spec.stock??2,creditStock:spec.credits??18,
      prizeKey:'mission-prize:'+id,prizeTitle:spec.name || fit.name};
    // Optional flag, absent from every earlier spawn; applyHit refuses all damage to it.
    commissionCaptain(ship,ship.legalRole,undefined,spec.tier??'standard',effect.systemId);
    if(spec.invulnerable||staged&&effect.hostileOnRelease==='protected'){ship.invulnerable=true;ship.boardable=false;}
    if(spec.withdrawAt>0){ship.withdrawAt=spec.withdrawAt;ship.boardable=false;}// optional: breaks off by its own jump point at this hull+armour+shield share, never destroyed (mission-withdraw.mjs)
    if(spec.jumpOutAt>0)ship.jumpOutAt=spec.jumpOutAt;
    if(spec.fleeAt>0)ship.fleeAt=spec.fleeAt;// optional: runs for the gate (or its own jump point) at this hull share; escaping settles an objective on it
    if(spec.flightStyle)ship.flightStyle=spec.flightStyle;// optional: flies this style instead of its faction's (npc-maneuver.mjs)
    if(spec.shrouded){ship.shrouded=true;ship.boardable=false;}// optional: Shadow-tech lock resistance, unmasked by designation (mission-shroud.mjs)
    // Optional, absent from every earlier spawn: only the named killer (station batteries) can hurt it (named-killer.mjs); `hold` waits for a `release` effect; `anchored` fights from where it stands.
    if(spec.killableBy){ship.killableBy=spec.killableBy;ship.boardable=false;}
    if(spec.toughness>1)for(const [f,cap] of [['hull','maxHull'],['armor','maxArmor'],['shield','maxShield']]){ship[f]=Math.round(ship[f]*spec.toughness);ship[cap]=Math.round(ship[cap]*spec.toughness);}ship.toughness=spec.toughness;// optional: a tougher hull for a set-piece ward (1 to 4 times)
    if(spec.canDisable===false){ship.canDisable=false;ship.boardable=false;}
    if(spec.scriptedHullFloor)ship.scriptedHullFloor=spec.scriptedHullFloor;
    if(spec.partsRecover>0)ship.partsRecover=spec.partsRecover;// optional: hits silence its parts for this many seconds, also on an untouchable ship (capital-parts.mjs)
    if(ship.boardable&&(spec.takeAlive||wantedAlive(run.definitionSnapshot).has(effect.group)))ship.takeAlive=true;// the hit that disables it cannot destroy it (named-killer.mjs); `takeAlive`: only a call asks for it, no objective
    if(spec.noBoarding)ship.noBoarding=true;// optional: once stopped it is a plain wreck, never offered for boarding (boarding.mjs)
    if(spec.unlit)ship.unlit=true;// optional: no lights at all until a `release` wakes it; looks only
    if(spec.watches)ship.watches=true;// optional: while it is held or told to hold its fire it keeps its bow on the nearest pilot (npc-performance.mjs)
    if(spec.silent)ship.silent=true;// optional: it never speaks, not even when hit or bumped (flight-traffic.mjs)
    if(spec.noQuarter)ship.noQuarter=true;// optional: its fire destroys what others would disable, and it never holds back for the wing (named-killer.mjs)
    if(spec.friendGuard)ship.friendGuard=true;// optional: the pilot's side cannot damage it (named-killer.mjs friendlyFire)
    applyBattleDamage(ship,spec.battleDamage??(spec.disabled?DISABLED_DAMAGE:undefined));// arrives scarred and venting, cosmetic only (battle-damage.mjs); a disabled ship always does
    if(spec.sectorGuard)ship.sectorGuard=true;// only pilots and allies ordered onto this objective can damage the target
    if(spec.markGuard)ship.markGuard=true;// only pilots hurt it, and everyone else while a pilot's mark is on it (named-killer.mjs)
    if(effect.hold&&!hostileReleased&&!effect.otherTargets)ship.missionHold=true;
    if(effect.anchored||hullId==='grid-satellite')ship.missionAnchored=true;
    if(effect.post)ship.missionPost=[...effect.post];// optional: a hostile that flies to this firing post after its jump point opens, then holds there (mission-scenarios.mjs)
    if(effect.postYaw!==undefined)ship.missionPostYaw=effect.postYaw;
    if(effect.follow)ship.missionFollow=true;
    if(effect.unopposed)ship.unopposed=true;// optional: nobody aboard resists once she is stopped, because she is empty or her crew has surrendered (boarding.mjs)
    if(spec.boardingRetry)ship.boardingRetry=true;// optional: a failed boarding roll repels the team instead of scuttling (boarding.mjs)
    const arrival=arrivalMode(effect.arrival,hullId);
    if(arrival!=='gate'&&arrival!=='shared'&&!effect.carrierGroup)clearFleetSpawn(world,ship);
    if(effect.faces)Object.assign(ship,runHeading({x,y,z},{x:effect.faces[0],y:effect.faces[1],z:effect.faces[2]}));// optional: the point the ships look at when they appear
    if(effect.roll)ship.roll=effect.roll;// optional: flies banked by that many radians (a flat hull that shows its broad side)
    if(arrival==='vortex'){
      // A posted formation emerges facing its next leg, with parallel tracks.
      if(effect.post)Object.assign(ship,runHeading({x,y,z},{x:effect.post[0],y:effect.post[1],z:effect.post[2]}));
      beginVortexArrival(ship);
    }
    if(arrival==='gate'&&world.gate){ship.missionGateIncoming={phase:'waiting',elapsed:0};ship.inTransit=true;Object.assign(ship,arrivalPose(world.gate,0,0,0));}
    if(spec.disabled){ship.hull=Math.max(1,fit.hull*.08);ship.shield=0;ship.armor=0;ship.boardingState='disabled';}
    if(isGroundBuilding(ship))raiseBuilding(ship,position,spec);
    ids.push(id);world.traffic.push(ship);
  }
  if(!effect.hostile)spawnLanes(world.traffic.slice(-specs.length),effect.route);
}
export function stepCarrierWings(region,run,dt){
  stepMissionDecks(region,run,dt,(world,record,spec,index,{x,y,z})=>{
    const role=roleTable(run.definitionSnapshot).get(record.config.group);
    spawnWing(run,record.config,world,[spec],[],index,[x,y,z],role,false,':sortie'+record.sortie);
    return world.traffic.at(-1);
  });
}
/** Releases a run's pending second wings: due by the clock or by the first wing going down; a wing whose node has passed is dropped. */
export function stepWaves(region,run){
  if(!run.waves?.length)return;
  for(const wave of [...run.waves]){
    const record=run.groups[wave.group];
    if(wave.node!==run.node||!record||record.skipped){run.waves.splice(run.waves.indexOf(wave),1);continue;}
    const ships=findMissionEntities(region,run,wave.group);
    if(!waveDue(run,wave,ships))continue;
    run.waves.splice(run.waves.indexOf(wave),1);
    const world=region.get(record.systemId);if(!world)continue;
    spawnWing(run,record.config,world,wave.specs,record.ids,record.ids.length,wave.position,roleTable(run.definitionSnapshot).get(wave.group),record.hostileReleased===true);
  }
  if(!run.waves.length)delete run.waves;
}
/** `by`: the pilot a story event fired for (mission-compact-end.mjs eventActor), where that is known. */
export function applyMissionEffect(region,state,run,effect,receipt,by){
  if(run.receipts.includes(receipt))return;
  const members=missionPilots(region,run),world=region.get(effect.systemId);
  if(effect.type==='spawn'){
    const exists=run.groups[effect.group];
    if(exists&&(!effect.join||exists.skipped||exists.systemId!==effect.systemId||effect.when&&!testMissionPredicate(effect.when,state,run))){run.receipts.push(receipt);return;}
    const selected=random(run.id+':'+effect.group)<(effect.chance??1)&&(!effect.when||testMissionPredicate(effect.when,state,run)),ids=[],role=roleTable(run.definitionSnapshot).get(effect.group);
    // Spawned groups use the general fleet formation (spacing by hull class); `formation:'line'` flies line abreast, otherwise a wedge.
    // Rank-scaled hostile attackers: the committed rank sets the count (the spec carries the war bonus).
    // `near`: measured from where another ship is at this moment (`position` stands in when that ship is gone).
    const mark=effect.near&&findMissionEntities(region,run,effect.near.group)[0],position=mark?[mark.x,mark.y,mark.z].map((value,i)=>value+effect.near.offset[i]):effect.position;
    const specs=effect.ships.flatMap(spec=>(effect.hostile&&spec.role==='attacker'&&runOpposition(run,effect.group,spec))||[spec]).flatMap(spec=>Array(spec.count??1).fill({...spec,count:1}));
    if(exists){// `join`: more ships for a group that is already there, the way a second wave comes to it
      const before=exists.ids.length;
      spawnWing(run,effect,world,specs,exists.ids,joinedFrom(exists),position,role);
      (exists.joined??=[]).push({node:run.node,ids:exists.ids.slice(before)});
      run.receipts.push(receipt);return;
    }
    if(selected&&!effect.carrierGroup){
      const plan=planWaves(run,effect,specs);
      spawnWing(run,effect,world,plan.first,ids,0,position,role);
      if(plan.second.length)(run.waves??=[]).push({group:effect.group,node:run.node,due:run.elapsed+plan.delay,next:plan.first.length,specs:plan.second,position:position.map((value,i)=>value+plan.offset[i])});
    }
    run.groups[effect.group]={systemId:effect.systemId,ids,skipped:!selected,config:structuredClone(mark?{...effect,position}:effect)};
    if(effect.arrival==='shared'&&selected)joinArrival(world,findMissionEntities(region,run,effect.sharedPoint)[0],findMissionEntities(region,run,effect.group));
    if(effect.carrierGroup)queueWing(region,run,run.groups[effect.group]);
  }else if(effect.type==='launchWing'){
    queueWing(region,run,run.groups[effect.group]);
  }else if(effect.type==='transit'){
    const record=run.groups[effect.group];
    if(!record||!neighbors[record.systemId]?.includes(effect.systemId))throw Error('The convoy must use an adjacent, valid jump route.');
    const source=region.get(record.systemId),present=findMissionEntities(region,run,effect.group);
    const physical=present.some(ship=>ship.missionGateRun||ship.missionGateDone);
    const ships=present.filter(ship=>!ship.disabled&&!ship.destroyed&&ship.hull>0);
    if(!ships.length||(!physical&&ships.length!==present.length))throw Error('The departing convoy is no longer able to jump.');
    // A physical crossing is atomic for all operational survivors. Reject a
    // premature order before changing the source, pursuers or receipt.
    if(physical&&ships.some(ship=>!ship.missionGateDone))throw Error('The convoy has not finished crossing the gate.');
    if(record.carrierWing)transferWing(source,run,record,ships[0],effect.systemId);
    const moving=new Set(ships);
    source.traffic=source.traffic.filter(ship=>!moving.has(ship));
    // Keep the original roster and its losses for casualty and survivor
    // predicates. A disabled hulk stays boardable in the source system and
    // must not keep a live gate animation or block the next convoy.
    for(const ship of present)if(!moving.has(ship)){
      if(ship.missionGateRun)ship.missionGateRun=null;
      if(ship.missionGateDone){
        ship.missionGateDone=false;
        if(ship.missionExit?.kind==='gate')delete ship.missionExit;
      }
      rememberOutcome(record,ship);
    }
    // One rule for every gate route: when the ward leaves a system, the hostiles bound to it there are retired (despawned, no kill credit).
    for(const other of Object.values(run.groups)){
      if(other===record||!other.config?.hostile||other.config.attackGroup!==effect.group||other.systemId!==source.systemId)continue;
      source.traffic=source.traffic.filter(ship=>!other.ids.includes(ship.id));
      other.ids=[];other.retired=true;
    }
    // A ward that went through its gate with the pilot (ward-gate.mjs) emerges beside the pilot, on the pilot's own arrival clock, when the pilot
    // has already come out; otherwise (pilot gone, or the old teleport rule) it appears at the authored arrival point.
    const anchor=physical?members.find(pilot=>pilot.jump?.phase==='arriving'&&world.pilots.has(pilot.id)):null;
    const column=columnPlaces(ships,effect.route,world.gate);// at the hulls' own speed they come out line astern
    for(const [i,ship] of ships.entries()){
      // A continuing hull starts a new leg. Its last crossing cannot satisfy a
      // destination-side exit order, nor should it fly back to its old berth.
      delete ship.missionExit;
      if(record.outcomes?.[ship.id]){
        delete record.outcomes[ship.id].exit;
        delete record.outcomes[ship.id].gateCrossed;
      }
      Object.assign(ship,{x:effect.position[0]+ship.missionOffset,y:effect.position[1],z:effect.position[2]+(ship.missionTrail ?? -i*28),
        missionRoute:effect.route&&structuredClone(effect.route),missionArrived:false,missionJoined:false,missionAtGate:false,aggressor:null,npcTarget:null,
        missionGateRun:null,missionGateDone:false,missionGateArrive:null});
      delete ship.missionStop;// the new route has its own stop, if any
      delete ship.missionLane;if(column)Object.assign(ship,column[i]);
      if(anchor){
        const trail=ship.missionTrail ?? -i*28,slot=oppositeSlot(anchor.jump.slot);
        ship.missionGateArrive={elapsed:anchor.jump.elapsed,slot,trail};
        Object.assign(ship,wardArrivalPose(world.gate,slot,anchor.jump.elapsed,trail));
      }else clearFleetSpawn(world,ship);
      world.traffic.push(ship);
      if(physical)rememberOutcome(record,ship);
    }
    record.systemId=effect.systemId;
    if(effect.returnPortId)(record.config??={}).returnPortId=effect.returnPortId;
    else if(record.config)delete record.config.returnPortId;
    if(record.config)delete record.config.onward;// that place was in the system it has left
  }else if(effect.type==='retarget'){
    const record=run.groups[effect.group],target=run.groups[effect.attackGroup];
    // A friendly group (a battle fleet) may be pointed at a hostile group, the way its spawn's attackGroup points it (mission-graph.mjs).
    const friendly=record?.config?.hostile!==true;
    if(!record||!target||friendly&&target.config?.hostile!==true||record.systemId!==target.systemId)throw Error('The mission target is no longer available.');
    const previousGroup=record.config.attackGroup;
    record.config.attackGroup=effect.attackGroup;
    if(effect.attackPattern)record.config.attackPattern=effect.attackPattern;
    // Explicit fleet orders bind every ship, including later waves, to this roster.
    // An ordinary retarget returns to the usual escort and provocation rules.
    if(effect.otherTargets)record.config.otherTargets=[...effect.otherTargets];
    else delete record.config.otherTargets;
    const world=region.get(record.systemId);
    for(const id of record.ids){
      const ship=world?.traffic.find(entry=>entry.id===id);
      if(ship?.missionEntity&&(ship.missionHostile||friendly||effect.otherTargets)&&!ship.destroyed&&!ship.disabled&&ship.hull>0){
        if(effect.otherTargets){
          // Break formation even mid-maneuver. Allegiance still changes only on release.
          ship.missionHold=false;
          if(ship.missionCeased){
            delete ship.missionCeased;delete ship.missionPresses;delete ship.missionPost;delete ship.missionPostSpeed;
            ship.missionAnchored=!!record.config.anchored;
          }
        }
        ship.missionAttackGroup=effect.attackGroup;ship.missionCombatStandoff=effect.combatStandoff;ship.missionProvoked=null;ship.missionSplitTarget=null;ship.aggressor=null;ship.npcTarget=null;
        if(ship.missionEscortStaging?.legacy)ship.responseDelay=0;
        ship.closingGap=false;ship.missionHoldFire=false;delete ship.missionEscortStaging;
        if(effect.escortGraceSeconds!==undefined)ship.missionEscortStaging=escortStaging(effect);
        ship.status='Changing mission target';
      }
    }
    if(previousGroup&&!world?.traffic.some(ship=>ship.missionRun===run.id&&ship.missionHostile&&!ship.destroyed&&!ship.disabled&&ship.missionAttackGroup===previousGroup)){
      for(const ship of findMissionEntities(region,run,previousGroup))if(ship.missionRole==='protect'&&!isEscortWard(ship))delete ship.missionRole;
    }
    if(!target.config?.hostile){
      if(!run.groups[effect.attackGroup]?.config?.background)for(const ship of findMissionEntities(region,run,effect.attackGroup))if(!ship.missionRole&&!ship.disabled&&!ship.destroyed&&(ship.missionShipRole!=='set-piece'||wardSpec(run)?.group===effect.attackGroup))ship.missionRole='protect';// a set piece is no ward, as at its spawn (missionMarks)
    }
  }else if(effect.type==='cargo'){
    if(effect.register){
      const lot=run.cargo[effect.id];if(!lot)throw Error('The cargo is no longer aboard.');
      lot.registered=true;
      for(const pilot of members)if(pilot.account.missionCargo?.id===effect.id&&pilot.account.missionCargo.runId===run.id)pilot.account.missionCargo.registered=true;
    }else{
      if(run.cargo[effect.id]&&!run.cargo[effect.id].delivered)throw Error('This shipment already has a carrier. Existing cargo cannot transfer automatically.');
      const pilot=cargoPickupPilot(region,run,effect);
      const lot={id:effect.id,runId:run.id,name:effect.name,quantity:effect.quantity,contraband:!!effect.contraband,inspection:effect.inspection,carrier:missionPilotKey(pilot),generation:pilot.account.shipGeneration??0};
      run.carrier=lot.carrier;run.cargo[effect.id]={...lot};pilot.account.missionCargo={...lot};
    }
  }else if(effect.type==='unload'){
    landCargo(region,run,effect.id);// also after a lost ship: the lot was no longer aboard, and the story moves on
  }else if(effect.type==='collect'){
    for(const ship of findMissionEntities(region,run,effect.group))if(!ship.destroyed)markMissionDeparted(ship);// taken aboard by the pilot
  }else if(effect.type==='credits'){
    if(effect.timing==='immediate'){
      const paying=effect.scope==='crew'?members:members.filter(pilot=>missionPilotKey(pilot)===(run.actor??run.carrier));
      if(!paying.length||effect.amount<0&&paying.some(pilot=>pilot.account.credits < -effect.amount))throw Error('You need '+(-effect.amount)+' available credits for this choice.');
      for(const pilot of paying)pilot.account.credits+=effect.amount;
    }else if(effect.scope==='actor'){
      const key=run.actor??run.carrier,member=run.members.find(entry=>entry.id===key);
      if(run.policyVersion===2){const slot=run.rewardV2?.slots?.[key];if(!slot)throw Error('Mission reward audience is unavailable.');slot.actorBonus=(slot.actorBonus??0)+effect.amount;}
      else if(member)member.bonusCredits=(member.bonusCredits??0)+effect.amount;
    }else if(run.policyVersion===2)run.sharedBonus=(run.sharedBonus??0)+effect.amount;
    else for(const member of run.members)member.bonusCredits=(member.bonusCredits??0)+effect.amount;
  }else if(effect.type==='reputation'){
    for(const member of run.members)(member.reputation??=[]).push({faction:effect.faction,amount:effect.amount});
  }else if(effect.type==='breakCompact'){
    // Personal, actor only, immediate (E2): clears the actor's compact and its permit gear. A throw (no compact, already broken) rolls the choice back.
    const actor=members.find(pilot=>missionPilotKey(pilot)===(run.actor??run.carrier));
    if(!actor)throw Error('The pilot breaking the compact is not present.');
    breakCompact(actor);
  }else if(effect.type==='withdrawCompact'){
    // The patron ends the compact of the pilot whose act this is (`by`: the pilot a proximity event fired for), staged until the mission is settled.
    stageCompactEnd(run,effect,by);
  }else if(effect.type==='permit'){
    // Personal, actor only (nobody signs a compact for a wingmate): staged beside the access rows, granted at a successful settlement.
    const member=run.members.find(entry=>entry.id===(run.actor??run.carrier));
    if(!member)throw Error('The pilot taking the permit is not enrolled.');
    // `orCredits`: a pilot who already holds it is paid instead (the choice card reads the same rule, mission-result.mjs).
    const holder=effect.orCredits&&members.find(pilot=>missionPilotKey(pilot)===member.id);
    if(holder&&authorizedLocation(holder.account,effect.permit))return applyMissionEffect(region,state,run,{type:'credits',amount:effect.orCredits,scope:'actor'},receipt);
    (member.consequences??=[]).push({kind:'permit',permit:effect.permit});
  }else if(effect.type==='road'){
    // Personal, actor only: a road that others may follow but only this pilot keeps (mission-lanes.mjs), put on the chart at a successful settlement.
    const member=run.members.find(entry=>entry.id===(run.actor??run.carrier));
    if(!member)throw Error('The pilot who is shown the road is not enrolled.');
    (member.consequences??=[]).push({kind:'road',from:effect.from,to:effect.to});
  }else if(effect.type==='grant'){
    stageGrant(run.members,effect);
  }else if(effect.type==='contact'){
    // Personal: staged on the run member beside reputation, applied at terminal settlement (rewardOnline / shared claim).
    stageContactEffect(run.members,effect,run.actor??run.carrier,state.year??2258);
  }else if(effect.type==='access'){
    // Personal, actor only: staged beside the contact rows and applied at the same settlement (v1 and v2).
    stageAccessEffect(run.members,effect,run.actor??run.carrier,state.year??2258);
  }else if(effect.type==='psiHeat'){
    // Personal: staged beside the contact and access rows and applied at terminal settlement (v1 and v2).
    stagePsiHeatEffect(run.members,effect,run.actor??run.carrier,state.year??2258);
  }else if(effect.type==='jumpOut'&&effect.withGroups){
    const leaders=findMissionEntities(region,run,effect.group);
    // A transit earlier in the run can leave a group in another system.
    const groups=[effect.group,...effect.withGroups];
    for(const systemId of new Set(groups.map(group=>run.groups[group]?.systemId))){
      const system=region.get(systemId);
      if(!system)continue;
      const escorts=effect.withGroups.filter(group=>run.groups[group]?.systemId===systemId).flatMap(group=>findMissionEntities(region,run,group));
      orderSharedDeparture(system,leaders,escorts);
    }
  }else if(effect.type==='jumpOut'){
    // An existing group leaves through its own jump point (jump-fx.mjs): it stops firing, opens one where it is and is removed once it is through (3 s; longer for a giant).
    for(const ship of findMissionEntities(region,run,effect.group)){
      if(ship.destroyed||ship.disabled||ship.hull<=0)continue;
      Object.assign(ship,{aggressor:null,npcTarget:null,alertSeconds:0,missionHoldFire:true});
      if(!holdForWing(ship,'jump'))beginJumpOut(ship);
    }
  }else if(effect.type==='reroute'){
    // A new leg for a ship on a route (an escort ward or a convoy) in its own system: it sets out from where it is for `destination` at `speed` (its hull's own when there is none), by way of `stop` if it has one.
    // Only the route changes, so a ward keeps every escort rule (waiting for the escort, the gate hop at its last leg).
    // `abreast`: the ships fly side by side, that many metres apart. `independent`: true sends them on without the pilot, false makes them the pilot's ward. `gateDeparture`: out through the gate, at full speed, or with `pace` at `speed`.
    const able=ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0&&!!ship.missionRoute,rerouted=findMissionEntities(region,run,effect.group).filter(able);
    for(const ship of rerouted){
      const {stop,speed,tow,...route}=ship.missionRoute;if(effect.speed!==undefined)delete ship.missionLane;// a new leg drops the stop and the speed the old one had
      ship.missionRoute={...route,destination:[...effect.destination],...(effect.speed!==undefined&&{speed:effect.speed}),...(effect.independent!==undefined&&{independent:effect.independent}),...(effect.gateDeparture&&{gateDeparture:true}),...(effect.pace&&{pace:true}),...(effect.stop&&{stop:structuredClone(effect.stop)}),...(effect.tow&&{tow:{...effect.tow}})};delete ship.missionStop;delete ship.missionTow;
      ship.missionArrived=false;ship.missionAtGate=false;
    }
    if(effect.abreast)abreastLanes(rerouted,effect.destination,effect.abreast);
  }else if(effect.type==='maneuver'){
    // A scripted approach reuses the firing-post movement, with its guns held through arrival at the destination.
    for(const ship of findMissionEntities(region,run,effect.group)){
      if(ship.destroyed||ship.disabled||ship.hull<=0)continue;
      delete ship.missionPostYaw;delete ship.missionPostWithin;delete ship.missionPostFacing;if(effect.within)ship.missionPostWithin=effect.within;if(effect.facing)ship.missionPostFacing=[...effect.facing];delete ship.missionPostTurnIn;if(effect.turnIn)ship.missionPostTurnIn=effect.turnIn;delete ship.missionCuts;if(effect.cuts)ship.missionCuts=effect.cuts;
      if(effect.presses)ship.missionPresses=true;else delete ship.missionPresses;
      if(effect.blind)ship.missionPostBlind=true;else delete ship.missionPostBlind;
      Object.assign(ship,{missionPost:[...effect.destination],missionPostSpeed:effect.speed,missionHold:false,missionAnchored:false,
        missionCeased:true,missionHoldFire:true,aggressor:null,npcTarget:null,alertSeconds:0});
    }
  }else if(effect.type==='unmask'){
    for(const ship of findMissionEntities(region,run,effect.group))delete ship.shrouded;// for good, without a designation (mission-shroud.mjs)
  }else if(effect.type==='ceaseFire'){
    // Cancel existing exchanges involving these groups. A subsequent explicit
    // order can still direct station-only fire while ship targeting is held.
    for(const key of ['bombard','stationFire']){
      if(Array.isArray(run[key])){
        run[key]=run[key].filter(order=>!effect.groups.includes(order.group));
        if(!run[key].length)delete run[key];
      }else if(effect.groups.includes(run[key]?.group))delete run[key];
    }
    // Cut active fleet beams too. Projectiles already in flight keep their trajectories.
    for(const group of effect.groups){
      const record=run.groups[group],local=record&&region.get(record.systemId);
      if(record?.config?.otherTargets&&local?.shots?.length)local.shots=local.shots.filter(shot=>!shot.sustained||!record.ids.includes(shot.ownerId));
    }
    // Cancel targeting and hold powered ships in place. A combat-disabled hull is already coasting.
    for(const group of effect.groups)for(const ship of findMissionEntities(region,run,group)){
      if(ship.destroyed||ship.hull<=0)continue;
      delete ship.missionPresses;
      Object.assign(ship,{aggressor:null,npcTarget:null,alertSeconds:0,missionHoldFire:true,missionCeased:true,status:'Holding fire'});
      if(!ship.disabled||ship.crippled)ship.speed=ship.vx=ship.vy=ship.vz=0;
    }
  }else if(effect.type==='stationFire'||effect.type==='bombard'){
    const order={portId:effect.portId,systemId:effect.systemId,group:effect.group,delay:effect.delay??0,aim:effect.aim,cool:{}};
    for(const field of ['aims','at','nose','burn'])if(effect[field]!==undefined)order[field]=structuredClone(effect[field]);
    // Legacy fallback orders replace one another. Dedicated groups and aimed fire
    // keep independent firing cycles until stood down or the node ends.
    const lasting=row=>row.priority||row.aims||row.at;
    if(effect.type==='stationFire')run.stationFire=order;
    else if(lasting(effect)||Array.isArray(run.bombard)){
      const existing=[].concat(run.bombard??[]);
      run.bombard=existing.filter(old=>old.group!==order.group&&(lasting(old)||lasting(effect)));
      run.bombard.push({...order,priority:!!effect.priority});
    }else run.bombard=order;
  }else if(effect.type==='release'){
    for(const group of effect.groups){
      const record=run.groups[group];
      if(effect.depart&&record?.config?.carrierGroup)delete record.pendingLaunch;
      const activate=!effect.depart&&!!record?.config?.hostileOnRelease&&!record.hostileReleased;
      if(activate)record.hostileReleased=true;
      const named=activate?roleTable(run.definitionSnapshot).get(group):undefined,role=named==='avoid'?'target':named;// a scanner let loose to fight is no longer something to keep away from
      // `count`: only the first so many ships that still wait, so a group can leave one ship at a time.
      const ships=findMissionEntities(region,run,group);
      for(const ship of effect.count?ships.filter(item=>item.missionHold&&!item.destroyed).slice(0,effect.count):ships){
        ship.missionHold=false;if(!effect.unlit)delete ship.unlit;// `unlit`: they sail with their lights still out
        // `resume`: the cease-fire is over, and ships that had stopped shooting go back to the fight they were in.
        if(effect.resume&&ship.missionCeased&&!ship.destroyed&&!ship.disabled&&ship.hull>0){
          delete ship.missionCeased;delete ship.missionPresses;
          Object.assign(ship,{missionHoldFire:false,...(ship.missionHostile&&{alertSeconds:3600,missionAwake:true}),status:'Back in the fight'});
        }
        if(activate&&record.config.hostileOnRelease==='protected'){
          delete ship.invulnerable;
          ship.boardable=ship.canDisable!==false;
          if(ship.boardable&&wantedAlive(run.definitionSnapshot).has(group))ship.takeAlive=true;// as at its spawn
        }
        if(effect.depart){
          ship.missionDepart=true;
          const home=record?.config?.carrierGroup??effect.recoverGroup;
          if(home&&!ship.missionRetiring&&!ship.missionGateRun&&!ship.missionDeparted){
            ship.missionRecoverGroup=home;
          }
        }
        if(activate&&!ship.destroyed&&ship.hull>0)Object.assign(ship,{
          kind:'raider',legalRole:'pirate',faction:ship.faction??'outlaw',missionHostile:true,alertSeconds:3600,status:'Intercepting mission convoy',
          ...(record.config.awake&&{missionAwake:true}),...missionMarks(run,group,role,ship.missionShipRole)
        });
      }
    }
  }else if(effect.type==='district'){
    applyDistrict(state,run,effect);
  }else if(effect.type==='bodyStrike'){
    startBodyStrike(region,state,run,effect,receipt);
  }else if(effect.type==='chargeBeam'){
    startChargeBeam(run,effect,receipt);
  }else if(effect.type==='stationBreakup'||effect.type==='runningLights'){
    startStationEffect(state,run,effect,receipt);
  }else if(effect.type==='standoff'){
    changeStandoff(run,effect.change);
  }else if(effect.type==='stationLights'){
    setStationLights(state,run,effect);
  }else if(effect.type==='hailBurst'){
    startHailBurst(run,effect,receipt);
  }else if(effect.type==='cripple'){
    const targetWorld=region.get(run.groups[effect.group]?.systemId);
    applyCripple(run,effect,receipt,group=>findMissionEntities(region,run,group),(ship,sourceId)=>{
      ship.hull=0;
      const node=run.definitionSnapshot?.nodes?.[run.node];
      destroyShip(targetWorld,ship,sourceId,undefined,{cosmetic:node?.objective.type==='choice'&&!node.battle});
    });
  }else if(effect.type==='asteroidBlast'){
    detonateRocks(region.get(run.groups[effect.group]?.systemId),effect,findMissionEntities(region,run,effect.group));
  }else if(effect.type==='scriptedStrike'){
    startScriptedStrike(run,effect,receipt,group=>findMissionEntities(region,run,group),region);
  }else if(effect.type==='count'){
    applyCount(run,effect);
  }else if(effect.type==='flag'){
    state.flags[effect.key]=effect.value;
  }else if(effect.type==='year'){
    const previousYear=state.year;
    state.year=Math.max(state.year,effect.value);
    // P6: Psi Corps heat falls 10 at each chapter-year change. Present pilots are synced now; any other pilot is synced lazily
    // the next time its record is touched, with the same result. A pilot at tier 3 or more in Earth space keeps the decay pending.
    if(state.year>previousYear)for(const pilot of members)syncPsiYear(pilot.account,{systemId:pilotSystemId(region,pilot),year:state.year,flags:state.flags});
    applyCampaignZones(region);
  }
  // `layer` is optional and only ever 'mission' (the one authored layer); the war layer is derived from the canon envelope, never written here.
  else if(effect.type==='price')(world.missionPrices??={})[effect.commodityId]=effect.multiplier;
  else if(effect.type==='security'&&!region.trainingReplay)run.effectText=effectText(addLocalEffect(state,effect,0),systemNames[effect.systemId]??effect.systemId);
  run.receipts.push(receipt);
}
