// Mission storyboard: one flown pass through a mission with a recorder (tools/reports/mission-storyboard.mjs; format in
// docs/plans/mission-storyboard.md). Starts docked at the real port, accepts through the real mission order, flies every node that
// has a fight steering only by the objective marker, and records what happened in 5 s buckets. Not a test file and read-only: it
// builds its own throwaway region and never touches a host or a save.
import {confirmRecovery,setInput,withinSiteRange} from '../../../packages/sim/flight.mjs';
import {addFittedPilot} from '../../../packages/sim/benchmark-loadouts.mjs';
import {recoveryReadySeconds} from '../../../packages/sim/pilot-defeat.mjs';
import {locate,tickRegion,requestJump} from '../../../packages/sim/regional.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from '../../../packages/sim/mission-system.mjs';
import {sceneOf} from '../../../packages/sim/mission-offers.mjs';
import {findMissionEntities} from '../../../packages/sim/mission-scenarios.mjs';
import {ESCORT_ARRIVAL_RANGE,wardGateHop} from '../../../packages/sim/mission-scenarios.mjs';
import {createBot,botAlive,steerToward,ESCORT_CATCH_UP} from '../../../packages/sim/combat-bot.mjs';
import {flyUnderCover,formUp,markFromRange,park,PARK_RANGE,shelterShip} from '../../../packages/sim/cover-pilot.mjs';
import {isCapitalHull} from '../../../packages/sim/capital-hulls.mjs';
import {boardPirate,advanceBoarding,boardingDistance,BOARDING_RADIUS,BOARDING_SPEED} from '../../../packages/sim/boarding.mjs';
import {worldClockMs} from '../../../packages/sim/tick-rate.mjs';
import {createExperienceTracker,CONTACT_RANGE} from '../../../packages/sim/mission-experience.mjs';
import {definitions as sweepDefinitions,place,prepare,order,dockAtPickup,newRegion} from '../../../packages/sim/mission-autoplay-support.mjs';
import {combatLeaves,plan,arrival,navigationPoint,satisfyPlain,clearAim,friendlyShips,lineOfFireClear} from '../../../packages/sim/mission-combat-flight.mjs';
import {standoffView} from '../../../packages/sim/mission-standoff.mjs';
import {liveStandoff,standoffPair,standoffSpec} from '../../../packages/sim/standoff-ships.mjs';
import {leafObjectives} from '../../../packages/sim/mission-detection.mjs';
import {applyContactChanges} from '../../../packages/sim/consequences.mjs';
import {seedSimRandom} from '../../../packages/sim/sim-random.mjs';
import {DESIGNATION_RANGE} from '../../../packages/sim/target-designation.mjs';
import {routePace} from '../../../packages/sim/route-pace.mjs';
import {shroudMasked} from '../../../packages/sim/mission-shroud.mjs';
import {combatRanks} from '../../../packages/sim/pilot-record.mjs';
import {caseUses} from '../../../packages/sim/venue-word-core.mjs';
import {wordOf} from '../../../packages/sim/word-state.mjs';

// HYPER_DT: the step while the pilot crosses hyperspace on a flight leg with no fight. Coarser steps (0.25 s) left the bot stuck or
// destroyed in hyperspace in a trial, so it stays at the flight step until that is understood.
const DT=1/30,HYPER_DT=1/30,STRIDE=3,BUCKET=5,PATH_TICKS=6,LEG_SECONDS=600;
const MAX_GRID_RECOVERIES=2;
// Objectives the bot flies by the marker even with no fight (a flight leg); a stealth objective is never flown (the bot does not hide).
const LEG_TYPES=['travel','dock','deliver','scan'];// a scan is flown to its target and held, like a player does it
export const STEALTH_NOTE='not flown: needs a human playtest (stealth objective)';
// A hyperspace ambush or Mayday (hyperspace-ambush.mjs) holds the pilot in a temporary combat world with no `jump`: it is still
// travel, and the bot must never request a jump or move the ship there (a teleport out of it once left `hyper.fight` stale, so the
// pilot counted as on a lane and no objective could complete).
const inFight=pilot=>!!pilot.hyper?.fight;
const inTransit=pilot=>!!(pilot.jump||pilot.gateStage||inFight(pilot));

// Stop inside the boarding envelope. Braking at its edge let a few metres of
// drift repeatedly cancel the four-second channel before a team reached the hatch.
export function flyBoarding(world,pilot,prize){
  const gap=boardingDistance(pilot,prize);
  if(prize.boardingState==='boarding'||gap<=BOARDING_RADIUS*.7){
    if(prize.boardingState!=='boarding'&&pilot.speed<=BOARDING_SPEED&&worldClockMs(world)>=(prize.boardingRetryAt??0)){
      boardPirate(world,pilot,{action:'plunder',targetId:prize.id,attempt:(prize.boardingAttempts??0)+1});
    }
    return {turn:0,look:0,thrust:0,lift:0,brake:true,fire:false,kinetic:false};
  }
  const aim=steerToward(pilot,prize),closing=gap-BOARDING_RADIUS*.5,brake=closing<Math.max(15,pilot.speed*1.5)||aim.angle>1;
  // Lift reaches steep approaches such as the shuttle above the marker in 4.4.
  const rise=prize.y-pilot.y,lift=Math.abs(rise)>40?Math.max(-1,Math.min(1,rise/150)):0;
  return {turn:aim.turn,look:aim.look,lift,thrust:!brake&&aim.angle<.5?Math.min(.45,Math.max(.1,closing/500)):0,brake:brake&&!lift,fire:false,kinetic:false};
}

// Reaching the marker under pursuit is the encounter. Cross-system gate runs,
// stealth, battles and objectives with combat leaves keep their own policies.
export function localEscapeLeg(node){
  const goal=node.objective;
  return goal?.type==='travel'&&!!goal.position&&!goal.group&&!goal.mustAvoidDetection&&
    node.timeout>0&&!!node.onFailure&&!node.battle&&!node.ward&&!node.designation&&!combatLeaves(node).length&&
    (node.enter??[]).some(e=>e.type==='spawn'&&e.systemId===goal.systemId&&e.hostile===true&&e.awake===true);
}
function steerEscape(pilot,goal,t){
  const {turn,look,angle,distance}=steerToward(pilot,goal);
  // Use ordinary flight inputs. Stop weaving on final approach to avoid overshooting the marker.
  const strafe=distance>1000 ? .6*Math.sin(t/.8) : 0;
  return {turn,look,thrust:angle<.6?1:.25,strafe,fire:false};
}
/**
 * How the runs treat a node: 'fight' (combat or a timed local escape, always flown), 'leg' (a flight leg or a node that only
 * spawns ships, hostile or not, such as a set piece crossing the lane: flown by the marker with jumps, teleported as a fallback),
 * 'stealth' (must be flown unseen: teleported, needs a human playtest) or 'plain' (scan, supply, wait: teleported).
 */
export function nodeKind(node){
  const objectives=leafObjectives(node.objective);
  if(combatLeaves(node).length||localEscapeLeg(node))return 'fight';
  // A run that ends in open space or under cover is flown: under the covering ship until its `until` holds (cover-pilot.mjs), then to the marker, if it has one.
  if(objectives.some(leaf=>leaf.mustAvoidDetection&&!leaf.position&&!leaf.cover))return 'stealth';
  if(objectives.some(leaf=>leaf.mustAvoidDetection))return 'leg';
  if((node.enter??[]).some(effect=>effect.type==='spawn')||objectives.some(leaf=>LEG_TYPES.includes(leaf.type)))return 'leg';
  return 'plain';
}
const FRESH_HIT=2;// seconds a hit counts as what brought a ship down
const SOLO_RANGE=5000,HOLD_FIRE_NOTE='hold fire (friend in the line)';
const health=ship=>(ship.hull??0)+(ship.armor??0)+(ship.shield??0);
const fullHealth=ship=>(ship.maxHull??0)+(ship.maxArmor??0)+(ship.maxShield??0)||1;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const r1=value=>Math.round(value*10)/10;

/** Plain label for a ship: its mission name, numbered when the group has several of one name. */
function labeller(){
  const labels=new Map(),counts=new Map();
  return ship=>{
    if(labels.has(ship.id))return labels.get(ship.id);
    const base=ship.name??ship.id.split(':').at(-1),n=(counts.get(base)??0)+1;counts.set(base,n);
    const label=base+(n>1?' #'+n:'');labels.set(ship.id,label);return label;
  };
}

/** Records who targets and damages whom, kills, ward health, hails and progress text, flushed in 5 s buckets of mission-flown time. */
export function createRecorder(region,pilot,definition){
  const label=labeller(),seen=new Set(),recs=new Map(),lastHit=new Map(),buckets=[],firedHails=new Set(),hailLines=[];
  let announced=new Set(),wardStats=new Map(),lines=[],damage=new Map(),bucketStart=0,clock=0,progress=null,wardShown=new Map(),pilotShown=1,nodeId=null,wardIds=new Set();
  const byWhom=id=>{const hit=lastHit.get(id);return recs.get(id)?.ship.finisherId??(hit&&clock>=hit.at&&clock-hit.at<=FRESH_HIT?hit.by:undefined);};// a ship ended by the script or a collision long after a stray shot is nobody's kill
  const nameOf=id=>id===undefined?'surroundings':id===pilot.id?'player':(recs.get(id)?.label??id.split(':').at(-1));
  const sideOf=id=>id===pilot.id?'player':recs.get(id)?.side??'unknown';
  const tally={kills:{player:0,friendly:0,hostile:0,unknown:0},disables:{player:0,friendly:0,hostile:0,unknown:0},byGroup:{},downed:{}};
  // Downs per victim mission group (the first disable or destruction of each ship, credited to the side of its last recorded hit): the card's objectiveDownedBy reads it.
  const downedShips=new Set(),down=(rec,key)=>{if(downedShips.has(rec.id))return;downedShips.add(rec.id);const group=rec.ship?.missionGroup;if(!group)return;const row=tally.downed[group]??={player:0,friendly:0,hostile:0,unknown:0};row[key]++;};
  let pilotMin=100;
  // Hostile kills and disables per attacking mission group (the friendly-helper check reads it).
  const credit=(by,field)=>{const group=recs.get(by)?.ship?.missionGroup;if(group){const row=tally.byGroup[group]??={kills:0,disables:0};row[field]++;}};
  const flush=(upTo,force=false)=>{
    if(!force&&upTo-bucketStart<BUCKET)return;
    for(const [pair,row] of damage)lines.push(row.attacker+' hits '+row.victim+' for '+Math.round(row.hp)+' hp'+(row.hits?' ('+row.hits+' impacts)':''));
    damage=new Map();
    const wards=[];
    for(const rec of recs.values()){
      if(!wardIds.has(rec.id)||rec.destroyed)continue;
      const pct=Math.round(100*health(rec.ship)/fullHealth(rec.ship)),shown=wardShown.get(rec.id);
      if(shown===undefined||Math.abs(pct-shown)>=2){wardShown.set(rec.id,pct);wards.push(rec.label+' '+pct+'%');}
    }
    const mine=Math.round(100*health(pilot)/fullHealth(pilot));
    if(Math.abs(mine-pilotShown*100)>=5){pilotShown=mine/100;wards.push('player '+mine+'%');}
    if(wards.length)lines.push('health: '+wards.join(', '));
    if(lines.length)buckets.push({from:Math.floor(bucketStart/BUCKET)*BUCKET,to:Math.floor(bucketStart/BUCKET)*BUCKET+BUCKET,node:nodeId,lines});
    lines=[];bucketStart=Math.floor(upTo/BUCKET)*BUCKET;
  };
  return {
    tally,buckets,firedHails,hailLines,
    setNode(id,wards){nodeId=id;clock=0;bucketStart=0;progress=null;wardIds=new Set(wards.map(ship=>ship.id));wardShown=new Map();wardStats=new Map();pilotMin=100;},
    pilotMin:()=>pilotMin,
    wardNow:()=>Object.fromEntries([...recs.values()].filter(rec=>wardIds.has(rec.id)).map(rec=>[rec.label,rec.ship.destroyed?0:Math.round(100*health(rec.ship)/fullHealth(rec.ship))])),
    wardStats:()=>Object.fromEntries([...wardStats.values()].map(row=>[row.label,{min:row.min,final:row.final}])),
    note(text){lines.push(text);},
    sample(run,t,view,nodeWorld){
      clock=t;
      const world=nodeWorld??locate(region,pilot.id);if(!world)return;
      // Every mission ship in the pilot's system plus any navy ship helping a mission side.
      for(const ship of world.traffic){
        if(!ship.missionEntity&&!ship.assistTarget)continue;
        let rec=recs.get(ship.id);
        if(!rec){rec={id:ship.id,ship,label:label(ship),side:ship.missionHostile?'hostile':'friendly',target:undefined,destroyed:false,disabled:false,hp:health(ship)};recs.set(ship.id,rec);}
        rec.ship=ship;
        // A staged wing can switch sides on release. Resolve allegiance before
        // tallying impacts, including a disable on the release tick.
        if(ship.missionEntity)rec.side=ship.missionHostile?'hostile':'friendly';
      }
      for(const impact of world.impacts??[]){
        if(seen.has(impact.id))continue;seen.add(impact.id);
        if(!['shield','armor','hull'].includes(impact.layer))continue;
        lastHit.set(impact.targetId,{by:impact.ownerId,at:clock});
        const key=impact.ownerId+'>'+impact.targetId,row=damage.get(key)??{attacker:nameOf(impact.ownerId),victim:nameOf(impact.targetId),hp:0,hits:0,pending:true};
        row.hits++;damage.set(key,row);
      }
      for(const rec of recs.values()){
        const ship=rec.ship,now=health(ship),lost=rec.hp-now;
        if(lost>0.5){
          // Health lost this interval goes to whoever's impacts landed on the ship in it; the impact rows already hold the count.
          const rows=[...damage.entries()].filter(([key])=>key.endsWith('>'+rec.id));
          if(rows.length){const each=lost/rows.length;for(const [,row] of rows)row.hp+=each;}
          else{const key='?>'+rec.id,row=damage.get(key)??{attacker:'unattributed (collision or blast)',victim:rec.label,hp:0,hits:0};row.hp+=lost;damage.set(key,row);}
        }
        rec.hp=now;
        if(ship.boardingState==='boarding'&&rec.attempt!==(ship.boardingAttempts??0)+1){
          rec.attempt=(ship.boardingAttempts??0)+1;
          lines.push('BOARDING '+rec.label+' attempt '+rec.attempt);
        }
        if(ship.boardingAttempts>0&&ship.boardingAttempts!==rec.resolved){
          rec.resolved=ship.boardingAttempts;
          lines.push('BOARDING '+rec.label+' attempt '+rec.resolved+' '+ship.boardingState);
        }
        const target=ship.npcTarget??ship.aggressor??null;
        if(target!==rec.target&&!ship.destroyed){
          rec.target=target;
          const pair=rec.id+'>'+target;
          if(target&&!announced.has(pair)){announced.add(pair);lines.push(rec.label+' ('+rec.side+') targets '+nameOf(target));}
        }
        // A ship that left the world (a released ward or raider reaching the gate, a set piece removed at a node change) is not a kill.
        if(ship.destroyed&&ship.despawned&&!rec.destroyed){rec.destroyed=true;lines.push('LEAVES '+rec.label+' ('+rec.side+'): left the system, not destroyed');}
        if(ship.destroyed&&!rec.destroyed){
          rec.destroyed=true;const by=byWhom(rec.id),cat=by?sideOf(by):'unknown';
          const key=['player','friendly','hostile'].includes(cat)?cat:'unknown';if(rec.side==='hostile'){tally.kills[key]++;credit(by,'kills');}down(rec,key);
          lines.push('KILL '+rec.label+' ('+rec.side+') destroyed by '+(by?nameOf(by)+' ('+key+')':'no recorded hit'));
          if(rec.side!=='hostile')tally.lostFriendly=(tally.lostFriendly??0)+1;
        }
        if(ship.disabled&&!rec.disabled&&!ship.destroyed){
          rec.disabled=true;const by=byWhom(rec.id),cat=by?sideOf(by):'unknown';
          const key=['player','friendly','hostile'].includes(cat)?cat:'unknown';if(rec.side==='hostile'){tally.disables[key]++;credit(by,'disables');}down(rec,key);
          lines.push('DISABLED '+rec.label+' ('+rec.side+') by '+(by?nameOf(by)+' ('+key+')':'no recorded hit'));
        }
      }
      for(const event of run.hailEvents??[]){
        if(firedHails.has(event.id))continue;firedHails.add(event.id);
        const words=String(event.text).replace(/\s+/g,' ').split(' ').slice(0,10).join(' ');
        lines.push('HAIL '+event.speaker+': "'+words+(String(event.text).split(/\s+/).length>10?'...':'')+'"');
        hailLines.push(event.id);
      }
      // Distances tick down every second: only a change of the words or the counts is news.
      const text=view?.objectives?.map(row=>row.progress).filter(Boolean).join(' | ')||null,shape=text&&text.replace(/[\d.]+ ?k?m\b/g,'#m').replace(/\d+ ?s\b/g,'# s');
      if(shape!==progress){progress=shape;if(text)lines.push('objective: '+text);}
      for(const rec of recs.values())if(wardIds.has(rec.id)){const pct=Math.round(100*health(rec.ship)/fullHealth(rec.ship)),row=wardStats.get(rec.id)??{label:rec.label,min:100,final:100};row.min=Math.min(row.min,pct);row.final=rec.ship.destroyed&&!rec.ship.despawned?0:pct;wardStats.set(rec.id,row);}
      pilotMin=Math.min(pilotMin,Math.round(100*health(pilot)/fullHealth(pilot)));
      flush(t);
    },
    finish(t){flush(t,true);}
  };
}

/** Geometry snapshot of a node's spawned groups, the player's start and the objective marker (read by geometry.mjs). */
function snapshotNode(region,pilot,run,definition,nodeId,systemId,marker){
  const node=definition.nodes[nodeId],groups=[];
  const spawns=(node.enter??[]).filter(effect=>effect.type==='spawn');
  const wardGroups=new Set(combatLeaves(node).filter(item=>item.type==='escort').map(item=>item.group));
  for(const spawn of spawns){
    const ships=findMissionEntities(region,run,spawn.group),first=ships[0];
    groups.push({group:spawn.group,systemId:spawn.systemId,hullId:spawn.ships?.[0]?.hullId??first?.hullId,name:spawn.ships?.[0]?.name,role:spawn.ships?.[0]?.role,count:ships.length||spawn.ships?.reduce((sum,entry)=>sum+(entry.count??1),0),
      hostile:!!spawn.hostile,invulnerable:!!spawn.ships?.some(entry=>entry.invulnerable),ward:wardGroups.has(spawn.group),attackGroup:spawn.attackGroup??null,
      position:spawn.position,
      route:spawn.route?{destination:spawn.route.destination,speed:Math.round(routePace(spawn.route,spawn.ships))}:null,
      durability:first?Math.round(first.maxHull+(first.maxArmor??0)+(first.maxShield??0)):null,
      shipSpeed:first?(first.maxSpeed??first.speedLimit??null):null,faction:spawn.ships?.[0]?.faction??null});
  }
  const world=locate(region,pilot.id);
  return {nodeId,systemId:systemId??world?.systemId,groups,
    player:{x:Math.round(pilot.x),y:Math.round(pilot.y),z:Math.round(pilot.z),docked:!!pilot.docked,portId:pilot.portId??null,cruise:pilot.speedLimit??null,loadoutId:pilot.loadoutId,range:null},
    marker:marker?{x:Math.round(marker.x),y:Math.round(marker.y),z:Math.round(marker.z),entity:!!marker.entity}:null};
}

/**
 * Plays one mission once. Options: definitions (catalog), forced ({nodeId: choiceId}), policy ('solo' | 'nofire'), nofireAt (Set of
 * node ids flown with no fire; with it set, every other node uses `policy`), maxFlownSeconds (sim budget), rngSeed (world RNG seed; null keeps the process seed), startJitter (seconds the world runs before the pilot starts each fight node, for variant replays: the fights draw no random numbers, so the seed alone changes nothing), seed ({'flag:<key>': value,
 * 'remembers:<contactId>': '+'|'-'}: what earlier missions decided, written into the world before accepting).
 * Returns {outcome, error, choices:[{nodeId,options,took,idx}], nodes:[node records], fired, flownSeconds, travelSeconds, flagsSet, wallMs,
 * tracker, quiet}. `quiet` is a second tracker that is not advanced while the pilot is in a jump, so its dead air leaves travel out.
 */
export function playStoryboardRun(definition,{definitions=sweepDefinitions,forced={},policy='solo',nofireAt=null,maxFlownSeconds=1500,seed=null,reuseLegs=null,trace=null,rngSeed=null,startJitter=0,loadout=null,rank=0}={}){
  // loadout: the pilot's fit (null: the starter Meridian); rank: a combat rank index (pilot-record.mjs combatRanks) for the pilot's record.
  // trace: optional debugging callback, called every few ticks of a flown node with {t, nodeId, pilot, goal, systemId, region, run}.
  // reuseLegs: Map nodeId -> note. A flight leg with no fight that is listed is teleported with that note (it was flown on an earlier path).
  const wall=Date.now(),region=newRegion(),{contact}=definition,world=region.get(contact.systemId);
  // rngSeed: seeds every world's simRandom stream (a variant replay changes only this; the choices and flags stay the same).
  if(rngSeed!==null)seedSimRandom(region,rngSeed);
  addFittedPilot(world,'ace','Ace',loadout??undefined);const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=100000;
  if(rank>0)(pilot.account.combatRecord??={}).kills=combatRanks[rank].kills;
  prepare(region,definition,pilot);
  for(const [key,value] of Object.entries(seed??{})){
    if(key.startsWith('flag:'))region.missionGraph.flags[key.slice(5)]=value;
    else if(key.startsWith('remembers:'))applyContactChanges(pilot.account,[{contactId:key.slice(10),remember:value}]);
  }
  // A mission that a gossip case opens: the pilot has solved it, at the first try.
  for(const {id} of caseUses(definition.requirements?.when))(wordOf(pilot.account).cases??={})[id]={tries:0,hints:[],solved:'right',at:region.missionGraph.year};
  const flagsBefore={...region.missionGraph.flags};
  const tracker=createExperienceTracker({definitions}),quietTracker=createExperienceTracker({definitions}),graph=()=>region.missionGraph,run=()=>graph().runs.at(-1);
  const recorder=createRecorder(region,pilot,definition),choices=[],nodes=[],snapshots=new Map();
  const result={missionId:definition.id,policy,nofireAt:nofireAt?[...nofireAt]:null,seed:seed??{},choices,nodes,snapshots,fired:recorder.firedHails,tracker,flownSeconds:0,travelSeconds:0,jumps:0};
  place(region,pilot,contact.systemId,{portId:contact.portId});
  if(!missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:graph().worldRevision},definitions)){result.error='accept refused: '+graph().notice;return finish();}
  let seq=0,clockAbs=0;const runId=run().id;
  function finish(){
    const last=graph()?.runs.find(row=>row.id===runId)??run();
    result.outcome=last?.stage??'none';
    if(last){tracker.close(last.id,last);quietTracker.close(last.id,last);}
    result.tracker=tracker.report().find(row=>row.runId===runId)??null;
    result.quiet=quietTracker.report().find(row=>row.runId===runId)??null;
    result.flagsSet=Object.fromEntries(Object.entries(graph()?.flags??{}).filter(([key,value])=>flagsBefore[key]!==value));
    result.wallMs=Date.now()-wall;result.buckets=recorder.buckets;result.tally=recorder.tally;result.hailIds=[...recorder.firedHails];
    return result;
  }
  // Flies one node. Returns when the run leaves it or the node's own time is up. dockAt ({systemId, portId}): fly to and land at that
  // berth instead of following the marker (a scene that must be reported in person), and return once docked there.
  // A plain `wait` node of any length (a hold, a cutscene beat): the pilot holds position and the world runs until the node advances,
  // capped at the wait, or the node's last timed event, plus a minute, or at the step's own time limit for a wait with an `until` event.
  // A scan that was not flown (a leg teleported on a later path, or the flown-time budget used up) is held the same way: the pilot sits at the
  // target with the scan started (satisfyPlain) and the world runs for the scan's duration, so it completes instead of advancing by one second.
  function holdWait(nodeId,objective){
    const scanLeaves=leafObjectives(objective).filter(leaf=>leaf.type==='scan');
    if(objective?.type!=='wait'&&!scanLeaves.length)return;
    const lastEvent=Math.max(0,...(run().definitionSnapshot.nodes[nodeId]?.events??[]).map(event=>Number(event.after)||0));
    const cap=objective.type==='wait'?objective.until&&run().definitionSnapshot.nodes[nodeId].timeout||Math.max(Number(objective.seconds)||0,lastEvent)+60:Math.max(...scanLeaves.map(leaf=>Number(leaf.duration)||0))+30;
    for(let t=0;t<cap&&run().stage==='active'&&run().node===nodeId;t+=DT){
      if(!pilot.docked){pilot.vx=pilot.vy=pilot.vz=0;pilot.speed=0;}
      advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);clockAbs+=DT;
    }
  }
  function flyNode(nodeId,{dockAt=null}={}){
    const node=run().definitionSnapshot.nodes[nodeId],bot=createBot(),at=nodeId;
    const leaves=combatLeaves(node),first=leaves[0],systemId=dockAt?.systemId??first?.systemId??run().groups[first?.group]?.systemId??node.objective.systemId??node.enterOnArrival??locate(region,pilot.id)?.systemId;
    const nofire=policy==='nofire'||(nofireAt?.has(nodeId)??false);
    const effective=nofireAt?(nofire?'nofire':policy):policy;
    const wardLeaf=leaves.find(item=>item.type==='escort');
    const cur=locate(region,pilot.id);
    // Start where a player would be: undock from the berth, else carry on from where the last node left the pilot, else arrive at the gate.
    let snap=null;
    const away=cur?.systemId!==systemId,from=cur&&{systemId:cur.systemId,portId:pilot.docked?pilot.portId:null};
    const takeSnap=how=>{
      const marker=navigationPoint(region,pilot,run,definitions);
      snap=snapshotNode(region,pilot,run(),definition,nodeId,systemId,marker);snap.policy=effective;snap.flown=true;
      if(away){
        // The geometry is measured from where the pilot comes out of the node's gate; the journey there is flown and timed.
        const gate=arrival(region,systemId,null);Object.assign(snap.player,{x:Math.round(gate.x),y:Math.round(gate.y),z:Math.round(gate.z),docked:false});
        how='gate (from '+from.systemId+(from.portId?', undocking at '+from.portId:'')+')';
      }
      snap.player.how=how;
      snapshots.set(nodeId,snapshots.get(nodeId)??snap);
    };
    // The pilot starts where the player really is: docked at the previous scene's port (or in flight where the last node left it) and
    // flies to this node, through the jump gate when it is in another system.
    if(pilot.docked){
      takeSnap('undocked from '+pilot.portId);
      for(const interact of [true,false]){setInput(locate(region,pilot.id),pilot.id,{seq:++seq,interact});tickRegion(region,DT);}
    }else takeSnap('continuing');
    pilot.seq=Math.max(pilot.seq??0,seq);seq=pilot.seq;
    const dockSite0=dockAt&&region.get(dockAt.systemId)?.sites.find(site=>site.id===dockAt.portId);
    const goalNow=()=>dockSite0?{systemId:dockAt.systemId,x:dockSite0.x,y:dockSite0.y,z:dockSite0.z}:navigationPoint(region,pilot,run,definitions);
    let goal=goalNow();
    const {wards}=plan(region,run(),node,systemId);
    recorder.setNode(nodeId,wards);
    const scanLeaf=leafObjectives(node.objective).find(leaf=>leaf.type==='scan');
    const scanTarget=leaf=>{
      if(leaf.position)return {x:leaf.position[0],y:leaf.position[1],z:leaf.position[2]};
      const ship=leaf.group&&findMissionEntities(region,run(),leaf.group).find(entry=>!entry.destroyed&&entry.hull>0);
      return ship?{x:ship.x,y:ship.y,z:ship.z,drift:ship.speed??0}:null;
    };
    const escape=!dockAt&&localEscapeLeg(node),fight=leaves.length>0||escape||!!node.lure,boardGroups=new Set(leaves.filter(item=>item.type==='board').map(item=>item.group));
    const objectiveGroups=[...new Set(leaves.filter(item=>['destroy','disable','down','board'].includes(item.type)).map(item=>item.group))];
    const rec={nodeId,objectiveGroups,flown:true,leg:!fight,policy:effective,startAbs:clockAbs,enteredSeconds:away?null:0,wardsAtEntry:null,jumpFailures:0,seconds:0,travelSeconds:0,hostiles:0,wards:{},outcome:null,exit:null,jumps:0,friendlyFireHolds:0};
    nodes.push(rec);
    const limit=Math.min((node.timeout??(fight?240:LEG_SECONDS))+20,maxFlownSeconds-result.flownSeconds);
    const before0=JSON.parse(JSON.stringify(recorder.tally));
    let recovering=false,doneRest=false,untracked=0,sinceSample=0,dt=DT,stuck=0;
    const dockLeaf=dockAt??leafObjectives(node.objective).find(leaf=>['dock','deliver','smuggle'].includes(leaf.type)&&leaf.portId);
    const dockSite=dockLeaf&&region.get(dockLeaf.systemId)?.sites.find(site=>site.id===dockLeaf.portId);
    // Variant replays: the pilot reaches each fight a moment later, which shifts every ship's timing the way a real player's would.
    if(startJitter>0&&fight)for(let t=0;t<startJitter&&run().stage==='active'&&run().node===nodeId;t+=DT){advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);clockAbs+=DT;}
    for(let t=0,n=0;t<limit;t+=dt,n++){
      if(run().stage!=='active'||run().node!==nodeId)break;
      dt=rec.leg&&pilot.jump?.phase==='hyperspace'&&!pilot.hyper?.fight?HYPER_DT:DT;
      if(dockAt&&pilot.docked&&pilot.portId===dockAt.portId&&locate(region,pilot.id)?.systemId===dockAt.systemId)break;
      const {hostiles,wards:liveWards}=plan(region,run(),node,systemId),w=locate(region,pilot.id);
      const here=hostiles.filter(ship=>(!ship.missionCeased||ship.missionPresses)&&botAlive(ship)&&w===region.get(run().groups[ship.missionGroup]?.systemId)
        &&(!run().groups[ship.missionGroup]?.config?.hostileOnRelease||ship.missionHostile));
      rec.hostiles=Math.max(rec.hostiles,hostiles.length);
      if(rec.enteredSeconds===null&&w?.systemId===systemId){rec.enteredSeconds=t;rec.wardsAtEntry=recorder.wardNow();rec.jumps++;result.jumps++;recorder.note('PLAYER ENTERS '+systemId+' (after '+Math.round(t)+' s of flying)');}
      // Time in a jump (gate staging, the vortex, hyperspace) is travel: the quiet tracker does not count it as dead air.
      if(inTransit(pilot)){rec.travelSeconds+=dt;result.travelSeconds+=dt;}else untracked+=dt;
      sinceSample+=dt;
      if(n%PATH_TICKS===0){
        tracker.sample(region,sinceSample);quietTracker.sample(region,untracked);untracked=0;sinceSample=0;
        goal=goalNow();
        if(escape&&!goal){rec.stalled='missing escape marker';break;}
        trace?.({t,nodeId,pilot,goal,systemId:w?.systemId,region,run:run()});
        // Another system: fly to this gate and request the jump like the jump button does (the gate autopilot takes it from there).
        // An explicit traffic hold can last while a fleet clears the slot. It still counts against the leg and contact clocks.
        // Only unexplained stops trigger the 10 s fallback.
        stuck=pilot.gateStage&&!pilot.gateStage.gateHold&&!pilot.gateStage.staged&&!pilot.jump&&pilot.speed<1?stuck+PATH_TICKS*DT:0;
        if(stuck>10&&goal&&goal.systemId!==w?.systemId){rec.stalled='the gate autopilot stood still short of the '+w.systemId+' gate for 10 s';recorder.note('(gate staging stalled for the bot)');break;}
        if(!recovering&&goal&&goal.systemId!==w?.systemId&&!pilot.jump&&!pilot.gateStage&&!pilot.docked&&!inFight(pilot)){
          setInput(w,pilot.id,{seq:++seq});
          requestJump(w,pilot.id,{destination:goal.systemId});
          if(!pilot.gateStage&&!pilot.jump&&++rec.jumpFailures>=5){
            if(escape){rec.stalled='no gate route to the escape marker';break;}
            const gate=arrival(region,goal.systemId,null);place(region,pilot,goal.systemId,{position:[gate.x,gate.y,gate.z]});pilot.speed=gate.speed;rec.teleported=true;recorder.note('(no gate route for the bot: moved through the gate)');
          }
        }
      }
      // A scan or a supply is staged the way the sweeps do once the pilot has flown to the marker; a dock or delivery is flown for real below.
      if(!doneRest&&goal&&Math.hypot(pilot.x-goal.x,pilot.y-goal.y,pilot.z-goal.z)<350&&!combatLeaves(node).length&&leafObjectives(node.objective).some(leaf=>leaf.type==='supply')){
        doneRest=true;for(const leaf of leafObjectives(node.objective))if(leaf.type==='supply')satisfyPlain(region,pilot,run(),leaf);
      }
      // A scan is flown like a player does it: close inside the scan radius, slow below its speed limit, press interact and hold still
      // until it completes. (It used to be teleported once near the marker while the bot flew on, so the scan was interrupted and the
      // node ran to the cap: 2.2 `wreck`.)
      // In a compound node (a scan plus a fight, 3.3 `salvage`) the scan is flown the same way once no live hostile is left here.
      const scanPoint=scanLeaf&&(!combatLeaves(node).length||!here.length)&&w?.systemId===scanLeaf.systemId?scanTarget(scanLeaf):null;
      if(scanPoint)goal={systemId:scanLeaf.systemId,...scanPoint};
      // A standoff (node.standoff): the marker in front of the ship that calls, or a place to wait between calls.
      const stand=standoffSpec(run())&&standoffView(region,run(),pilot),call=stand&&liveStandoff(run())?.open?standoffSpec(run()).calls[liveStandoff(run()).call]:null;
      const pair=call&&standoffPair(region,run(),call),standPoint=stand?.position&&stand.systemId===w?.systemId?
        {systemId:stand.systemId,x:stand.position[0],y:stand.position[1],z:stand.position[2],drift:pair?(standoffSpec(run()).guard==='target'?pair.to:pair.from).speed??0:0}:null;
      if(standPoint)goal=standPoint;
      if(!doneRest&&combatLeaves(node).length&&!here.length&&combatLeaves(node).every(item=>item.type!=='escort')){doneRest=true;for(const leaf of leafObjectives(node.objective))if(!['escort','destroy','disable','board','dock','deliver','smuggle','scan'].includes(leaf.type))satisfyPlain(region,pilot,run(),leaf);}
      // Solo pilot: intercepts the nearest live hostile within reach, or anything attacking a ward or the pilot; no-fire pilot never targets.
      const friends=friendlyShips(w,pilot);
      let near=[];
      const escaping=escape&&w?.systemId===systemId;
      if(effective!=='nofire'&&!escaping){
        near=here.filter(ship=>dist(ship,pilot)<SOLO_RANGE||ship.aggressor===pilot.id||liveWards.some(ward=>dist(ship,ward)<1500));
        near=near.filter(ship=>!ship.invulnerable&&!ship.killableBy);// a player cannot hurt a canon ship or one only a named killer can (killableBy)
        // Ships only a pilot can hurt (sectorGuard) come first, as the step's text tells the player: nobody else will stop them.
        const own=here.filter(ship=>ship.sectorGuard);
        if(own.length)near=[...own,...near.filter(ship=>!own.includes(ship)&&ship.aggressor===pilot.id&&dist(ship,pilot)<800)];
        // Any other ship that opens fire on the pilot (a faction patrol on the lane) is fought back, as a player would.
        const lane=w?[...(w.traffic??[]),...(w.ambientTraffic??[]),...(w.raiders??[]),...(w.fleetWaves??[]).flatMap(wave=>wave.members??[])]:[];
        for(const ship of lane)if((ship.aggressor===pilot.id||ship.npcTarget===pilot.id)&&!ship.missionEntity&&!ship.invulnerable&&botAlive(ship)&&!near.includes(ship)){near.push(ship);if(!rec.laneAttackers?.includes(ship.id))(rec.laneAttackers??=[]).push(ship.id);}
      }
      // The bot does not touch the ship while the gate autopilot or the jump has it: bot.step turns the nose directly (trackNose), which
      // held the nose on the gate centre while the staging helm needed it on the gate axis, so the ship never counted as staged.
      if(!recovering&&inFight(pilot)){
        // A Mayday: a pilot who does not steer flies on (the lane autopilot carries it past). An ambush: fight the attackers while
        // flying on down the beam (+z), the way out of the fight (outrun them or reach the exit).
        const fightWorld=locate(region,pilot.id);
        if(pilot.hyper.fight.passing)setInput(fightWorld,pilot.id,{seq:++seq});
        else{
          const raiders=(fightWorld?.raiders??[]).filter(ship=>ship.ambush&&!ship.ambushVictim&&botAlive(ship));
          const cmd=bot.step(pilot,{hostiles:effective==='nofire'?[]:raiders,goal:{x:0,y:0,z:pilot.z+20000},hold:0,dt:DT});
          if(!cmd.target&&cmd.angle<1.4)cmd.thrust=1;
          if(effective==='nofire')cmd.fire=false;
          setInput(fightWorld,pilot.id,{seq:++seq,...cmd});
        }
      }
      // Keep the same mission, clock and world running while the pilot waits for the replacement ship.
      if(recovering){
        if(pilot.trainingRecoverySeconds===recoveryReadySeconds){
          if(!confirmRecovery(w,pilot.id,pilot.account.shipGeneration??0)){
            rec.lost=true;result.error='recovery refused at '+nodeId;break;
          }
          recorder.note('PILOT recovered at '+(pilot.docked?pilot.portId:'open space'));
          rec.recoveries=(rec.recoveries??0)+1;
          recovering=false;rec.detour=null;rec.stuckFor=0;goal=goalNow();
          setInput(w,pilot.id,{seq:++seq,interact:pilot.docked});
        }
      }else if(!inTransit(pilot)){
        // A flight leg that ends at a berth in this system: a pilot set on by ships outside the mission makes for the berth rather
        // than fighting them in a starter ship (it still fights mission hostiles).
        const fleeing=!fight&&dockSite&&w===region.get(dockLeaf.systemId);
        if(fleeing)near=near.filter(ship=>ship.missionEntity);
        // A board objective: once the target is disabled it is no longer shot at; with no other attacker close by the pilot flies the
        // guided approach (inside BOARDING_RADIUS, below BOARDING_SPEED) and gives the player's plunder order (boardPirate, as the server
        // does). The bot used to stop at the disable, and every board node ran to its timeout.
        const prize=boardGroups.size?[...boardGroups].flatMap(group=>findMissionEntities(region,run(),group))
          .find(ship=>ship.disabled&&!ship.destroyed&&['disabled','repelled','boarding'].includes(ship.boardingState)&&w?.traffic.includes(ship)):null;
        if(prize)near=near.filter(ship=>ship!==prize&&!(boardGroups.has(ship.missionGroup)&&ship.disabled));
        // A ship to take alive that an ally shoots to destroy (`noQuarter`): whoever does most of the damage decides, so the pilot shoots at her and at nothing else.
        const raced=w?.traffic?.some(ship=>ship.noQuarter&&botAlive(ship))?near.filter(ship=>ship.takeAlive&&!ship.disabled):[];
        if(raced.length)near=raced;
        const boarding=prize&&!near.some(ship=>dist(ship,pilot)<1500);
        const aims=new Map(near.map(ship=>[ship.id,clearAim(pilot,ship,friends)]));
        const softGroups=new Set(leaves.filter(item=>item.type==='disable'||item.type==='board').map(item=>item.group));
        // Stuck against a hull (a station between the pilot and its marker: side-pier `mouth` sits behind New Harbor's pier): the bot has
        // no obstacle avoidance, so after 2 s pressed against something with no hostile near it flies a short sidestep, then resumes.
        const goalArg=goal&&goal.systemId!==w?.systemId?w.gate:goal;
        if(goalArg&&!near.length&&pilot.speed<2&&(rec.lastThrust??0)>0&&dist(pilot,goalArg)>300)rec.stuckFor=(rec.stuckFor??0)+DT;else if(pilot.speed>=2)rec.stuckFor=0;
        if(rec.stuckFor>2&&!rec.detour){const side=pilot.x>=(goalArg?.x??0)?1:-1;rec.detour={x:pilot.x+side*450,y:pilot.y+120,z:pilot.z-80,until:t+25};rec.stuckFor=0;rec.detours=(rec.detours??0)+1;}
        if(rec.detour&&(dist(pilot,rec.detour)<90||t>rec.detour.until))rec.detour=null;
        const steerGoal=rec.detour??goalArg;
        // A node that also asks for a berth (1.3 `homeHunted`): once the fight is over the pilot flies all the way in to dock.
        const berth=dockSite&&combatLeaves(node).length&&!here.length&&!near.length&&w===region.get(dockLeaf.systemId);
        const hideLeaf=leafObjectives(node.objective).find(leaf=>leaf.cover),shelter=hideLeaf&&shelterShip(region,run(),hideLeaf,pilot,w);
        // Once it has shot past the berth and circled, it comes in as a player does the second time: slowly (park).
        const landing=rec.overshot&&dockSite&&w===region.get(dockLeaf.systemId)&&dist(pilot,dockSite)<PARK_RANGE?dockSite:null;
        const spot=!near.length&&!escaping&&!rec.detour&&(standPoint??scanPoint??landing);
        const formed=spot?null:formUp(pilot,steerGoal,near);// beside a ship on a tow, at her speed
        const stepped=boarding?{}:shelter?flyUnderCover(pilot,shelter,hideLeaf.cover,DT):spot&&dist(pilot,spot)<PARK_RANGE?park(pilot,spot,spot.drift??0):formed??(stand&&!steerGoal?{brake:true}:escaping?steerEscape(pilot,steerGoal,t):bot.step(pilot,{hostiles:near.map(ship=>aims.get(ship.id).target),goal:steerGoal,hold:scanPoint||berth?0:leaves.length?450:0,catchUp:liveWards.length&&!scanPoint?ESCORT_CATCH_UP:undefined,dt:DT,soft:ship=>softGroups.has(ship.missionGroup)}));
        // combat-bot's goal approach clamps thrust with its symmetric two-argument clamp, so it never gives more than 10 % thrust toward
        // a goal (the bot crossed systems at 40 m/s and legs ran to the cap). The storyboard applies the intended ease-off (full cruise,
        // easing off inside 250 m) here; the shared bot is left as it is because other flown tests are tuned on it (see the round-2 report).
        // The goal branch of combat-bot returns no `angle`, so the angle is measured here (round 2's ease-off never applied without it).
        // Cruise on peaceful legs and the scan approach after a fight. An escort more than ESCORT_CATCH_UP behind its ward catches up at full throttle.
        if(!shelter&&(!combatLeaves(node).length||scanPoint||berth)&&!here.length&&!liveWards.length&&!stepped.target&&stepped.thrust>0&&steerGoal&&steerToward(pilot,steerGoal).angle<1.4&&Number.isFinite(stepped.range))stepped.thrust=Math.max(.1,Math.min(1,stepped.range/250));
        if(!fight&&steerGoal&&!formed&&!landing&&!rec.detour&&!here.length&&!near.length&&
          circles(rec,{goal:goalArg?.systemId,gap:dist(pilot,steerGoal),facing:steerToward(pilot,steerGoal).angle,t,hiding:!!shelter})){
          Object.assign(stepped,{thrust:0,brake:true});if(!rec.circleNoted)recorder.note('PILOT was circling the marker: brakes and turns to face it');rec.circleNoted=true;rec.overshot=true;
        }
        // A disable or board target near the disable line gets only short bursts, as the human model does (mission-combat-flight.mjs),
        // so the bot does not blow through the narrow disabled window (3.3 `intercept` destroyed Ledger Nine).
        const soft=near.find(ship=>ship.id===stepped.target&&softGroups.has(ship.missionGroup));
        if(soft&&!raced.length&&soft.shield<=0&&soft.armor<=0&&soft.hull<=soft.maxHull*.2)Object.assign(stepped,{fire:t%1<.1&&stepped.fire,kinetic:false});
        let blocked=aims.get(stepped.target)?.blocked,cmd=blocked?{...stepped,fire:false,kinetic:false}:stepped;
        // Designation (4.3 `line`, 5.2 `raid`, 5.4 `line`): the briefing tells the pilot to hold a scan lock on a warship to mark it and on
        // the unresolved contact to unmask it. A player does it by keeping the contact selected (input.pdTarget) and in front of the nose
        // inside DESIGNATION_RANGE (target-designation.mjs). The bot does what the text says: a shrouded contact of a designation group is
        // its target until it breaks off (closed on with the guns held while it is masked), and any other target it fights in a
        // designation group is kept selected so it is marked. Without this every shrouded-controller fight was lost by the bot.
        const spec=node.designation;
        if(spec&&effective!=='nofire'&&!boarding){
          const marked=(spec.groups??[]).flatMap(group=>findMissionEntities(region,run(),group)).filter(ship=>botAlive(ship)&&!ship.missionDeparted&&!ship.missionWithdrawing&&w?.traffic?.includes(ship));
          const smear=marked.find(ship=>ship.shrouded);
          if(smear){
            const masked=shroudMasked(smear),toward=bot.step(pilot,{hostiles:[smear],goal:steerGoal,hold:0,dt:DT});
            cmd={...toward,fire:!masked&&toward.fire,kinetic:!masked&&toward.kinetic,pdTarget:'traffic:'+smear.id};
            // In range it stops and holds the contact ahead, as the scanner's line says. On the throttle it ended on top of the ship and circled there with no lock (5.4 `line`, two minutes).
            if(masked&&dist(pilot,smear)<(spec.range??DESIGNATION_RANGE)*.8)Object.assign(cmd,{thrust:0,brake:true});
            blocked=false;
          }else if(marked.some(ship=>ship.id===stepped.target))cmd={...cmd,pdTarget:'traffic:'+stepped.target};
          // Under half strength it backs out of the big ships' reach and marks for the fleet, once nothing is left that only a pilot can stop.
          if((pilot.hull+pilot.armor+pilot.shield)<(pilot.maxHull+pilot.maxArmor+pilot.maxShield)/2)rec.hurt=true;
          const ranged=!smear&&rec.hurt&&!here.some(ship=>ship.sectorGuard)&&markFromRange(pilot,marked.filter(ship=>!ship.disabled&&isCapitalHull(ship.hullId)),rec.markTarget,DT);
          if(ranged){cmd=ranged;rec.markTarget=ranged.target;blocked=false;}
        }
        if(blocked)rec.friendlyFireHolds+=DT;
        // Docking is flown for real: slow inside the port's interaction range and press interact (a pilot under attack may be refused, as in play).
        if(dockSite&&!near.length&&w===region.get(dockLeaf.systemId)&&withinSiteRange(pilot,dockSite)&&!pilot.docked){Object.assign(cmd,{thrust:0,brake:true,fire:false,interact:n%2===0});}
        if(scanPoint&&!near.length&&dist(pilot,scanPoint)<=scanLeaf.radius*.8){
          Object.assign(cmd,{turn:0,look:0,thrust:0,brake:true,fire:false,kinetic:false});
          // A scan inside an `all`/`any` objective is named by its path ('0.<index>'), as the client names it; a top-level scan needs no id.
          const scanPath=node.objective.type==='scan'?null:'0.'+(node.objective.objectives??[]).findIndex(item=>item===scanLeaf);
          const scanning=scanPath?run().scans?.[scanPath]&&!run().scans[scanPath].interrupted:run().interacting;
          if(pilot.speed<=(scanLeaf.maxSpeed??25)&&!scanning)order(region,pilot,{action:'interact',...(scanPath&&{objectiveId:scanPath})},run());
        }
        if(boarding)cmd=flyBoarding(w,pilot,prize);
        if(effective==='nofire')cmd.fire=false;
        const hopTo=leaves.map(item=>wardGateHop(run().definitionSnapshot,nodeId,item)).find(Boolean);
        if(hopTo&&!pilot.jump&&!pilot.gateStage&&liveWards.some(ship=>ship.missionWardState==='gate'&&dist(ship,pilot)<ESCORT_ARRIVAL_RANGE))requestJump(w,pilot.id,{destination:hopTo});
        // Pressing jump hands the ship to the gate autopilot with the stick centred (a held stick would take the helm back).
        setInput(w,pilot.id,pilot.gateStage?{seq:++seq}:{seq:++seq,...cmd});
        rec.lastThrust=pilot.gateStage?0:cmd.thrust;
      }
      advanceMissionSystem(region,dt,definitions);
      tickRegion(region,dt);
      // The server advances a boarding channel every tick outside tickRegion (apps/server/main.mjs); the harness does the same.
      {const held=locate(region,pilot.id);if(held)advanceBoarding(held);}
      clockAbs+=dt;rec.seconds=t;result.flownSeconds+=dt;
      if(n%STRIDE===0){const active=run().stage==='active'&&run().node===nodeId?missionSystemView(region,pilot,definitions,{run:run(),raw:true}).active:null;recorder.sample(run(),t,active,region.get(systemId));}
      if(!recovering&&(pilot.hull<=0||pilot.trainingRecoverySeconds>0)){
        const losses=rec.lossSeconds??=[];
        losses.push(t+dt);
        recorder.note('PILOT destroyed');
        if(node.objective.type==='defend'&&node.objective.grid&&pilot.trainingRecoverySeconds>0&&losses.length<=MAX_GRID_RECOVERIES){
          recovering=true;
        }else{
          rec.lost=true;result.error='the pilot was destroyed at '+nodeId+(rec.laneAttackers?.length?' by ships outside the mission that attacked it ('+rec.laneAttackers.slice(0,3).join(', ')+')':'');break;
        }
      }
      // Never follow a scene, retry or travel shortcut in a destroyed ship.
      if(recovering&&(run().stage!=='active'||run().node!==nodeId)){
        rec.lost=true;
        if(run().stage==='active')result.error='defense ended before pilot recovery at '+nodeId;
        break;
      }
    }
    recorder.finish(rec.seconds);rec.wards=recorder.wardStats();if(rec.wardsAtEntry)rec.wardLossBeforeArrival=Object.fromEntries(Object.entries(rec.wardsAtEntry).map(([name,pct])=>[name,100-pct]));
    const diff=group=>Object.fromEntries(Object.keys(recorder.tally[group]).map(key=>[key,recorder.tally[group][key]-before0[group][key]]));
    rec.kills=diff('kills');rec.disables=diff('disables');rec.pilotMin=rec.lossSeconds?.length?0:recorder.pilotMin();
    rec.downed=Object.fromEntries(Object.entries(recorder.tally.downed).map(([group,row])=>[group,Object.fromEntries(Object.entries(row).map(([key,count])=>[key,count-(before0.downed[group]?.[key]??0)]))]).filter(([,row])=>Object.values(row).some(Boolean)));
    rec.byGroup=Object.fromEntries(Object.entries(recorder.tally.byGroup).map(([group,row])=>[group,{kills:row.kills-(before0.byGroup[group]?.kills??0),disables:row.disables-(before0.byGroup[group]?.disables??0)}]).filter(([,row])=>row.kills||row.disables));
    return rec;
  }
  for(let step=0;step<8000&&run().stage==='active';step++){
    const nodeId=run().node,node=run().definitionSnapshot.nodes[nodeId];
    if(node.objective.type==='choice'){
      const scene=sceneOf(run().definitionSnapshot,nodeId);
      // A scene that must be reported in person (or a departure decision at a berth): fly there and land, as a player would.
      const berth=(node.requirePresence?node.at:null)??((node.departureChoice||scene?.debrief)&&scene?.kind==='landing'?scene:null);
      if(berth&&!(pilot.docked&&pilot.portId===berth.portId&&locate(region,pilot.id)?.systemId===berth.systemId)&&result.flownSeconds<maxFlownSeconds){
        const leg=flyNode(nodeId,{dockAt:{systemId:berth.systemId,portId:berth.portId}});leg.scene=true;
        if(leg.lost)break;
        if(!pilot.docked){leg.fallback='did not land at '+berth.portId+' after '+Math.round(leg.seconds)+' s: moved to the berth';place(region,pilot,berth.systemId,{portId:berth.portId});}
      }
      if(node.departureChoice&&!order(region,pilot,{action:'requestDeparture'},run())){result.error='departure request refused at '+nodeId;break;}
      const options=node.choices.map(c=>({id:c.id,label:c.label,pull:c.pull??null,consequence:c.consequence??null,flags:(c.effects??[]).filter(e=>e.type==='flag').map(e=>e.key+'='+JSON.stringify(e.value)),next:c.next,epilogue:c.epilogue??null}));
      const preferred=forced[nodeId],ordered=[...options.keys()].sort((a,b)=>(options[a].id===preferred?-1:0)-(options[b].id===preferred?-1:0)||a-b);
      let taken=-1;
      for(const index of (preferred?ordered:options.keys())){
        for(let attempt=0;attempt<2&&taken<0;attempt++){
          if(order(region,pilot,{action:'choose',choiceId:options[index].id},run()))taken=index;
          else if(attempt===0)dockAtPickup(region,pilot,run());
        }
        if(taken>=0)break;
      }
      if(taken<0){result.error='no choice could be taken at '+nodeId+': '+graph().notice;break;}
      choices.push({nodeId,title:node.title,options,took:options[taken].id,idx:taken,scene:scene?.kind??null});
      nodes.push({nodeId,flown:false,choice:true});
      continue;
    }
    // Flown: a fight, any spawned ship (a ward, a freighter, a checkpoint) or a flight leg (travel, dock, deliver), except a node that
    // must be flown unseen (the bot does not hide).
    const kind=nodeKind(node),fight=kind==='fight',stealth=kind==='stealth',flown=fight||kind==='leg';
    let fallback=null;
    if(flown&&!fight&&reuseLegs?.has(nodeId)){
      nodes.push({nodeId,flown:false,seconds:0,outcome:null,reused:reuseLegs.get(nodeId)});
      // A leg that ends on one of its own timed lines (`until`) was heard on the path that flew it: its flight clock is moved to the last of them.
      if(node.objective.until)run().flightElapsed=Math.max(run().flightElapsed??0,...(node.events??[]).filter(event=>event.trigger?.since==='flight').map(event=>event.after));
      pilot.gateStage=null;delete pilot.jump;
      for(let k=0;k<2&&run().stage==='active'&&run().node===nodeId;k++){satisfyPlain(region,pilot,run(),node.objective);advanceMissionSystem(region,.5,definitions);clockAbs+=.5;}
      if(run().stage==='active'&&run().node===nodeId)holdWait(nodeId,node.objective);
      if(run().stage==='active'&&run().node===nodeId){result.error='reused leg '+nodeId+' did not complete by teleport';break;}
      continue;
    }
    // A dock objective at the berth the pilot is already docked at completes without flying.
    if(flown&&!fight&&pilot.docked){
      for(let k=0;k<3&&run().stage==='active'&&run().node===nodeId;k++){advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);}
      if(run().stage!=='active'||run().node!==nodeId){nodes.push({nodeId,flown:false,docked:true,seconds:0,outcome:null});continue;}
    }
    if(flown&&result.flownSeconds<maxFlownSeconds){
      const before=nodeId,rec=flyNode(nodeId);
      if(rec.lost)break;
      if(run().stage!=='active'||run().node!==before)continue;
      if(fight){result.error='node '+before+(rec.stalled?' stalled: '+rec.stalled:' still active after '+Math.round(rec.seconds)+' s of flying');rec.outcome='stuck';break;}
      // A flight leg the bot could not finish falls back to the sweeps' teleport, with a note in the report.
      fallback=(rec.stalled??'the bot did not finish the leg in '+Math.round(rec.seconds)+' s of flying')+': teleported';rec.fallback=fallback;
    }else if(flown&&fight){result.error='flown-time budget used at '+nodeId;break;}
    else if(flown)fallback='flown-time budget used: teleported';
    // A node with no fight: the objective is met the way the sweeps do (teleport), after taking a geometry snapshot of its spawns.
    if((node.enter??[]).some(effect=>effect.type==='spawn')&&!snapshots.has(nodeId))snapshots.set(nodeId,Object.assign(snapshotNode(region,pilot,run(),definition,nodeId,null,null),{flown:false}));
    const flownRec=nodes.at(-1)?.nodeId===nodeId&&nodes.at(-1).flown&&nodes.at(-1).fallback?nodes.at(-1):null;
    if(!flownRec)nodes.push({nodeId,flown:false,seconds:0,outcome:null,fallback,stealth:stealth?STEALTH_NOTE:null});
    if(fallback){pilot.gateStage=null;pilot.course=null;delete pilot.jump;}
    // A node that starts on arrival waits for a ship in flight in its system (as in both autoplay files).
    if(node.enterOnArrival&&run().clockStart===undefined&&node.objective.type!=='dock'){
      const gate=arrival(region,node.enterOnArrival,null);
      place(region,pilot,node.enterOnArrival,{position:[gate.x,gate.y,gate.z]});advanceMissionSystem(region,DT,definitions);
    }
    satisfyPlain(region,pilot,run(),node.objective);
    advanceMissionSystem(region,node.objective.type==='wait'||node.objective.type==='scan'?1:.5,definitions);
    clockAbs+=.5;
    holdWait(nodeId,node.objective);
    if(run().stage==='active'&&run().node===nodeId){result.error='non-flown node '+nodeId+' did not complete';break;}
  }
  if(!result.error&&run().stage==='active')result.error='still active at '+run().node;
  // Node outcomes from the run history (the same record the experience tracker reads).
  const last=graph().runs.find(row=>row.id===runId);
  for(const rec of nodes){
    if(rec.choice)continue;
    const done=last?.history?.findLast?.(event=>event.node===rec.nodeId);
    rec.outcome=rec.outcome??done?.completed?.outcome??null;
    const def=last?.definitionSnapshot?.nodes?.[rec.nodeId];
    const idx=last?.history?.findLastIndex?.(event=>event.node===rec.nodeId);
    const next=idx>=0?last.history[idx+1]?.node:null;
    rec.exit=next??null;
    // A completed objective may leave by a `branches` entry instead of onSuccess (2.4 `night` goes to `fall` when the clinic is open): that is success too.
    rec.viaSuccess=!!def&&!!next&&(def.onSuccess===def.onFailure?next===def.onSuccess&&rec.outcome!=='failure':next!==def.onFailure&&(next===def.onSuccess||(def.branches??[]).some(branch=>branch.next===next)));
  }
  return finish();
}

// Full throttle past a berth can end in a circle round it that never closes (5.1 `drop`: 1,074 m out, at 563 m/s). After 8 s with no gain on a
// peaceful leg the bot does what a player does: it brakes, turns to face the marker, and goes on. Under cover it keeps station beneath a ship that
// takes its own way, so no gain on the marker is no circle there: braking would leave the bot in the open.
export function circles(rec,{goal,gap,facing,t,hiding}){
  if(hiding){rec.circle=null;return false;}
  if(!rec.circle||rec.circle.goal!==goal||gap<rec.circle.best-20)rec.circle={goal,best:gap,since:t};
  if(t-rec.circle.since<=8)return false;
  if(facing>.3)return true;
  rec.circle={goal,best:gap,since:t};return false;
}
