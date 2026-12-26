// Flown mission combat (mission design plan 9a). A mission is played from accept to its end through the real mission system; at each
// escort, destroy or disable node the scripted pilot FLIES through the real controls against the real combat model, starting from where a
// player would realistically be (the previous objective's position, or the jump gate). Two pilots:
//  - the combat bot (combat-bot.mjs): tracks at the ship's own turn limits, an upper bound on human aim (the winnability sweep);
//  - the human model (aim-assist-eval.mjs createHumanPilot): perception lag, a wandering hand, stick steering, the sticky reticle on as
//    it is by default (the difficulty measurement against the chapter bands).
// Not a test file: mission-combat-autoplay.test.mjs and tools/reports/mission-difficulty.mjs use it.
import {tickRegion,locate,pilotSystemId,requestJump} from './regional.mjs';
import {planetDetour,worldBodies} from './planet-flight.mjs';
import {setInput} from './flight.mjs';
import {MERIDIAN_REFIT,addFittedPilot} from './benchmark-loadouts.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {findMissionEntities,missionPilotKey,ESCORT_ARRIVAL_RANGE,wardGateHop,isEscortWard} from './mission-scenarios.mjs';
import {leafObjectives} from './mission-detection.mjs';
import {formUp,openEndPosition,towStation} from './cover-pilot.mjs';
import {sceneOf} from './mission-offers.mjs';
import {createBot,botAlive,steerToward,ESCORT_CATCH_UP} from './combat-bot.mjs';
import {leaving} from './jump-fx.mjs';
import {pilotOrders,standingDown} from './pilot-orders.mjs';
import {boardPirate,advanceBoarding,boardingDistance,BOARDING_RADIUS,BOARDING_SPEED} from './boarding.mjs';
import {describePilotFit} from './flight-content.mjs';
import {combatRanks} from './pilot-record.mjs';
import {AIMERS,createHumanPilot,rng} from './aim-assist-eval.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {pilotModel as createPilotModel} from './pilot-model.mjs';
import {gateChargeSeconds,vortexSeconds} from './jump-timing.mjs';
import {TURN_ON_RANGE} from './pilot-tactics.mjs';
import {definitions as sweepDefinitions,place,prepare,reaches,order,dockAtPickup,newRegion} from './mission-autoplay-support.mjs';

// What a flight does with each objective leaf type, in one place (2026-12-12). 'fight': the leaf names ships to reduce, guard or spare;
// 'compound': all/any (their own leaves are classified); 'none': nothing to fly (a choice, a wait); 'marker': the player model flies to the
// objective marker the HUD shows, stops there and presses the in-flight action it offers (objectiveTask), and a berth or what it cannot fly is
// done by satisfyPlain. A type the engine gains later falls back to 'marker'; pilot-objective-tasks.test.mjs fails until it is listed here.
export const OBJECTIVE_TASKS=Object.freeze({escort:'fight',destroy:'fight',disable:'fight',down:'fight',defend:'fight',board:'fight',all:'compound',any:'compound',choice:'none',wait:'none',
  travel:'marker',dock:'marker',recover:'marker',deliver:'marker',smuggle:'marker',supply:'marker',scan:'marker'});
export const objectiveTaskOf=type=>OBJECTIVE_TASKS[type]??'marker';
const COMBAT=new Set(Object.keys(OBJECTIVE_TASKS).filter(type=>OBJECTIVE_TASKS[type]==='fight'));
const DT=1/30;
export const combatLeaves=node=>leafObjectives(node.objective).filter(item=>COMBAT.has(item.type));
// A run for the gate (The Long Watch, 2026-12-11): a node with no combat objective whose entry spawns hostile ships, and whose objective is
// to reach another system. Surviving it is the fight, so it is flown and measured like one: the pilot heads for the gate, fights what closes
// on it and jumps. Returns {travel, systemId} (the system the hostiles are in) or null.
export function escapeLeg(node){
  const travel=node?.objective?.type==='travel'?node.objective:null;
  if(!travel||combatLeaves(node).length)return null;
  const spawns=(node.enter??[]).filter(effect=>effect.type==='spawn'&&effect.hostile===true);
  return spawns.length&&spawns.every(effect=>effect.systemId!==travel.systemId)?{travel,systemId:spawns[0].systemId}:null;
}
// A step whose pilot is the bait (mission-lure.mjs) is flown too: a pilot who is not there loses it.
export const flownNode=node=>combatLeaves(node).length>0||!!escapeLeg(node)||!!node.lure;
export const STARTER_LOADOUT='meridian-courier';

// Section 9a: the ship a player can own by each chapter, and the bands a story fight is measured against in it. Chapter 2 is the owner's own
// ship after 1.3 (2026-12-24). Chapter 3 stays the Frazi: more armor, a quicker turn and at least as many wins in chapter 3's fights.
export const chapterShips=Object.freeze({1:['meridian-courier'],2:[MERIDIAN_REFIT,'kestrel-interceptor','frontier-hauler'],3:['frazi-retrofit','flyer-retrofit','aurora-standard'],4:['sky_serpent-retrofit','caravan-hauler'],5:['nial-retrofit','white-star-ranger']});
// The ship a chapter's fights are measured in: one per chapter, better with each, and a White Star at combat rank 3 from
// chapter 4 on (owner 2026-12-05, 2026-12-20).
export const benchmarkFit=chapter=>chapter>=4?{loadout:'white-star-ranger',rank:3}:{loadout:chapterShips[chapter]?.[0]??STARTER_LOADOUT,rank:0};
export const difficultyBands=Object.freeze({
  1:{win:[.85,1],left:[.5,.9],ttk:60},2:{win:[.75,.95],left:[.4,.8],ttk:75},3:{win:[.7,.95],left:[.3,.7],ttk:90},
  4:{win:[.7,.9],left:[.3,.7],ttk:120},5:{win:[.7,.9],left:[.3,.7],ttk:120}});
export const HUMAN_AIMER='two';
const ESCORT_LEASH=600,JUMP_REACH=1500;

export function arrival(region,systemId,previous){
  const world=region.get(systemId);
  // Same system as the previous objective: leave from where it left the pilot, 80 percent of its radius out toward the gate.
  if(previous&&previous.systemId===systemId){
    const gate=world.gate,away=[gate.x-previous.x,gate.y-previous.y,gate.z-previous.z],length=Math.hypot(...away)||1,reach=Math.min(previous.radius??0,700)*.8;
    return {x:previous.x+away[0]/length*reach,y:previous.y+away[1]/length*reach,z:previous.z+away[2]/length*reach,speed:previous.docked?0:120};
  }
  // Otherwise through the jump gate: 300 m inside it, facing the system's centre, at jump-arrival speed.
  const gate=world.gate,inward=[-gate.x,-gate.y,-gate.z],length=Math.hypot(...inward)||1;
  return {x:gate.x+inward[0]/length*300,y:gate.y+inward[1]/length*300,z:gate.z+inward[2]/length*300,speed:120};
}
// Objectives of this node: which ships to fight, which to guard. Anything hostile in the system that is bound to a ward or hunting the
// pilot is fought too. Invulnerable ships are never fought.
export function plan(region,run,node,systemId){
  const hostiles=[],wards=[];
  for(const leaf of combatLeaves(node)){
    const ships=findMissionEntities(region,run,leaf.group);
    if(leaf.type==='escort')wards.push(...ships);
    else hostiles.push(...ships.filter(ship=>leaf.type==='destroy'||!ship.disabled));
  }
  for(const [group,record] of Object.entries(run.groups))if(record.config?.hostile&&(!systemId||record.systemId===systemId))for(const ship of findMissionEntities(region,run,group))if(!hostiles.includes(ship)&&!ship.disabled)hostiles.push(ship);
  return {hostiles:hostiles.filter(ship=>!ship.invulnerable&&!leaving(ship)),wards};
}
// Did the flight win its node? The mission system records each node's outcome in the run history, which tells success from failure
// even when both edges lead to the same next node (a node whose onSuccess and onFailure are one scene).
function nodeWon(run,nodeId,node){
  if(run.stage==='failure')return false;
  const entry=run.history?.findLast(event=>event.node===nodeId&&event.completed);
  if(entry)return entry.completed.outcome==='success';
  return run.stage==='success'||run.node!==nodeId&&run.node!==node.onFailure;
}
const health=ship=>ship.hull+ship.armor+ship.shield,full=ship=>ship.maxHull+ship.maxArmor+ship.maxShield;

// Line of fire (owner 2026-11-28: friendly fire is real; the scripted pilot must not shoot its ward).
const FIRE_MARGIN=40,FRIEND_RADIUS=50,CLEAR_CAP=400;
const isFriend=ship=>!!ship.missionEntity&&!ship.missionHostile&&!ship.destroyed&&!(ship.hull<=0);
// Friendly ships (escort wards and any other non-hostile mission ship) of this pilot's system.
export function friendlyShips(world,pilot){return world.traffic.filter(ship=>isFriend(ship)&&ship.id!==pilot.id);}
/**
 * Is the shot corridor from `from` to `to` free of friendly ships? Segment-versus-sphere: a friend blocks when it lies between the two
 * points and within its radius plus a margin of the line. Returns {clear, blocker, side} where `side` is a unit vector pointing from the
 * blocker's closest approach away from it (the way to step to clear the line), only set when blocked.
 */
export function lineOfFireClear(from,to,friends,margin=FIRE_MARGIN){
  const d=[to.x-from.x,to.y-from.y,to.z-from.z],len=Math.hypot(...d)||1,u=d.map(v=>v/len);
  for(const friend of friends){
    if(friend.x===to.x&&friend.y===to.y&&friend.z===to.z)continue;
    const r=[friend.x-from.x,friend.y-from.y,friend.z-from.z],along=r[0]*u[0]+r[1]*u[1]+r[2]*u[2];
    if(along<=0||along>=len)continue;
    const off=[r[0]-u[0]*along,r[1]-u[1]*along,r[2]-u[2]*along],miss=Math.hypot(...off),reach=(friend.radius??FRIEND_RADIUS)+margin;
    if(miss>=reach)continue;
    let side=off.map(v=>-v/(miss||1));
    if(miss<1){const up=Math.abs(u[1])>.9?[1,0,0]:[0,1,0];side=[u[1]*up[2]-u[2]*up[1],u[2]*up[0]-u[0]*up[2],u[0]*up[1]-u[1]*up[0]];const n=Math.hypot(...side)||1;side=side.map(v=>v/n);}
    return {clear:false,blocker:friend,side,need:reach-miss,fraction:along/len};
  }
  return {clear:true};
}
// The aim point to use against `target`: the target itself when the corridor is clear, else the target shifted sideways (away from the
// blocking friend) so the pilot flies to a better angle. Returns {target, blocked}.
export function clearAim(pilot,target,friends){
  const check=lineOfFireClear(pilot,target,friends);
  if(check.clear)return {target,blocked:false};
  const shift=Math.min(CLEAR_CAP,(check.need+FIRE_MARGIN)/Math.max(check.fraction,.1));
  return {target:{...target,x:target.x+check.side[0]*shift,y:target.y+check.side[1]*shift,z:target.z+check.side[2]*shift},blocked:true};
}
// Per-flight friendly-fire bookkeeping: counts ticks with the trigger held back and the pilot's own impacts on friendly ships.
function lineKeeper(report){
  report.friendlyHits=0;report.holdFireSeconds=0;report.hits={};
  const seen=new Set();
  return {
    hold(cmd,blocked){if(!blocked)return cmd;report.holdFireSeconds+=DT;return {...cmd,fire:false,kinetic:false};},
    audit(world,pilot){
      const friends=new Set(world.traffic.filter(ship=>ship.missionEntity&&!ship.missionHostile).map(ship=>ship.id));
      for(const impact of world.impacts??[]){if(seen.has(impact.id))continue;seen.add(impact.id);if(impact.ownerId===pilot.id&&friends.has(impact.targetId))report.friendlyHits++;
        // Diagnostic: the pilot's own impacts per target (mission group, or the target id).
        if(impact.ownerId===pilot.id){const group=world.traffic.find(ship=>ship.id===impact.targetId)?.missionGroup??String(impact.targetId??'none').split(':')[0];report.hits[group]=(report.hits[group]??0)+1;}}
    }};
}
// The groups a node's failWhen fails on when they are destroyed ({groupDestroyed}, also inside any:[...]); an all:[...] needs every one gone, so it names none.
function failGroups(when){
  if(!when||typeof when!=='object')return [];
  return [...(typeof when.groupDestroyed==='string'?[when.groupDestroyed]:[]),...(Array.isArray(when.any)?when.any.flatMap(failGroups):[])];
}
// 1 when a fight (escort, destroy or disable node) is reachable from this node on the way to success, else 0.
function fightAhead(definition,nodeId,seen=new Set()){
  if(!definition.nodes[nodeId]||seen.has(nodeId))return 0;
  seen.add(nodeId);
  const node=definition.nodes[nodeId];
  if(flownNode(node))return 1;
  return [node.onSuccess,...(node.branches??[]).map(b=>b.next),...(node.choices??[]).map(c=>c.next)].filter(Boolean).some(next=>fightAhead(definition,next,seen))?1:0;
}

// The disabled, unboarded target of a board objective of this node, when no other hostile still fights (a disabled prize does not count as fighting).
function boardPrize(node,run,region,live){
  const groups=new Set(combatLeaves(node).filter(item=>item.type==='board').map(item=>item.group));
  if(!groups.size||live.some(ship=>!groups.has(ship.missionGroup)&&!ship.disabled))return null;
  return [...groups].flatMap(group=>findMissionEntities(region,run,group)).find(ship=>botAlive(ship)&&ship.disabled&&!ship.plundered&&!ship.escaped)??null;
}

function fly(region,pilot,run,systemId,previous,log,{definitions,human:humanPilot,model,carried=new Set(),charge=null,observer}){
  const chargeMark=charge?.ledger.legs.length??0;
  // A player model (pilotModel) flies like the human model but also fires secondaries, moves and manages the reactor.
  const human=model??humanPilot;
  const node=run().definitionSnapshot.nodes[run().node],nodeId=run().node;
  const world=()=>locate(region,pilot.id),bot=createBot();
  const start=arrival(region,systemId,previous);
  // A run for the gate starts where the pilot already flies (the scene before it left the pilot in that system).
  const escape=escapeLeg(node),continuing=escape&&!pilot.docked&&world()?.systemId===systemId;
  if(continuing)Object.assign(start,{x:pilot.x,y:pilot.y,z:pilot.z,speed:pilot.speed??0});
  else place(region,pilot,systemId,{position:[start.x,start.y,start.z]});
  const gate=escape&&world().gate;
  const target={x:0,y:start.y,z:0},wardPoint=combatLeaves(node).find(item=>item.type==='escort')?.destination;
  const heading=Math.atan2((wardPoint?.[0]??target.x)-start.x,(wardPoint?.[2]??target.z)-start.z);
  if(!continuing)Object.assign(pilot,{yaw:heading,pitch:0,roll:0,vx:Math.sin(heading)*start.speed,vy:0,vz:Math.cos(heading)*start.speed,speed:start.speed});
  if(node.enterOnArrival&&run().clockStart===undefined)advanceMissionSystem(region,DT,definitions);
  const limit=(node.timeout??240)+20,report={nodeId,seconds:0,killedAt:null},keeper=lineKeeper(report);
  const watched=new Map();// ward id -> health fraction when the escort first came within range
  // Every ward of the engine (isEscortWard: a friendly mission ship under way) the pilot flew beside in this node, whatever the node's
  // objective: a destroy node fought around the ward (The Long Watch screen) hands the ward on to the next node with that fight's damage.
  const met=new Set();
  const softGroups=new Set(combatLeaves(node).filter(item=>item.type==='disable'||item.type==='board').map(item=>item.group));
  const softTargets=ship=>softGroups.has(ship.missionGroup);
  // Ships the player model must not destroy: the disable and board groups, and a hostile group whose destruction the node fails on (failWhen
  // groupDestroyed). Once such a ship is disabled the model stops shooting it, never picks it again and holds fire when it lies in the line.
  const spareGroups=new Set([...softGroups,...failGroups(node.failWhen)]);
  const spare=ship=>spareGroups.has(ship.missionGroup);
  // Ships a combat leaf of the objective names (a ward never reaches the model as a hostile, so only ships to reduce count): the player
  // model weighs them above incidental hostiles. Read from the node's objective tree, not from objective type names.
  const objectiveGroups=new Set(combatLeaves(node).flatMap(item=>[item.group,...item.groups??[],...item.creditGroups??[]]).filter(Boolean));
  const orders=model?.fight?pilotOrders(run(),node,combatLeaves(node)):null;
  const spared=ship=>spare(ship)&&!!ship.disabled;
  // The input sequence continues from the pilot's last one (setInput drops any seq at or below it): restarting at 0 for each node made the
  // pilot deaf to its controls for the whole of every fight after the first.
  let seq=pilot.seq??0,doneRest=false,engaged=false,lastSeen=[],decision=null;
  model?.begin?.(0);
  // The player model's task from the HUD (objectiveTask), read every PATH_TICKS ticks; quietSince: when the shooting stopped.
  let task={marker:null,press:[]},quietSince=null;
  for(let t=0,n=0;t<limit;t+=DT,n++){
    if(run().stage!=='active'||run().node!==nodeId)break;
    const {hostiles,wards}=plan(region,run(),node,systemId);
    const live=hostiles.filter(ship=>botAlive(ship)&&(!orders||!standingDown(ship)));
    // Diagnostic only: the ships last in play; described once, when the flight ends (report.end).
    if(hostiles.length||wards.length)lastSeen=[...hostiles,...wards];
    if(live.length)engaged=true;else if(engaged&&report.killedAt===null)report.killedAt=t;
    // A node that also asks for a delivery or a dock: once the shooting is over, the pilot goes and does it (teleported, as in autoplay).
    // A run for the gate is never teleported: the pilot flies to the gate and jumps.
    if(model?.fight&&n%PATH_TICKS===0)task=objectiveTask(region,pilot,run,definitions);
    if(live.length)quietSince=null;else quietSince??=t;
    // The player model flies its non-combat leaves itself (to the marker, then the panel action); it is moved like the scripted pilot only
    // when the marker is a berth (docking is not flown here), when there is no marker, or after TASK_PATIENCE seconds of quiet without success.
    const placeRest=!model?.fight||!task.marker||task.marker.site||t-quietSince>=TASK_PATIENCE;
    if(!doneRest&&!live.length&&!escape&&placeRest){doneRest=true;for(const leaf of leafObjectives(node.objective))if(!COMBAT.has(leaf.type))satisfyPlain(region,pilot,run(),leaf,charge);}
    if(model?.fight)for(const action of task.press)if(order(region,pilot,{action:'interact',...(action.objectiveId!==undefined&&{objectiveId:action.objectiveId})},run()))task.press=[];
    const liveWards=wards.filter(ship=>!ship.destroyed&&ship.hull>0);
    // A ward the pilot already escorted through an earlier node arrives with that node's damage: only a ward new to the pilot is checked against full health.
    for(const ward of liveWards)if(!watched.has(ward.id)&&!carried.has(ward.id)&&Math.hypot(pilot.x-ward.x,pilot.y-ward.y,pilot.z-ward.z)<ESCORT_ARRIVAL_RANGE)watched.set(ward.id,health(ward)/full(ward));
    for(const ship of world().traffic)if(!met.has(ship.id)&&isEscortWard(ship)&&!ship.destroyed&&ship.hull>0&&Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)<ESCORT_ARRIVAL_RANGE)met.add(ship.id);
    const lead=liveWards[0],defense=node.objective.type==='defend'?node.objective.position:null;
    const goal=lead?towStation(lead)??{x:lead.x,y:lead.y+80,z:lead.z-300}:defense?{x:defense[0],y:defense[1],z:defense[2]}:gate?{x:gate.x,y:gate.y,z:gate.z}:null;
    // The player model with no ward or gate to fly by goes where the HUD marker points (in this system), and stops at a still one.
    const marker=task.marker?.systemId===systemId?task.marker:null;
    const modelGoal=lead||gate||!marker?goal:{x:marker.x,y:marker.y,z:marker.z,hold:marker.entity&&marker.speed>MOVING?MOVING_HOLD:MARKER_HOLD};
    // A run for the gate: within JUMP_REACH of the gate a player presses jump and the gate autopilot takes the helm (fighting or not).
    if(gate&&!pilot.jump&&!pilot.gateStage&&Math.hypot(pilot.x-gate.x,pilot.y-gate.y,pilot.z-gate.z)<JUMP_REACH){
      setInput(world(),pilot.id,{seq:++seq});requestJump(world(),pilot.id,{destination:escape.travel.systemId});
    }
    // The gate autopilot owns the helm through a gate-hop jump: the bots are not stepped (combat-bot.mjs turns the ship itself, which
    // held the pilot off its staging heading at Luminous Reach until the node timed out).
    if(pilot.jump||pilot.gateStage){advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);keeper.audit(world(),pilot);observer?.tick(world(),DT);report.seconds=t;continue;}
    let cmd;
    // The human escort stays with its charge: it fights what comes within ESCORT_LEASH of the lead ward, and anything that has turned
    // on the pilot itself and is that close to the pilot (a player shoots back), and otherwise rejoins the ward, as a player must to be
    // within 800 m when the ward arrives.
    const close=(ship,point)=>Math.hypot(ship.x-point.x,ship.y-point.y,ship.z-point.z)<ESCORT_LEASH;
    // A human also turns onto any hostile within TURN_ON_RANGE of itself, one beside its path included, not only on those that fire on it.
    // On a run for the gate the same rule applies with no ward: it fights what closes on it and otherwise heads for the gate.
    const near=human&&(lead||gate)?live.filter(ship=>lead&&close(ship,lead)||ship.aggressor===pilot.id&&close(ship,pilot)||Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)<TURN_ON_RANGE):live;
    const friends=[...friendlyShips(world(),pilot),...(orders?hostiles.filter(ship=>botAlive(ship)&&!ship.inTransit&&(spared(ship)||standingDown(ship))):[])],aims=new Map(live.map(ship=>[ship.id,clearAim(pilot,ship,friends)]));
    // A board objective: once its target is disabled and nothing else still fights, the pilot closes to boarding range, slows and sends the marines (the guided approach of mission-flown-boarding.test.mjs).
    const prize=boardPrize(node,run(),region,live);
    if(prize){
      const gap=boardingDistance(pilot,prize),aim=steerToward(pilot,prize),closing=gap-110,brake=closing<Math.max(15,pilot.speed*1.5)||aim.angle>1;
      cmd={turn:aim.turn,look:aim.look,thrust:!brake&&aim.angle<.5?Math.min(.45,Math.max(.1,closing/500)):0,brake,fire:false};
      if(gap<=BOARDING_RADIUS&&pilot.speed<=BOARDING_SPEED&&prize.boardingState!=='boarding')boardPirate(world(),pilot,{action:'plunder',targetId:prize.id,attempt:(prize.boardingAttempts??0)+1});
    }else if(model?.fight){
      // The player model (pilot-model.mjs fight()) gets every live hostile and decides itself what it knows, what to fight and when to run;
      // it holds fire for a friend in the line only after its own reaction time (keeper.hold still counts the held ticks).
      decision=model.fight({pilot,world:world(),orders,hostiles:live.filter(ship=>!spared(ship)),wards:liveWards,goal:modelGoal,escape:!!escape,t,dt:DT,aimOf:ship=>aims.get(ship.id)??{target:ship,blocked:false},soft:spare,objective:ship=>objectiveGroups.has(ship.missionGroup)});
      cmd=keeper.hold(decision.cmd,decision.holding);
      // Diagnostic: who held the model's fire (seconds per blocking group).
      if(decision.holding&&decision.target){const blocker=lineOfFireClear(pilot,decision.target,friends).blocker,key=blocker?.missionGroup??String(blocker?.id??'none').split(':')[0];(report.heldBy??={})[key]=+(((report.heldBy[key]??0)+DT).toFixed(2));}
    }else if(human&&near.length){
      const nearest=[...near].sort((a,b)=>Math.hypot(a.x-pilot.x,a.y-pilot.y,a.z-pilot.z)-Math.hypot(b.x-pilot.x,b.y-pilot.y,b.z-pilot.z))[0];
      cmd=keeper.hold(human.step(pilot,aims.get(nearest.id)?.target??nearest,t,DT,{soft:softTargets}),aims.get(nearest.id)?.blocked);
      // A human takes a disable target down and then lets go of the trigger: once its shields and armour are gone and its hull is near the
      // disable line (DISABLE_HULL_FRACTION is 10 %), only a short burst more is fired, so the ship is not blown apart.
      if(softTargets(nearest)&&nearest.shield<=0&&nearest.armor<=0&&nearest.hull<=nearest.maxHull*.2)cmd={...cmd,fire:t%1<.1&&cmd.fire,kinetic:false};
    }else{cmd=formUp(pilot,goal,human?[]:live)??bot.step(pilot,{hostiles:human?[]:live.map(ship=>aims.get(ship.id).target),goal,hold:450,catchUp:lead?ESCORT_CATCH_UP:undefined,dt:DT,soft:softTargets});cmd=keeper.hold(cmd,aims.get(cmd.target)?.blocked);}
    if(process.env.COMBAT_TRACE&&Math.round(t*30)%Number(process.env.COMBAT_TRACE_STEP??150)===0)console.log(nodeId,t.toFixed(0),'cap',(pilot.capacitor??0).toFixed(0),'near',near.length,'thr',cmd.thrust,'turn',(cmd.turn??0).toFixed(2),'yaw',pilot.yaw.toFixed(2),'fire',!!cmd.fire,'shots',(world().shots??[]).filter(s=>s.ownerId===pilot.id).length,'od',!!cmd.overdrive,'mode',decision?.mode??'-','tgt',decision?.target?.id?.split(':').slice(-2).join(':')??'-','pilot',pilot.x|0,pilot.y|0,pilot.z|0,'hp',(pilot.hull|0)+'/'+(pilot.armor|0)+'/'+(pilot.shield|0),[...hostiles,...wards].map(s=>s.id.split(':').slice(-2).join(':')+' '+s.hull.toFixed(1)+'/'+(s.armor??0).toFixed(0)+'/'+(s.shield??0).toFixed(0)+(s.destroyed?'X':'')+(s.missionWardState?' '+s.missionWardState:'')+'@'+(Math.hypot(s.x-pilot.x,s.y-pilot.y,s.z-pilot.z)|0)).join(' | '));
    // A gate hop (wardGateHop): the ward holds at the gate until this pilot's jump commits, so the pilot requests the jump the HUD sets
    // (as flyPath does), then leaves the helm to the gate autopilot.
    const hopTo=combatLeaves(node).map(item=>wardGateHop(run().definitionSnapshot,nodeId,item)).find(Boolean);
    // A player lets go of the stick and presses jump.
    if(hopTo&&!pilot.jump&&!pilot.gateStage&&liveWards.some(ship=>ship.missionWardState==='gate'&&Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)<ESCORT_ARRIVAL_RANGE)){
      setInput(world(),pilot.id,{seq:++seq});requestJump(world(),pilot.id,{destination:hopTo});
    }
    if(!pilot.jump&&!pilot.gateStage)setInput(world(),pilot.id,{seq:++seq,...cmd});
    advanceMissionSystem(region,DT,definitions);
    tickRegion(region,DT);
    advanceBoarding(world());
    keeper.audit(world(),pilot);
    observer?.tick(world(),DT);
    report.seconds=t;
    if(pilot.hull<=0||pilot.trainingRecoverySeconds>0){report.lost='the pilot was destroyed';break;}
  }
  report.fraction=report.lost?0:health(pilot)/full(pilot);
  report.left=Math.round(100*report.fraction)+'%';
  report.watched=Object.fromEntries(watched);report.engaged=engaged;
  if(model?.stats)report.modelStats={...model.stats};// diagnostic: the player model's counters at the end of this node
  report.end={stage:run().stage,node:run().node,lastSeen:lastSeen.map(ship=>ship.missionGroup+':'+ship.hull.toFixed(0)+'/'+(ship.maxHull??'?')+(ship.destroyed?' X':'')+(ship.disabled?' disabled':'')+(ship.escaped?' escaped':'')+(ship.missionDeparted||ship.departed?' departed':'')+(ship.missionWardState?' '+ship.missionWardState:''))};
  for(const ward of plan(region,run(),node,systemId).wards)carried.add(ward.id);
  for(const id of met)carried.add(id);
  report.won=!report.lost&&nodeWon(run(),nodeId,node);
  if(charge)Object.assign(report,chargeReport(charge,chargeMark));
  log.push(report);
  return report;
}

const PATH_TICKS=6,PATH_RANGE=2500;
// True when `target` can be reached from `from` through success edges, choices and branches (used to steer a run toward one node).
function leadsTo(definition,from,target,seen=new Set()){
  if(from===target)return true;
  if(!definition.nodes[from]||seen.has(from))return false;
  seen.add(from);
  const node=definition.nodes[from];
  return [node.onSuccess,...(node.branches??[]).map(b=>b.next),...(node.choices??[]).map(c=>c.next)].filter(Boolean).some(next=>leadsTo(definition,next,target,seen));
}
// Where the objective marker sends the pilot: the same missionNavigationObjective the HUD and the journal use, resolved to a point in the
// pilot's own system. A different system is crossed by the jump gate (the pilot arrives 300 m inside it, as after a real jump).
// `view` reuses an active view already read this tick; `station:false` gives a marked ship's own position and speed (the player model flies to
// the ship itself) instead of the escort station above and behind it.
export function navigationPoint(region,pilot,run,definitions,{view=missionSystemView(region,pilot,definitions,{run:run(),raw:true}).active,station=true}={}){
  const target=view&&missionNavigationObjective(view);
  if(!target)return null;
  const world=region.get(target.systemId);if(!world)return null;
  const ship=target.entityId&&world.traffic.find(entry=>entry.id===target.entityId&&!entry.destroyed&&entry.hull>0);
  if(ship)return roundPlanet(region,pilot,station?{systemId:target.systemId,...(towStation(ship)??{x:ship.x,y:ship.y+80,z:ship.z-300}),entity:true}
    :{systemId:target.systemId,x:ship.x,y:ship.y,z:ship.z,entity:true,speed:Math.hypot(ship.vx??0,ship.vy??0,ship.vz??0)});
  const site=target.siteId&&world.sites.find(entry=>entry.id===target.siteId);
  if(site)return roundPlanet(region,pilot,{systemId:target.systemId,x:site.x,y:site.y,z:site.z,site:true});
  const at=view.position;
  if(!at&&world.gate&&target.systemId!==pilotSystemId(region,pilot))return {systemId:target.systemId,x:world.gate.x,y:world.gate.y,z:world.gate.z};
  return at?roundPlanet(region,pilot,{systemId:target.systemId,x:at[0],y:at[1],z:at[2]}):null;
}
// A player flies round a solid planet, not into it: when the straight line to the marker crosses the globe, the bot steers for the
// tangent waypoint (planetDetour, the rule NPC movers use through flyToward avoidPlanet), recomputed each time the marker is read.
function roundPlanet(region,pilot,point){
  const here=locate(region,pilot.id);
  const bodies=here?.systemId===point.systemId?worldBodies(here):null;
  if(!bodies||![pilot.x,pilot.y,pilot.z].every(Number.isFinite))return point;
  // A marker on the planet itself (a surface port) is flown to directly: the pilot descends to it rather than circling the globe.
  if(bodies.some(body=>Math.hypot(point.x-body.x,point.y-body.y,point.z-body.z)<body.radius+body.clearance+600))return point;
  const swing=planetDetour(pilot,point,160,bodies);
  return swing?{...point,...swing,detour:true}:point;
}
/**
 * The player model's task from the HUD (2026-12-12): the objective marker of missionNavigationObjective (a marked ship's own position) and
 * the enabled in-flight actions the mission panel offers now (an observation that has lit up because the pilot is inside its range and
 * speed limit). Nothing here knows objective types: a new one with a marker and a panel action is flown as it is.
 */
export function objectiveTask(region,pilot,run,definitions){
  const view=missionSystemView(region,pilot,definitions,{run:run(),raw:true}).active;
  return {marker:navigationPoint(region,pilot,run,definitions,{view,station:false}),press:(view?.actions??[]).filter(action=>action.enabled&&action.action==='interact')};
}
// The player model stops this close to a still marker (a wreck to observe, a point to reach), and keeps station on a moving one as the escort does.
const MARKER_HOLD=120,MOVING_HOLD=450,MOVING=5;
export const TASK_PATIENCE=60;

// A player's path through an escort node: the pilot starts where it was left (docked at the berth, or at the gate), undocks, and steers only
// toward the navigation target, firing on hostiles that come within PATH_RANGE. The experience tracker watches every tick.
function flyPath(region,pilot,run,systemId,previous,log,{definitions,path,model,charge=null}){
  const chargeMark=charge?.ledger.legs.length??0;
  const node=run().definitionSnapshot.nodes[run().node],nodeId=run().node,bot=createBot();
  const world=()=>locate(region,pilot.id);
  let seq=pilot.seq??0,jumps=0;
  // A same-system objective can hand off to an escort while the pilot is already flying.
  // Only a berth start, a system change or an explicit gate start needs staging.
  const continuing=previous&&world()?.systemId===systemId&&!pilot.docked&&!pilot.jump;
  if(!continuing){
    if(previous?.docked){
      place(region,pilot,previous.systemId,{portId:previous.portId});
      for(const interact of [true,false]){setInput(world(),pilot.id,{seq:++seq,interact});tickRegion(region,DT);}
    }else{
      const start=arrival(region,systemId,null);
      place(region,pilot,systemId,{position:[start.x,start.y,start.z]});pilot.speed=start.speed;
    }
  }
  const limit=(node.timeout??240)+20,report={nodeId,seconds:0,killedAt:null,path:true},keeper=lineKeeper(report);
  // Straight-line gap from the undocked pilot to the nearest ward in its own system (the join-time check allows the time to fly it).
  const wardsAtStart=plan(region,run(),node,systemId).wards.filter(ship=>locate(region,pilot.id)===region.get(run().groups[ship.missionGroup]?.systemId));
  report.wardGap=wardsAtStart.length?Math.min(...wardsAtStart.map(ship=>Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z))):null;
  let goal=null,doneRest=false,engaged=false;
  for(let t=0,n=0;t<limit;t+=DT,n++){
    if(run().stage!=='active'||run().node!==nodeId)break;
    if(n%PATH_TICKS===0){
      path.tracker.sample(region,PATH_TICKS*DT);
      goal=navigationPoint(region,pilot,run,definitions);
      if(goal&&goal.systemId!==locate(region,pilot.id)?.systemId){const gate=arrival(region,goal.systemId,null);place(region,pilot,goal.systemId,{position:[gate.x,gate.y,gate.z]});pilot.speed=gate.speed;jumps++;}
    }
    const {hostiles,wards}=plan(region,run(),node,systemId),here=hostiles.filter(ship=>botAlive(ship)&&locate(region,pilot.id)===region.get(run().groups[ship.missionGroup]?.systemId)),
      near=here.filter(ship=>!ship.killableBy&&Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)<PATH_RANGE);// only its named killer can hurt a killableBy ship
    if(near.length)engaged=true;else if(engaged&&report.killedAt===null)report.killedAt=t;
    if(!doneRest&&!here.length){doneRest=true;for(const leaf of leafObjectives(node.objective))if(!COMBAT.has(leaf.type))satisfyPlain(region,pilot,run(),leaf,charge);}
    const friends=friendlyShips(world(),pilot),aims=new Map(near.map(ship=>[ship.id,clearAim(pilot,ship,friends)]));
    let stepped,cmd;
    // The gate autopilot owns the helm: a bot turns the ship itself, so stepping one would hold the ship off its staging heading for good.
    if(pilot.jump||pilot.gateStage)cmd=null;
    else if(model&&near.length){
      const nearest=[...near].sort((a,b)=>Math.hypot(a.x-pilot.x,a.y-pilot.y,a.z-pilot.z)-Math.hypot(b.x-pilot.x,b.y-pilot.y,b.z-pilot.z))[0];
      cmd=keeper.hold(model.step(pilot,aims.get(nearest.id).target,t,DT),aims.get(nearest.id).blocked);
    }else{stepped=formUp(pilot,goal,near)??bot.step(pilot,{hostiles:near.map(ship=>aims.get(ship.id).target),goal,hold:450,catchUp:wards.length?ESCORT_CATCH_UP:undefined,dt:DT});cmd=keeper.hold(stepped,aims.get(stepped.target)?.blocked);}
    // A gate hop (owner 2026-11-29, derived by the engine: wardGateHop): the ward holds at the gate until this pilot's jump commits, so a pilot who
    // has brought it there requests the jump like the jump button does, then leaves the helm to the gate autopilot (steering would cancel it).
    const hopTo=combatLeaves(node).map(item=>wardGateHop(run().definitionSnapshot,nodeId,item)).find(Boolean);
    if(hopTo&&!pilot.jump&&!pilot.gateStage&&plan(region,run(),node,systemId).wards.some(ship=>ship.missionWardState==='gate'&&Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)<ESCORT_ARRIVAL_RANGE))requestJump(world(),pilot.id,{destination:hopTo});
    if(!pilot.jump&&!pilot.gateStage)setInput(world(),pilot.id,{seq:++seq,...cmd});
    advanceMissionSystem(region,DT,definitions);
    tickRegion(region,DT);
    keeper.audit(world(),pilot);
    report.seconds=t;
    if(pilot.hull<=0||pilot.trainingRecoverySeconds>0){report.lost='the pilot was destroyed';break;}
  }
  report.jumps=jumps;report.fraction=report.lost?0:health(pilot)/full(pilot);report.left=Math.round(100*report.fraction)+'%';
  report.won=!report.lost&&nodeWon(run(),nodeId,node);
  if(charge)Object.assign(report,chargeReport(charge,chargeMark));
  log.push(report);
  return report;
}

/**
 * Plays one mission with flown combat. Options: fromGate (every combat node starts at the jump gate), loadout (the pilot's ship), human
 * ({aimer, seed, assist}) to fly the fights with the human model instead of the bot, definitions (the catalog; default the sweep's),
 * path ({tracker, via}): every escort node is flown as a player would (see flyPath), starting from the port the pilot was left docked at,
 * with the experience tracker sampling it; `via` is a node id the choices are steered toward, `rank` rotates which choice is tried first.
 * Returns {flights, error, region, pilot, run}; each flight is {nodeId, seconds, killedAt, fraction, left, won, lost?, watched}.
 */
export function playFlown(definition,options={}){
  const result=playFlownRun(definition,options),flights=result.flights??[];
  return Object.assign(result,{friendlyHits:flights.reduce((sum,flight)=>sum+(flight.friendlyHits??0),0),holdFireSeconds:flights.reduce((sum,flight)=>sum+(flight.holdFireSeconds??0),0)});
}
// Measurement options (mission-measure.mjs): focus sets the region's measurement focus (regional.mjs focusSystems); stopAt ends the run
// at the entry of that flown node, before it is flown, and returns what the flight would start from ({stopped, previous, carried, ...}).
function playFlownRun(definition,{fromGate=false,loadout,human,definitions=sweepDefinitions,rank=0,level,path,pilot:modelOptions,focus=false,stopAt,chargeTravel=!!modelOptions}={}){
  // `pilot:{skill,seed,calibration}` flies the fights with the player model (pilot-model.mjs); with it absent nothing here changes.
  const seeded=human||modelOptions?rng((human?.seed??modelOptions.seed??1)*7919+29):null,realRandom=Math.random;
  if(seeded)Math.random=seeded;
  try{
    const region=newRegion(),{contact}=definition,world=region.get(contact.systemId);
    if(seeded)seedSimRandom(region,(human?.seed??modelOptions.seed??1)*7919+29);
    if(focus)region.measureFocus=true;
    // A measurement run seeds worlds made later too (hyperspace combat worlds): otherwise they draw from the process-wide default stream.
    if(seeded&&(focus||stopAt!==undefined))(region.worldHooks??=[]).push(seededWorldHook((human?.seed??modelOptions.seed??1)*7919+29));
    addFittedPilot(world,'ace','Ace',loadout);
    const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=100000;
    if(rank>0)(pilot.account.combatRecord??={}).kills=combatRanks[rank].kills;// a pilot of this combat rank (generated combat contracts scale with it)
    if(level!==undefined)pilot.account.contractLevel=level;// a pilot at this contract level (never below the rank floor)
    prepare(region,definition,pilot);
    if(path?.compact)(pilot.account.patrons??={}).compact=path.compact;// a pilot bound to this patron (branches that read the compact)
    const graph=()=>region.missionGraph,run=()=>graph().runs.at(-1),flights=[],carriedWards=new Set(),charge=chargeTravel?createCharge(definitions):null;
    const chargeFields=()=>charge?{chargedSeconds:charge.ledger.seconds,legs:charge.ledger.legs}:{};
    const fit=describePilotFit(pilot);
    const pilotModel=human&&createHumanPilot({aimer:AIMERS[human.aimer??HUMAN_AIMER],assist:human.assist!==false,random:seeded,mount:fit.primary,trigger:'fire'});
    const model=modelOptions?createPilotModel({...modelOptions,random:seeded}):null;
    place(region,pilot,contact.systemId,{portId:contact.portId});
    if(!missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:graph().worldRevision},definitions))return {error:'accept refused: '+graph().notice,flights};
    // Where the pilot is when the next node starts: the berth it accepted at, then each landing scene's berth and plain objective.
    const berthAt=(systemId,portId)=>{const s=region.get(systemId).sites.find(entry=>entry.id===portId);return s&&{systemId,portId,x:s.x,y:s.y,z:s.z,radius:0,docked:true};};
    let previous=berthAt(contact.systemId,contact.portId);
    for(let step=0;step<8000&&run().stage==='active';step++){
      const node=run().definitionSnapshot.nodes[run().node];
      if(node.objective.type==='choice'){
        const scene=sceneOf(run().definitionSnapshot,run().node);
        if(scene?.kind==='landing')previous=berthAt(scene.systemId,scene.portId)??previous;
        if(node.departureChoice&&!order(region,pilot,{action:'requestDeparture'},run()))return {error:'departure request refused at '+run().node+': '+graph().notice,flights,region,pilot,run};
        // A choice that can still reach success, and of those first one whose path still has a fight in it (so a fork that
        // leads to the only fight, such as a ferry flown out, is measured).
        // A capture for one node (stopAt) is steered toward it the same way, without `path` (which also changes how escorts are flown).
        const via=path?.via??stopAt;
        const options=node.choices.filter(choice=>reaches(run().definitionSnapshot,choice.next)&&(!via||leadsTo(run().definitionSnapshot,choice.next,via)||!node.choices.some(other=>leadsTo(run().definitionSnapshot,other.next,via))))
          .sort((a,b)=>fightAhead(run().definitionSnapshot,b.next)-fightAhead(run().definitionSnapshot,a.next));
        let taken=null;
        const ordered=options.length?options:node.choices,shift=(path?.rank??0)%ordered.length;
        for(const choice of shift?[...ordered.slice(shift),...ordered.slice(0,shift)]:ordered){
          for(let attempt=0;attempt<2&&!taken;attempt++){
            if(order(region,pilot,{action:'choose',choiceId:choice.id},run()))taken=choice;
            else if(attempt===0)dockAtPickup(region,pilot,run());
          }
          if(taken)break;
        }
        if(!taken)return {error:'no choice at '+run().node+': '+graph().notice,flights,region,pilot,run};
        continue;
      }
      if(flownNode(node)){
        const first=combatLeaves(node)[0],escape=escapeLeg(node),systemId=escape?.systemId??first?.systemId??run().groups[first?.group??node.lure?.groups[0]]?.systemId??node.enterOnArrival;
        const carried=carriedWards;
        if(stopAt!==undefined&&run().node===stopAt)return {stopped:true,flights,region,pilot,run,systemId,previous:fromGate&&!escape?null:previous,carried,definitions,model,...chargeFields()};
        // A run for the gate always starts where the pilot is: from the gate it would be no run at all.
        const report=path&&combatLeaves(node).some(item=>item.type==='escort')?flyPath(region,pilot,run,systemId,fromGate?null:previous,flights,{definitions,path,model,charge})
          :fly(region,pilot,run,systemId,fromGate&&!escape?null:previous,flights,{definitions,human:pilotModel,model,carried,charge});
        // The hunt leaves the pilot wherever it went, and the next step starts there.
        if(node.lure&&!report.lost)previous={systemId,x:pilot.x,y:pilot.y,z:pilot.z,radius:0};
        if(report.lost)return {error:report.lost+' at '+report.nodeId,flights,region,pilot,run,...chargeFields()};
        if(run().stage==='active'&&run().node===report.nodeId)return {error:'node '+report.nodeId+' still active after '+report.seconds.toFixed(0)+' s of flying',flights,region,pilot,run};
        continue;
      }
      if(node.enterOnArrival&&run().clockStart===undefined&&node.objective.type!=='dock'){
        const gate=arrival(region,node.enterOnArrival,previous);
        if(chargeLeg(region,pilot,run(),{systemId:node.enterOnArrival,x:gate.x,y:gate.y,z:gate.z},charge,'gate arrival at '+run().node)){
          place(region,pilot,node.enterOnArrival,{position:[gate.x,gate.y,gate.z]});
          advanceMissionSystem(region,DT,definitions);
        }
      }
      const outcome=satisfyPlain(region,pilot,run(),node.objective,charge);
      if(outcome)previous=outcome;
      advanceMissionSystem(region,node.objective.type==='wait'||node.objective.type==='scan'?1:.5,definitions);
    }
    // A trip that outlasted its node's timeout failed the node on the mission clock: report it by name instead of letting the run pass on.
    const stalled=charge?.ledger.timedOut;
    return {flights,region,pilot,run,model,...chargeFields(),error:stalled?stalled:run().stage==='active'?'still active at '+run().node:undefined};
  }finally{if(seeded)Math.random=realRandom;}
}

// Trip time for the legs the harness places instead of flying (owner 2026-12-12): the mission clock advances by what the leg would take, so
// node timeouts, clockFrom and the experience measures see the trip, but nothing is simulated (the same way a wait is fast-forwarded).
// seconds = straight-line metres / the ship's own speed limit, plus DOCK_ALLOWANCE when the leg ends in a berth, plus JUMP_ALLOWANCE per
// system change. A system change is one jump however many hops lie between (the gate route is not planned here); its metres are the
// distance to the leaving system's gate plus the distance from the arrival gate to the destination.
const DOCK_ALLOWANCE=30;// s: approach, clearance and docking at a berth (the sim has no docking duration constant)
export const JUMP_ALLOWANCE=gateChargeSeconds+vortexSeconds;// s: gate charge and vortex transit per jump
const MAX_LEG_SECONDS=1800,FALLBACK_SPEED=200;
export const createCharge=definitions=>({definitions,ledger:{seconds:0,legs:[],timedOut:null}});
export const chargeReport=(charge,mark)=>{const legs=charge.ledger.legs.slice(mark);return {chargedSeconds:+legs.reduce((sum,leg)=>sum+leg.seconds,0).toFixed(3),legs};};
const cruiseSpeed=pilot=>{const speed=pilot.speedLimit||describePilotFit(pilot)?.drive?.driveSupportedSpeedMps;return Number.isFinite(speed)&&speed>0?speed:FALLBACK_SPEED;};
// Advances the mission clock by the trip from the pilot's position to `to` ({systemId,x,y,z,docked}). Returns false when the node ended
// during the trip (its timeout ran out): the pilot is then not placed, and the ledger names the node.
export function chargeLeg(region,pilot,run,to,charge,label){
  if(!charge)return true;
  const from=locate(region,pilot.id),fromSystem=from?.systemId,nodeId=run.node;
  let metres,jumps=0;
  if(fromSystem===to.systemId)metres=Math.hypot(to.x-pilot.x,to.y-pilot.y,to.z-pilot.z);
  else{
    const out=from?.gate,gate=arrival(region,to.systemId,null);
    metres=(out?Math.hypot(out.x-pilot.x,out.y-pilot.y,out.z-pilot.z):0)+Math.hypot(to.x-gate.x,to.y-gate.y,to.z-gate.z);jumps=1;
  }
  const berthing=to.docked&&!(pilot.docked&&pilot.portId===to.portId&&!jumps);// already in this berth: nothing to dock
  const seconds=Math.min(MAX_LEG_SECONDS,metres/cruiseSpeed(pilot)+(berthing?DOCK_ALLOWANCE:0)+jumps*JUMP_ALLOWANCE);
  if(!Number.isFinite(seconds)||seconds<=0)return true;
  charge.ledger.legs.push({from:(fromSystem??'?')+(pilot.docked?':'+pilot.portId:''),to:to.systemId+(to.docked?':berth':''),label,metres:Math.round(metres),seconds:+seconds.toFixed(3)});
  charge.ledger.seconds=+(charge.ledger.seconds+seconds).toFixed(3);
  for(let left=seconds;left>0;left-=1){
    advanceMissionSystem(region,Math.min(1,left),charge.definitions);
    if(run.stage!=='active'||run.node!==nodeId){
      // The node ended during the trip: by failing (its timeout ran out before the pilot arrived), or by succeeding (the objective was already met).
      const ended=run.history?.findLast(event=>event.node===nodeId&&event.completed);
      if(run.stage==='failure'||ended?.completed.outcome==='failure')charge.ledger.timedOut??=label+' ('+seconds.toFixed(0)+' s of trip) outlasted the timeout of node '+nodeId;
      return false;
    }
  }
  return true;
}

// Non-combat objectives. Only positions are set, so the pilot ends where a player would be when the next node starts.
export function satisfyPlain(region,pilot,run,objective,charge=null){
  switch(objective.type){
    case 'all':{let last=null;for(const child of objective.objectives)last=satisfyPlain(region,pilot,run,child,charge)??last;return last;}
    case 'any':return satisfyPlain(region,pilot,run,objective.objectives[0],charge);
    case 'wait':
      if(!objective.position)return;
      // A position hold charges the same journey as travel, then the clock runs in-zone.
    case 'travel':{
      if(!chargeLeg(region,pilot,run,{systemId:objective.systemId,x:objective.position[0],y:objective.position[1],z:objective.position[2]},charge,'travel '+objective.systemId))return null;
      place(region,pilot,objective.systemId,{position:objective.position});
      return {systemId:objective.systemId,x:objective.position[0],y:objective.position[1],z:objective.position[2],radius:objective.radius};}
    case 'dock':case 'deliver':case 'smuggle':{
      if(objective.type!=='dock'){const lot=run.cargo[objective.cargo];if(!(lot&&lot.carrier===missionPilotKey(pilot)))return null;}
      if(!objective.portId){// a smuggle run that ends in open space
        const [x,y,z]=openEndPosition(region,run,objective,pilot),end={systemId:objective.systemId,x,y,z};
        if(!chargeLeg(region,pilot,run,end,charge,'smuggle '+objective.systemId))return null;
        place(region,pilot,objective.systemId,{position:[x,y,z]});return {...end,radius:objective.radius};
      }
      const site=region.get(objective.systemId).sites.find(entry=>entry.id===objective.portId);
      if(!chargeLeg(region,pilot,run,{systemId:objective.systemId,portId:objective.portId,x:site.x,y:site.y,z:site.z,docked:true},charge,objective.type+' '+objective.portId))return null;
      place(region,pilot,objective.systemId,{portId:objective.portId});
      return {systemId:objective.systemId,portId:objective.portId,x:site.x,y:site.y,z:site.z,radius:0,docked:true};
    }
    case 'supply':{
      const account=pilot.account;
      if(objective.commodityId==='ore')account.ore=Math.max(account.ore??0,objective.quantity);
      else if(objective.commodityId==='pressure-seals')account.crates=Math.max(account.crates??0,objective.quantity);
      else(account.commodityCargo??={})[objective.commodityId]=Math.max(account.commodityCargo[objective.commodityId]??0,objective.quantity);
      const berth=region.get(objective.systemId).sites.find(entry=>entry.id===objective.portId);
      if(!chargeLeg(region,pilot,run,{systemId:objective.systemId,portId:objective.portId,x:berth.x,y:berth.y,z:berth.z,docked:true},charge,'supply '+objective.portId))return null;
      place(region,pilot,objective.systemId,{portId:objective.portId});return null;
    }
    case 'scan':{
      const ship=objective.group&&findMissionEntities(region,run,objective.group)[0];
      const at=objective.position??(ship&&[ship.x,ship.y,ship.z]);
      if(at&&chargeLeg(region,pilot,run,{systemId:objective.systemId,x:at[0],y:at[1],z:at[2]},charge,'scan '+(objective.group??'position'))){place(region,pilot,objective.systemId,{position:at});if(!run.interacting)order(region,pilot,{action:'interact'},run);}
      return null;
    }
    default:return null;
  }
}

const median=values=>{if(!values.length)return null;const sorted=[...values].sort((a,b)=>a-b),mid=sorted.length>>1;return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;};
/**
 * Difficulty of every flown fight of one mission in one ship: `seeds` human-model runs from the staging point (or the gate). Returns one
 * row per combat node: {nodeId, runs, fought (a hostile was ever live: false for a node that is no fight, such as boarding a drifting derelict, which no band applies to), win (fraction of runs whose node was won), left (median fraction left over wins), ttk (median
 * seconds to the last kill over wins that killed everything)}.
 */
export function measureDifficulty(definition,{loadout=STARTER_LOADOUT,seeds=20,fromGate=false,aimer=HUMAN_AIMER,assist=true,definitions,rank=0,focus=false,pilot=null}={}){
  // `pilot:{skill}` flies the player model (pilot-model.mjs), which also marks targets and answers the bars a player sees; without it the older aimer flies.
  const rows=new Map(),results=[];
  for(let seed=1;seed<=seeds;seed++){
    results.push(playFlown(definition,{fromGate,loadout,...(pilot?{pilot:{...pilot,seed}}:{human:{aimer,seed,assist}}),definitions,rank,...(focus&&{focus})}));
  }
  const nodes=Object.entries(definition.nodes).filter(([,node])=>flownNode(node)).map(([id])=>id);
  const flown=new Set(results.flatMap(result=>result.flights.map(flight=>flight.nodeId)));
  for(const result of results){
    for(const nodeId of nodes){
      // A node no seed ever flew is on a branch nobody took (not a fight at all); a node cut off by an earlier loss counts as a loss.
      if(!flown.has(nodeId))continue;
      const row=rows.get(nodeId)??rows.set(nodeId,{nodeId,runs:0,wins:0,left:[],ttk:[],fought:false}).get(nodeId);
      const flight=result.flights.find(entry=>entry.nodeId===nodeId);
      // A node on a branch this run did not take (the run ended without error) is not a fight of this run.
      if(!flight&&!result.error)continue;
      row.runs++;if(flight?.engaged)row.fought=true;
      if(flight?.won){row.wins++;row.left.push(flight.fraction);if(flight.killedAt!==null)row.ttk.push(flight.killedAt);}
    }
  }
  return [...rows.values()].filter(row=>row.runs>0).map(row=>({nodeId:row.nodeId,runs:row.runs,win:row.wins/row.runs,left:median(row.left),ttk:median(row.ttk),fought:row.fought}));
}
// The problems of one measured row against a chapter band (an empty list when the fight is in band).
export function bandProblems(row,band){
  const problems=[];
  if(row.win<band.win[0]||row.win>band.win[1])problems.push('win '+pct(row.win)+' outside '+pct(band.win[0])+'-'+pct(band.win[1]));
  if(row.left===null||row.left<band.left[0]||row.left>band.left[1])problems.push('hull left '+pct(row.left)+' outside '+pct(band.left[0])+'-'+pct(band.left[1]));
  if(row.ttk!==null&&row.ttk>=band.ttk)problems.push('time to kill '+row.ttk.toFixed(0)+' s not under '+band.ttk+' s');
  return problems;
}
export const pct=value=>value===null||value===undefined?'n/a':Math.round(value*100)+'%';
// The node flight itself, for mission-measure.mjs (measureNode flies one node from a captured start).
export {fly as flyNode,median};
// A world hook that gives each world registered later (regional.mjs registerWorld) its own stream of this seed (measurement paths only).
const seedHooks=new WeakSet();
export function seededWorldHook(seed){const hook=world=>{seedSimRandom(world,seed);};seedHooks.add(hook);return hook;}
export const isSeededWorldHook=hook=>seedHooks.has(hook);
