import {neighbors} from './galaxy-sortie.mjs';
import {createWorld} from './flight.mjs';
import {routePace} from './route-pace.mjs';
import {holdingRadius} from './gate-lane.mjs';
import {gateExitDistance} from './jump-timing.mjs';
import {gateDir,gatePoint as framePoint} from './gate-frame.mjs';
import {encounterPositionClear,encounterSegmentDistance,encounterSites,resolveEncounterSite} from './encounter-locations.mjs';
import {systemBodies,systemStar} from './system-bodies.mjs';
import {detourLength} from './planet-flight.mjs';
import {stationBodies} from './station-bodies.mjs';
import {hullBound} from './compound-sweep.mjs';
import {seedPick,seedRoll} from './seed-roll.mjs';

// Multi-system routes for missions (owner request 2026-11-27: an escort goes at least one jump). One general capability, no per-mission
// code: `escortAcrossGates` turns a list of systems into a chain of ordinary escort nodes joined by the existing `transit` effect.
// Node k is "escort the group to this system's gate"; when it is done the next node moves the group through the gate (transit) and the
// pilot has to jump too.
//
// Station stop (owner 2026-12-19: "otherwise why leave hyperspace at all?"): in a system on the way the group flies from the gate to the station,
// waits there a moment and flies back to the gate. It is a `stop` on the node's route (ward-report.mjs), so the leg stays one node with one time limit.
//
// Gate crossing (owner 2026-11-29: "when I jump we go through together"): nothing here opts in. The engine derives a gate hop from any escort
// node that a `transit` effect follows (mission-scenarios.mjs wardGateHop): the freighter holds at its gate stop; when a pilot's jump toward
// the next system commits, it runs into the gate on the pilot's clock, both show the vortex (ward-gate.mjs), and the next node's `transit`
// brings it out beside the pilot. A pilot who jumps without the freighter, or cannot jump, hits the leg's timeout, which fails the contract.
export const GATE_STANDOFF=260;// the freighter holds this far short of the gate (+z is outward, the gate is the outermost site)
export const GATE_ARRIVAL=700;// a ship that jumped in appears this far inside the arrival gate
export const STATION_STOP=15;// seconds the group waits at the station of a system on the way
export const BERTH_LIMIT=300,BERTH_LIMIT_MORE=90;// seconds a lone freighter waits for a berth while raiders are about, and what each further one adds
export const JUMP_GRACE=150;// seconds a pilot has to follow the freighter through the gate
const gates=new Map(),gateFacings=new Map(),worlds=new Map();
export function missionWorld(systemId){
  if(!worlds.has(systemId))worlds.set(systemId,createWorld(systemId));
  return worlds.get(systemId);
}
// The caller's definition pins resolved coordinates. Running missions retain their saved XYZ.
export function missionEncounter(systemId,siteIds,options={}){
  const world=missionWorld(systemId),sites=encounterSites(world);
  for(const id of siteIds){
    const site=sites.find(row=>row.id===id);
    if(!site)continue;
    try{return resolveEncounterSite(site,{...options,world});}
    catch(error){if(siteIds.length===1)throw error;}
  }
  return null;
}
export function gatePoint(systemId){
  if(!gates.has(systemId)){const gate=missionWorld(systemId).gate;gates.set(systemId,[gate.x,gate.y,gate.z]);gateFacings.set(systemId,gate);}
  return gates.get(systemId);
}
// A point in the gate's own frame: `across` to the right of its axis, `along` it (negative is the inner side).
const atGate=(systemId,across,along)=>{gatePoint(systemId);const p=framePoint(gateFacings.get(systemId),across,0,along);return [p.x,p.y,p.z];};
// The ward waits on the gate's holding ring (gate-lane.mjs), beside the approach lane, never in the throat.
// Ambush staging (owner 2026-11-29: raiders appeared ~200 m from the ward after a gate arrival, then 4.3 km was too far). Hostiles bound to a ward
// start this far from the arrival point, inward and to one side, awake from the first tick (`awake` on the spawn), so they head for the ward at once.
// Starting distance gives an escort time to see an ambush unfold. Closing and firing time depend on the attacker’s fit, its approach and the ward’s movement.
export const AMBUSH_RANGE=7500;
const AMBUSH_TURNS=[0,.5,-.5,1,-1,1.6,-1.6,2.4,-2.4];// radians off that direction, tried in this order when something is in the way
const AMBUSH_DIRECTION=[.3,.08,-.95];// unit-ish, in the gate's frame: inward (the gate is the outermost site), a little to the side and above
// With a system the direction runs in that system's gate frame (inward is down its axis); without one, the legacy +z frame.
export const ambushPoint=(arrival,systemId)=>{
  const n=Math.hypot(...AMBUSH_DIRECTION),[lx,ly,lz]=AMBUSH_DIRECTION.map(v=>v/n*AMBUSH_RANGE);
  if(!systemId)return [arrival[0]+lx,arrival[1]+ly,arrival[2]+lz];
  gatePoint(systemId);
  const d=gateDir(gateFacings.get(systemId),lx,ly,lz);
  return [arrival[0]+d.x,arrival[1]+d.y,arrival[2]+d.z];
};
// The same for a wave that comes for a ward already standing somewhere (`at`): it turns round the ward until the place is clear.
export function waveAmbushPoint(at,systemId){
  const [x,y,z]=ambushPoint(at,systemId).map((v,i)=>v-at[i]),world=missionWorld(systemId);
  const points=AMBUSH_TURNS.map(turn=>[at[0]+x*Math.cos(turn)+z*Math.sin(turn),at[1]+y,at[2]+z*Math.cos(turn)-x*Math.sin(turn)]);
  return points.find(point=>encounterPositionClear(world,point,100))??points[0];
}
// One landmark resolver for mission points (owner 2026-12-05: no absolute coordinates near a gate; points follow the landmark they are about).
//   landmarkPoint(systemId, landmark, {along, across, up})  ->  [x, y, z]
// landmark 'gate': the gate frame; along runs down its axis (negative on the inner side, where ships queue and arrive), across to its right.
// landmark 'planet': the primary body; along runs from its surface toward the system centre (negative is outward), in the gate's turn.
// landmark a port id (or 'port' for the first port): the station, offsets in the gate's turn so along runs on the station-to-gate lane.
// `legacy:true` resolves in the layout before gates were turned (same offsets, the old +z gate), for the old-versus-new check.
export function landmarkPoint(systemId,landmark,{along=0,across=0,up=0,legacy=false}={}){
  const world=legacy?createWorld(systemId,{legacyGate:true}):missionWorld(systemId),gate=world.gate;
  if(landmark==='gate'){const p=framePoint(gate,across,up,along);return [Math.round(p.x),Math.round(p.y),Math.round(p.z)];}
  let base;
  const ports=world.sites.filter(site=>site.kind==='port'),port=landmark==='port'?ports[0]:ports.find(site=>site.id===landmark);
  // A body id ('mars', 'luna') that names no port resolves like 'planet' on that body: along runs from its surface toward the system centre.
  const named=landmark!=='planet'&&!port&&systemBodies(systemId).find(body=>body.id===landmark);
  if(landmark==='planet'||named){
    const body=named||systemBodies(systemId)[0];
    if(!body)throw new Error('No planet in '+systemId);
    const reach=Math.hypot(body.x,body.y,body.z)||1;
    base={x:body.x*(1-body.radius/reach),y:body.y*(1-body.radius/reach),z:body.z*(1-body.radius/reach)};
    const toward=Math.hypot(base.x,base.y,base.z)||1;// along: toward the centre
    const d=gateDir(gate,across,up,0);
    return [Math.round(base.x-base.x/toward*along+d.x),Math.round(base.y-base.y/toward*along+d.y),Math.round(base.z-base.z/toward*along+d.z)];
  }
  if(!port)throw new Error('No landmark '+landmark+' in '+systemId);
  const d=gateDir(gate,across,up,along);
  return [Math.round(port.x+d.x),Math.round(port.y+d.y),Math.round(port.z+d.z)];
}

// A place over the night side of a body: `altitude` metres above ground that lies `angle` degrees round from the point right under the sun
// (over 90 is night), on the side nearest to `from` ([x,y,z]), so the straight way there from `from` is the shortest there is.
export function nightSidePoint(systemId,bodyId,{from,altitude,angle=115}){
  const body=systemBodies(systemId).find(row=>row.id===bodyId),centre=[body.x,body.y,body.z],unit=v=>v.map(x=>x/Math.hypot(...v)),dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
  const sun=unit(systemStar(systemId).direction),out=from.map((x,i)=>x-centre[i]),side=unit(out.map((x,i)=>x-dot(out,sun)*sun[i])),turn=angle*Math.PI/180;
  return centre.map((x,i)=>Math.round(x+(body.radius+altitude)*(Math.cos(turn)*sun[i]+Math.sin(turn)*side[i])));
}

export const gateStop=systemId=>atGate(systemId,holdingRadius,-GATE_STANDOFF);
export const gateArrival=systemId=>atGate(systemId,0,-GATE_ARRIVAL);
// Where a ward that went through the gate with the pilot settles after the vortex (ward-gate.mjs): the exit distance inside the gate. The
// ambush is staged from here (it used to be staged from gateArrival, the old teleport point 255 m further in).
export const gateEmergence=systemId=>atGate(systemId,0,-gateExitDistance);

// Shortest gate path (inclusive of both ends), never through a system in `avoid`. Null when none.
export function jumpPath(from,to,{avoid=new Set()}={}){
  if(from===to)return [from];
  const back=new Map([[from,null]]),queue=[from];
  for(let at=0;at<queue.length;at++){
    for(const next of neighbors[queue[at]]??[]){
      if(back.has(next)||avoid.has(next))continue;
      back.set(next,queue[at]);
      if(next===to){const path=[to];while(back.get(path[0])!==null)path.unshift(back.get(path[0]));return path;}
      queue.push(next);
    }
  }
  return null;
}
// Systems reachable by exactly `jumps` gates along shortest paths: Map of system id to path.
/** Every system in reach of `from`: how many gate jumps away (depth) and the system before it on the way (back). */
export function jumpTree(from,{limit=Infinity,avoid=new Set()}={}){
  const depth=new Map([[from,0]]),back=new Map([[from,null]]),queue=[from];
  for(let at=0;at<queue.length;at++){
    const here=queue[at];
    if(depth.get(here)>=limit)continue;
    for(const next of neighbors[here]??[]){
      if(depth.has(next)||avoid.has(next))continue;
      depth.set(next,depth.get(here)+1);back.set(next,here);queue.push(next);
    }
  }
  return {depth,back};
}
export function systemsAtJumps(from,jumps,{avoid}={}){
  const {depth,back}=jumpTree(from,{limit:jumps,avoid}),out=new Map();
  for(const [id,d] of depth)if(d===jumps){const path=[id];while(back.get(path[0])!==null)path.unshift(back.get(path[0]));out.set(id,path);}
  return out;
}

const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
// Metres between two points in one system, going round any body in the way.
const asPoint=([x,y,z])=>({x,y,z});
export const flightDistance=(systemId,a,b)=>detourLength(asPoint(a),asPoint(b),systemBodies(systemId));
// A seeded place beside the system's first orbital station, clear of everything, with no planet and not the station itself on the straight way
// to any point of `ways`. `near` and `spread` are its distance from the berth, `room` what each way keeps from the berth. `offLane` also keeps it
// that far from the departure lane, and the ways clear of the station's hull. Null when the system has no such station or no such place.
export function portSidePoint(systemId,seed,ways,{near=1300,spread=900,room=700,offLane=0}={}){
  const world=missionWorld(systemId),dock=world.sites.find(site=>site.kind==='port'&&!site.surface);
  if(!dock)return null;
  const hull=offLane?stationBodies(world).find(body=>body.id===dock.id):null,bound=hull?hullBound(hull.boxes)+150:0;
  const [dx,dy,dz]=dock.departure??[0,0,1],lane=1400/(Math.hypot(dx,dy,dz)||1),laneEnd=[dock.x+dx*lane,dock.y+dy*lane,dock.z+dz*lane];
  for(let n=0;n<48;n++){
    const turn=seedRoll(seed+':turn:'+n)*Math.PI*2,reach=near+spread*seedRoll(seed+':reach:'+n);
    const at=[dock.x+Math.cos(turn)*reach,dock.y+200*(seedRoll(seed+':up:'+n)*2-1),dock.z+Math.sin(turn)*reach].map(Math.round);
    if(!encounterPositionClear(world,at,450)||offLane&&encounterSegmentDistance(at,dock,laneEnd)<offLane)continue;
    if(ways.every(end=>encounterSegmentDistance(dock,at,end)>=room&&flightDistance(systemId,at,end)<dist(at,end)+1&&(!hull||encounterSegmentDistance(hull,at,end)>=bound)))return at;
  }
  return null;
}
// Why a freighter calls at a station on its way. The ship says it when it has stopped.
const stopReasons=['Customs have to check our seals here. Then we leave.','We have mail for this station. They are taking it off now.',
  'We are taking on water here. The tanks fill quickly.','A passenger is coming aboard here. We leave when the hatch is shut.'];
/** The stop a group makes in a system on its way from gate to gate: a ward route's `stop`. Null when the system has no usable station. */
export function stationStop(systemId,seed){
  const position=portSidePoint(systemId,systemId+':stop',[gateArrival(systemId),gateStop(systemId)],{near:800,spread:250,room:600,offLane:500});
  if(!position)return null;
  // A site name carries a role after a middle dot ("Vesari Customs House · Civil registry"); the place is enough here.
  const name=missionWorld(systemId).sites.find(site=>site.kind==='port'&&!site.surface).name.split(' · ')[0];
  return {position,seconds:STATION_STOP,name,hail:seedPick(stopReasons,seed+':'+systemId+':stop')};
}
// Where a group ends its trip: beside the last system's station, on the far side from the gate, so the last leg is a real flight. It is well outside
// the station's safe zone, where no shot counts, and outside its hull's shadow. Null when the system has no such place.
const rendezvous=new Map();
export function rendezvousPoint(systemId){
  if(!rendezvous.has(systemId)){
    const from=gateArrival(systemId),points=Array.from({length:8},(_,n)=>portSidePoint(systemId,systemId+':rendezvous:'+n,[from],{near:1800,spread:900,offLane:500})).filter(Boolean);
    rendezvous.set(systemId,points.sort((a,b)=>dist(from,b)-dist(from,a))[0]??null);
  }
  return rendezvous.get(systemId);
}
// The port keeps its berths shut while raiders are about, so a group waits at the rendezvous: a `stop` at the end of its route that lasts until the
// raiders (`threat`, their groups) have come and are beaten, so nobody is carried home by the clock. The limit is for a raider that cannot be found; left
// alone, the raiders finish `ships` freighters well inside it.
export function berthWait(threat,destination,ships=1){
  return {position:destination,seconds:BERTH_LIMIT+BERTH_LIMIT_MORE*(ships-1),name:'the rendezvous',hail:'We are at the rendezvous, but the port opens no berth while raiders are about. Please keep them off us.',threat};
}
// options: group, ship {hullId,name,role} or several `ships` (lead first), path [system ids, length >= 2], start [x,y,z] in the first system, destination [x,y,z] in the
// last, speed (authored m/s before the ship speed scale; leave it out and the group flies at its slowest hull's own speed), ambush(index,{arrival,destination}) -> extra enter effects for system
// `index` (index 0 is the start system), waves(index,same) -> what comes later on that leg: rows {after (s into the leg), effects, hail}, title/text per leg are generated, hails (first node), onSuccess (node id after the last leg), onFailure,
// radius, joinSeconds (what the pilot needs to fly to the group at the start). Returns {start,nodes,stops,pace,waitSeconds,fights}; nodes are `${prefix}0` .. `${prefix}N`, stops the point of each station stop by system id, pace the
// group's m/s, waitSeconds what it stands still on the way, fights how many waves of raiders come for it.
export function escortAcrossGates({prefix='leg',group,ship,ships=[ship],path,start,destination,speed,ambush=()=>[],waves=()=>[],hails,onSuccess='success',onFailure='failure',radius=200,joinSeconds=0,systemName=id=>id}){
  if(!Array.isArray(path)||path.length<2)throw Error('An escort across gates needs at least two systems.');
  for(let i=1;i<path.length;i++)if(!neighbors[path[i-1]]?.includes(path[i]))throw Error('Escort route '+path[i-1]+' to '+path[i]+' is not a gate link.');
  const pace=routePace({speed},ships),nodes={},stops={},finalName=systemName(path.at(-1)),last=path.length-1,many=ships.length>1,freighter=many?'freighters':'freighter',fmt=seconds=>Math.round(seconds/60);
  let waitSeconds=0,fights=0;
  const onWard=effect=>effect.type==='spawn'&&effect.hostile&&effect.attackGroup===group,rouse=effect=>onWard(effect)?{awake:true,...effect}:effect;
  for(let i=0;i<=last;i++){
    const systemId=path[i],from=i===0?start:gateArrival(systemId),goal=i<last?gateStop(systemId):destination;
    const place={arrival:from,destination:goal,systemId,ambushAt:ambushPoint(i===0?from:gateEmergence(systemId),systemId)};
    const extra=ambush(i,place).map(rouse),later=waves(i,place).map(({after,effects,hail},n)=>({id:'wave-'+(n+1),after,trigger:{kind:'elapsed'},effects:effects.map(rouse),...(hail&&{hail})}));
    const raiders=[...extra,...later.flatMap(event=>event.effects)].filter(onWard).map(effect=>effect.group);
    fights+=raiders.length;
    const stop=i===last?raiders.length?berthWait(raiders,goal,ships.length):null:i>0?stationStop(systemId,ships[0].name):null;
    const route={destination:goal,...(speed!==undefined&&{speed}),...(stop&&{stop})};
    if(stop&&i<last)stops[systemId]=stop.position;
    if(i<last)waitSeconds+=stop?.seconds??0;// the wait for a berth is the fight itself
    const flight=(stop?dist(from,stop.position)+dist(stop.position,goal):dist(from,goal))/pace,timeout=Math.ceil((i===0?90+joinSeconds:JUMP_GRACE)+(i<last?30:0)+(stop?.seconds??0)+flight*1.6);// +30 s: the pilot stages and charges the jump
    const enter=i===0?[{type:'spawn',group,systemId,position:start,ships,route,formation:'convoy',hostile:false}]:[{type:'transit',group,systemId,position:from,route}];
    enter.push(...extra);
    const next=i<last?prefix+(i+1):onSuccess;
    // The title names where the whole trip ends, so a system on the way is never taken for the destination; the text names only the next jump.
    const jump=i===last-1?'jump':'jump to '+systemName(path[i+1]),way=stop?'to '+stop.name+' and back to the gate':'to the gate';
    nodes[prefix+i]={title:'Escort to '+finalName+' · leg '+(i+1)+' of '+path.length,
      text:i<last?'Stay with the '+freighter+' '+way+'. When '+(many?'they are all':'it is')+' at the gate, '+jump+'. '+(many?'They go':'It goes')+' with you.':stop?'Stay with the '+freighter+' to the rendezvous and beat the raiders. The port opens no berth while they are about.':'Stay close until the '+freighter+(many?' reach':' reaches')+' the rendezvous.',
      alert:i<last?'Keep '+(many?'at least one freighter':'the freighter')+' alive. '+(many?'They wait':'It waits')+' at the gate until you jump. About '+fmt(timeout)+' minutes for this leg, or the contract fails.':'Keep '+(many?'at least one freighter':'the freighter')+' alive until it reaches the rendezvous. About '+fmt(timeout)+' minutes for this leg, or the contract fails.',
      ...(i===0&&hails&&{hails}),enter,...(later.length&&{events:later}),
      // A non-final leg waits for the pilot's jump (ward-gate.mjs): the freighter holds at the gate and goes through with the pilot.
      objective:{type:'escort',group,systemId,destination:goal,radius,minSurvivors:1},timeout,onFailure,onSuccess:next};
  }
  return {start:prefix+'0',nodes,stops,pace,waitSeconds,fights};
}
