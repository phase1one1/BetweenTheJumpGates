// Mission roles and customs-scan constants shared by the mission engine, the hails and the client view.
//
// Roles are derived, never hand-placed. A spawned group is `protect` when an escort objective references it (or a hostile
// spawn is bound to it with attackGroup), a shown count waits for it to leave (`counter.departures`), or it defends a ward, `avoid` when a smuggle objective names it as its detector, and `target` when a
// destroy or disable objective references it or it is a hostile spawn nothing else claims. Everything else has no role (a
// friendly support spawn with attackGroup engages that group but has no marker role of its own). A spawn marked `background: true` is scenery the
// pilot is not asked to act on: it fights as usual but gets no marker unless an objective names it.
import {departureGroups} from './mission-counter.mjs';
export const MISSION_ROLES=Object.freeze(['protect','avoid','target']);
export const SCAN_SECONDS=2;
// A smuggle objective may name its own scan time (`scanSeconds`): a guard who asks questions first gives the carrier time to slip away.
export const scanSeconds=item=>item?.scanSeconds??SCAN_SECONDS;
export const SCAN_WARNING_FACTOR=1.5;
// Pursuit. An avoid-role inspection cutter turns on the cargo carrier once it is within PURSUIT_START_FACTOR times its effective
// scan range, and flies at PURSUIT_SPEED (about 82 percent of a Meridian's top speed of about 298 m/s at balanced power, after the 2026-11-27 speed increase) with a limited turn
// rate, so a pilot who keeps moving and routes round it is not caught, and one who dawdles or flies straight at it is. It gives up
// beyond PURSUIT_STOP_FACTOR times the range or after PURSUIT_SECONDS, rests PURSUIT_COOLDOWN seconds back at its post, and stops
// when the carrier docks. It only turns after the carrier has stayed inside the start range for PURSUIT_NOTICE seconds, so a ship
// arriving through a gate near a cutter has time to turn away before the chase begins. It keeps PURSUIT_STANDOFF metres from the carrier (the scan ring is far larger) and never rams.
// Scanners hunt (owner 2026-11-28): the start range is about 2.7 km for a 420 m ring (6.5x), the chase ends at twice that, lasts up to 90 s, and the notice is 1.5 s.
export const PURSUIT_START_FACTOR=6.5,PURSUIT_STOP_FACTOR=13,PURSUIT_SPEED=245,PURSUIT_TURN=.9,PURSUIT_SECONDS=90,PURSUIT_COOLDOWN=25,PURSUIT_STANDOFF=150,PURSUIT_NOTICE=1.5;
// A hunter that has lost a carrier under cover (mission-cover.mjs) keeps searching from this many scan ranges away.
export const SEARCH_STANDOFF_FACTOR=1.8;
const rank={protect:3,avoid:2,target:1};

export const leafObjectives=item=>item?.objectives?item.objectives.flatMap(leafObjectives):item?[item]:[];
const nodeEffects=node=>[...node.enter??[],...(node.choices??[]).flatMap(choice=>choice.effects??[]),...(node.branches??[]).flatMap(branch=>branch.effects??[]),...(node.events??[]).flatMap(event=>event.effects??[])];

export function missionRoles(definition,{optionalScans=true}={}){
  const defenders=new Set(),leavers=new Set();
  const roles=new Map(),give=(group,role)=>{if(group&&(rank[roles.get(group)]??0)<rank[role])roles.set(group,role);};
  for(const node of Object.values(definition?.nodes??{})){
    for(const item of leafObjectives(node.objective)){
      if(item.type==='escort')give(item.group,'protect');
      else if(item.type==='smuggle'&&item.detectorGroup)give(item.group??item.detectorGroup,'avoid');
      else if(item.type==='destroy'||item.type==='disable'||item.type==='down'||item.type==='board')give(item.group,'target');
    }
    // An optional goal about ships needs its marker as well, also when it is only something to look at.
    for(const item of leafObjectives(node.optional?.objective))if(['destroy','disable'].includes(item.type)||item.type==='scan'&&optionalScans)give(item.group,'target');
    if(node.counter?.departures?.each>0)for(const group of departureGroups(node.counter.departures))leavers.add(group);
    for(const effect of nodeEffects(node))if(effect.type==='spawn'){
      // A hostile bound to a group attacks it (the group is protected). A friendly bound to a group is support that engages it.
      if(effect.attackGroup&&effect.hostile)give(effect.attackGroup,'protect');
      if(effect.defendGroup&&!effect.hostile)defenders.add(effect.group);
      if(effect.hostile&&!effect.background)give(effect.group,'target');
    }
  }
  // Green also identifies a ward's friendly screen, even if no enemy is explicitly bound to that wing.
  // So are the ships a shown count waits to see leave: the pilot must be able to watch them go.
  for(const group of [...defenders,...leavers])if(!roles.has(group))roles.set(group,'protect');
  return roles;
}

// An optional objective about ships that an event brings in opens when they arrive; one with `after` opens when that event of the step has
// fired, or as soon as one of its ships is out of the fight. Until then it is neither shown nor lost.
export function optionalOpen(node,run){
  const optional=node?.optional,record=run.groups?.[optional?.objective.group];
  if(!optional||optional.objective.group&&!record)return false;
  return optional.after===undefined||!!run.receipts?.includes(run.id+':'+run.node+':event:'+optional.after)||
    Object.values(record?.outcomes??{}).some(ship=>ship.disabled||ship.destroyed);
}

// Effective scan range: the authored radius times the strictness the world's consequences have given this system.
export const detectionRange=(region,item,systemId)=>item.detectionRadius;

export function detectorObjective(objective,group){
  return leafObjectives(objective).find(item=>item.type==='smuggle'&&item.detectorGroup&&(group===undefined||item.detectorGroup===group));
}
