import {systemBodies} from './system-bodies.mjs';
import {steeringBodies} from './broken-planet.mjs';
import {gateLayoutHalfLength} from './jump-timing.mjs';
import {gatePoint} from './gate-frame.mjs';
import {approachDepth,throatRadius,throatTail} from './gate-lane.mjs';
import {nearbyAsteroids,SYSTEM_RADIUS} from './outer-asteroids.mjs';
import {leafObjectives} from './mission-detection.mjs';
import {missionEdges} from './mission-edges.mjs';
import {sceneOf} from './mission-offers.mjs';
import {worldRegions} from './world-region.mjs';
import {seedRoll} from './seed-roll.mjs';

// Site IDs are local to a system. Locations are derived from its actual port and gate,
// not a station origin or a presumed gate distance. The planet is physical in every
// normal flight world (planet-flight.mjs).
export function encounterSites(world){
  const port=world.sites?.find(s=>s.kind==='port'&&!s.surface) ?? world.sites?.find(s=>s.kind==='port');
  if(!world.gate)return [];
  const common={systemId:world.systemId,portId:port?.id,clearance:100};
  return [
    // Lane sites hang off a station. A surface-only field (Coriana) sits on the planet, so only the far side is offered.
    ...(port&&!port.surface?[
      {...common,id:'lane-shoulder',name:'Lane shoulder',types:['lane-shoulder'],anchor:'lane'},
      {...common,id:'off-lane',name:'Off-lane rendezvous',types:['off-lane'],anchor:'off-lane'},
      {...common,id:'gate-approach',name:'Gate approach',types:['gate-approach'],anchor:'gate-approach'},
      {...common,id:'asteroid-field',name:'Asteroid field',types:['asteroid-field'],anchor:'asteroid-field'},
      {...common,id:'deep-space',name:'Deep space',types:['deep-space'],anchor:'deep-space'},
      ...(moonOf(world.systemId)?[{...common,id:'moon',name:'Orbit of '+moonOf(world.systemId).name,types:['moon'],anchor:'moon'}]:[]),
    ]:[]),
    {...common,id:'planet-far-side',name:'Far side of the planet',types:['off-lane','planet-far-side'],anchor:'planet-far-side'},
  ];
}
// The nearest second body of the system, if it has one.
function moonOf(systemId){
  return systemBodies(systemId).filter(body=>!body.primary).sort((a,b)=>norm(vec(a))-norm(vec(b)))[0];
}
const vec=p=>Array.isArray(p)?p:[p.x,p.y,p.z];
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,n)=>a.map(v=>v*n);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const norm=a=>Math.hypot(...a);
const unit=a=>{const n=norm(a);if(n<1e-9)throw Error('Degenerate encounter orientation');return mul(a,1/n);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const distanceToSegment=(p,a,b)=>{const ab=sub(b,a),d=dot(ab,ab),t=d?Math.max(0,Math.min(1,dot(sub(p,a),ab)/d)):0;return norm(sub(p,add(a,mul(ab,t))));};
export const encounterSegmentDistance=(point,from,to)=>distanceToSegment(vec(point),vec(from),vec(to));
function orientation(forward){
  forward=unit(forward);
  const right=unit(cross(Math.abs(forward[1])>.95?[0,0,1]:[0,1,0],forward));
  return {forward,right,up:unit(cross(forward,right))};
}
const transform=(basis,offset)=>add(add(mul(basis.right,offset[0]),mul(basis.up,offset[1])),mul(basis.forward,offset[2]));
function hash(seed){let h=2166136261;for(const ch of String(seed))h=Math.imul(h^ch.charCodeAt(0),16777619);return (h>>>0)/4294967296;}
function obstruction(world,points,segments,clearance){
  const gate=world.gate,bodies=steeringBodies(world);
  const paths=[...points.map(p=>[p,p]),...segments];
  for(const [a,b] of paths){
    if(Math.max(norm(a),norm(b))+clearance>SYSTEM_RADIUS)return 'Encounter crosses system boundary';
    for(const body of bodies)if(distanceToSegment(vec(body),a,b)<body.radius+body.clearance+clearance)return 'Encounter intersects '+(body.primary?'planet':body.name);
    for(const site of world.sites??[]){
      if(site.kind!=='port' && site.kind!=='asteroid')continue;
      if(distanceToSegment(vec(site),a,b)<(site.radius??0)+clearance+250)return 'Encounter intersects '+site.id+' approach';
    }
    // Conservative spherical bound around the gate throat and staging lane.
    const centre=gatePoint(gate,0,0,(throatTail-approachDepth)/2),gateCenter=[centre.x,centre.y,centre.z];
    const gateBound=Math.hypot(throatRadius,(approachDepth+throatTail)/2);
    if(distanceToSegment(gateCenter,a,b)<gateBound+clearance)return 'Encounter intersects gate lane';
    // Check the whole segment against current moving rocks, not just its ends.
    // This is a snapshot at world.tick, not a promise about future orbits.
    const middle=mul(add(a,b),.5),range=norm(sub(a,b))/2+clearance;
    for(const rock of nearbyAsteroids(world,{x:middle[0],y:middle[1],z:middle[2]},range,world.tick??0))
      if(distanceToSegment(vec(rock),a,b)<rock.radius+clearance)return 'Encounter intersects asteroid '+rock.id;
  }
}

export function encounterPositionClear(world,position,clearance){
  const point=vec(position);
  return !!world.gate && point.every(Number.isFinite) && !obstruction(world,[point],[],clearance);
}

export function encounterRouteClear(world,from,to,clearance){
  const a=vec(from),b=vec(to);
  return !!world.gate && a.every(Number.isFinite) && b.every(Number.isFinite) &&
    !obstruction(world,[],[[a,b]],clearance);
}

function objectiveSystems(run,nodeId){
  const definition=run.definitionSnapshot,node=definition?.nodes?.[nodeId];
  if(!node?.objective)return [];
  const berth=node.objective.type==='choice'&&sceneOf(definition,nodeId);
  if(berth?.systemId)return [berth.systemId];
  const effects=node.enter??[];
  const systems=leafObjectives(node.objective).map(item=>item.systemId??run.groups?.[item.group]?.systemId??
    effects.find(effect=>effect.type==='spawn'&&effect.group===item.group)?.systemId).filter(Boolean);
  if(systems.length)return systems;
  if(node.enterOnArrival)return [node.enterOnArrival];
  return effects.filter(effect=>effect.type==='spawn'||effect.type==='bodyStrike').map(effect=>effect.systemId).filter(Boolean);
}

function currentObjectiveIsLocal(run,systemId){
  const locations=objectiveSystems(run,run.node);
  if(locations.length)return locations.includes(systemId);
  const type=run.definitionSnapshot?.nodes?.[run.node]?.objective?.type;
  if(type!=='choice'&&type!=='wait')return false;
  // A comms continuation or pause inherits the preceding physical scene.
  for(let i=(run.history?.length??0)-1;i>=0;i--){
    const id=run.history[i].node;
    if(!id||id===run.node)continue;
    const prior=objectiveSystems(run,id);
    if(prior.length)return prior.includes(systemId);
  }
  return false;
}

function* localMissionRuns(world,pilot){
  const region=worldRegions.get(world),runs=region?.missionGraph?.runs;
  if(!runs?.length)return;
  const keys=new Set((pilot?[pilot]:[...world.pilots.values()]).filter(p=>!p.jump).map(p=>p.legalId||p.id));
  for(const run of runs){
    if(run.stage==='active'&&!run.compacted&&run.members?.some(member=>keys.has(member.id)&&
      (run.policyVersion!==2||!region.missionOnline||region.missionOnline.has(member.id)))&&
      currentObjectiveIsLocal(run,world.systemId))yield run;
  }
}

export function hasLocalMissionObjective(world,pilot){
  return !localMissionRuns(world,pilot).next().done;
}

export function liveMissionTraffic(world){
  let localRuns;
  return !!world.traffic?.some(ship=>{
    if(!ship.missionEntity||!ship.missionRun||ship.destroyed||ship.disabled||!(ship.hull>0)||ship.missionDeparted||
      ship.missionRetiring||ship.despawned||ship.inTransit)return false;
    localRuns??=new Set([...localMissionRuns(world)].map(run=>run.id));
    return localRuns.has(ship.missionRun);
  });
}

// Preserve room for an authored fleet event while its pilot is arriving or
// closing the preceding dialogue, before its trigger group has spawned.
export function pendingAuthoredFleetEncounter(world){
  for(const run of localMissionRuns(world)){
    const nodes=run.definitionSnapshot.nodes,node=nodes[run.node];
    const adjacent=missionEdges(node),nearby=[run.node,...adjacent];
    for(const id of adjacent)if(nodes[id]?.objective?.type==='choice')nearby.push(...missionEdges(nodes[id]));
    for(const id of nearby){
      if(nodes[id]?.events?.some(event=>{
        if(!event.fleetEncounter || run.receipts?.includes(`${run.id}:${id}:event:${event.id}`))return false;
        const group=event.trigger.group;
        const source=nodes[id].enter?.find(effect=>effect.type==='spawn'&&effect.group===group);
        return (source?.systemId??run.groups?.[group]?.systemId??event.hail?.systemId)===world.systemId;
      }))return true;
    }
  }
  return false;
}

const SIDE_ROOM=2500;// the default (right-hand) side is kept while it leaves this much room above the nearest body
function roomierSide(systemId,base,right,distance){
  const bodies=systemBodies(systemId),room=p=>Math.min(Infinity,...bodies.map(body=>norm(sub(p,vec(body)))-body.radius-body.clearance));
  const a=add(base,mul(right,distance)),b=add(base,mul(right,-distance));
  return room(a)>=SIDE_ROOM||room(a)>=room(b)?a:b;
}
// Placements drawn from a seed. Each call gives one candidate from a roll function; resolveEncounterSite tries several and keeps the first
// that is clear. The last four sites are always placed this way. The first three are only when the caller asks for `spread`, because story
// missions depend on their fixed points.
const SITE_TRIES=48;
const SITE_HEADROOM=1200;// metres kept above any body, so a fight has room (the two sites that hug a body keep only its clearance)
const FIELD_VIEW=1200,FIELD_ROCKS=3;// an asteroid field has at least this many real rocks this close
export const DEEP_SPACE=[12000,20000];// metres from the port
const anyDirection=roll=>{const y=roll('y')*2-1,turn=roll('turn')*Math.PI*2,flat=Math.sqrt(1-y*y);return [flat*Math.cos(turn),y,flat*Math.sin(turn)];};
const between=(roll,name,low,high)=>low+(high-low)*roll(name);
// A distance and bearing around an axis: the basis' right and up span the circle.
const around=(basis,roll,low,high)=>{const turn=roll('turn')*Math.PI*2,reach=between(roll,'reach',low,high);return add(mul(basis.right,Math.cos(turn)*reach),mul(basis.up,Math.sin(turn)*reach));};
const placements={
  lane:({gate,port,basis,roll})=>add(add(port,mul(sub(gate,port),between(roll,'along',.3,.7))),around(basis,roll,1600,3200)),
  'off-lane':({port,basis,roll})=>add(add(port,mul(basis.forward,between(roll,'along',-1500,1500))),around(basis,roll,3000,5000)),
  'planet-far-side':({gate,port,body,roll})=>{
    const behind=orientation(add(unit(sub(vec(body),gate)),unit(sub(vec(body),port))));
    return add(vec(body),mul(unit(add(behind.forward,around(behind,roll,0,.75))),body.radius+between(roll,'depth',600,2600)));
  },
  'gate-approach':({world,roll})=>{
    const turn=roll('turn')*Math.PI*2,reach=between(roll,'reach',2300,3800);
    return vec(gatePoint(world.gate,Math.cos(turn)*reach,Math.sin(turn)*reach,-between(roll,'along',300,2800)));
  },
  'asteroid-field':({world,roll})=>{
    const at=mul(anyDirection(roll),between(roll,'reach',8000,15000));
    return nearbyAsteroids(world,{x:at[0],y:at[1],z:at[2]},FIELD_VIEW,world.tick??0).length>=FIELD_ROCKS?at:null;
  },
  'deep-space':({port,roll})=>add(port,mul(anyDirection(roll),between(roll,'reach',...DEEP_SPACE))),
  moon:({moon,roll})=>moon&&add(vec(moon),mul(anyDirection(roll),moon.radius+moon.clearance+between(roll,'reach',600,2200))),
};
const alwaysSeeded=new Set(['gate-approach','asteroid-field','deep-space','moon']);
function seededSite(site,options){
  let problem='no clear position';
  const {world,seed=0}=options,port=world.sites?.find(s=>s.kind==='port'&&s.id===site.portId),body=steeringBodies(world)[0];// a broken planet is the ball round its pieces
  const gate=vec(gatePoint(world.gate,0,0,-gateLayoutHalfLength)),portPoint=port?vec(port):gate;
  const scene={world,gate,port:portPoint,body,moon:moonOf(world.systemId),basis:orientation(port?sub(portPoint,gate):sub(vec(body),gate))};
  const hugs=['planet-far-side','moon'].includes(site.anchor);
  for(let n=0;n<SITE_TRIES;n++){
    const at=placements[site.anchor]({...scene,roll:name=>seedRoll(seed+':'+site.id+':'+n+':'+name)});
    if(!at)continue;
    if(!hugs&&steeringBodies(world).some(row=>norm(sub(at,vec(row)))<row.radius+row.clearance+SITE_HEADROOM))continue;
    try{return resolveEncounterSite({...site,anchor:{type:'point',position:at},hidden:site.anchor==='planet-far-side'},options);}
    catch(error){problem=error.message;}
  }
  throw Error('Encounter site '+site.id+': '+problem);
}
// offsets are [right, up, forward] metres; routes are pairs of point names.
// Results are concrete legacy XYZ arrays and may be pinned by the caller.
// `spread` draws the place of the site itself from the seed, so two jobs at one site are clearly apart.
export function resolveEncounterSite(site,{world,seed=0,offsets={},routes=[],jitter=0,spread=false}={}){
  if(!world || site.systemId!==world.systemId || !world.gate)throw Error('Encounter site system mismatch');
  if(!Number.isFinite(site.clearance) || site.clearance<0 || !Number.isFinite(jitter) || jitter<0)throw Error('Invalid encounter clearance');
  if(Object.hasOwn(placements,site.anchor)&&(spread||alwaysSeeded.has(site.anchor)))return seededSite(site,{world,seed,offsets,routes});
  const pointAnchor=site.anchor?.type==='point'?site.anchor:null;
  const port=world.sites?.find(s=>s.kind==='port'&&s.id===site.portId);
  if(!port && (site.portId || (!pointAnchor && site.anchor!=='planet-far-side')))throw Error('Unknown encounter port');
  // A gate refit must not move saved encounter anchors. The obstruction
  // check above still uses the live clearance of the widened approach.
  const planetBody=steeringBodies(world)[0],gate=vec(gatePoint(world.gate,0,0,-gateLayoutHalfLength)),portPoint=port?vec(port):gate;
  const lane=port?sub(portPoint,gate):sub(vec(planetBody),gate);
  if(pointAnchor && (!Array.isArray(pointAnchor.position)||pointAnchor.position.length!==3||!pointAnchor.position.every(Number.isFinite)||
    (pointAnchor.yaw!==undefined&&!Number.isFinite(pointAnchor.yaw))))throw Error('Invalid point anchor');
  const basis=orientation(pointAnchor?.yaw===undefined?lane:[Math.sin(pointAnchor.yaw),0,Math.cos(pointAnchor.yaw)]);
  let position;
  if(pointAnchor)position=[...pointAnchor.position];
  // The side of the lane is not fixed: gates are turned (gate phase 2), so "right" may face the planet. The site keeps the right-hand side unless that
  // leaves little room above the nearest body; then it takes the other.
  else if(site.anchor==='lane')position=roomierSide(world.systemId,add(gate,portPoint).map(v=>v/2),basis.right,1800);
  else if(site.anchor==='off-lane')position=roomierSide(world.systemId,portPoint,basis.right,3500);
  else if(site.anchor==='planet-far-side')position=add(vec(planetBody),mul(unit(sub(vec(planetBody),gate)),planetBody.radius+600));
  else throw Error('Unknown encounter anchor');
  position=add(position,transform(basis,[(hash(seed+':x')*2-1)*jitter,(hash(seed+':y')*2-1)*jitter,(hash(seed+':z')*2-1)*jitter]));
  const points={};
  for(const [name,offset] of Object.entries(offsets)){
    if(!Array.isArray(offset)||offset.length!==3||!offset.every(Number.isFinite))throw Error('Invalid encounter offset '+name);
    points[name]=add(position,transform(basis,offset));
  }
  const segments=routes.map(route=>{
    if(!Array.isArray(route)||route.length!==2||!points[route[0]]||!points[route[1]])throw Error('Unknown encounter route point');
    return [points[route[0]],points[route[1]]];
  });
  const blocked=obstruction(world,[position,...Object.values(points)],segments,site.clearance);
  if(blocked)throw Error(blocked);
  if(site.anchor==='planet-far-side'||site.hidden)for(const point of [position,...Object.values(points)]){
    // The whole clearance sphere, not just its centre, must be hidden from both
    // the physical gate and the port approach. Offset routes stay in this convex
    // shadow when both endpoints meet the same conservative margin.
    for(const source of [gate,portPoint])
      if(distanceToSegment(vec(planetBody),source,point)>planetBody.radius-site.clearance)
        throw Error('Encounter is not sheltered from gate and port');
  }
  return {id:site.id,systemId:site.systemId,name:site.name,position,orientation:basis,points};
}
