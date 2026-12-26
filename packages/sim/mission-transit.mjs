import {currentHullId,fleetFits} from './fleet-roster.mjs';
import {hasPartsHull} from './capital-hulls.mjs';

// The drive belongs to a hull, not its faction or group. Missing arrival means an
// in-system spawn. Explicit legacy orders remain readable in pinned definitions.
export const hasOwnJumpPoint=hullId=>fleetFits[currentHullId(hullId)]?.ownJumpPoint===true;
// Shadow ships open no jump point: one that leaves fades out where it is (the client's picture: shadow-fade.js). So they need no drive to leave.
export const FADING_HULLS=new Set(['shadow-fighter','shadow-scout','shadow-vessel','shadow-planet-killer']);
export const leavesByItself=hullId=>hasOwnJumpPoint(hullId)||FADING_HULLS.has(hullId);
// A navy warship that leaves of its own accord (a fleet, a raid): the hunters' rule. Every cruiser and capital ship has jump engines.
export const opensJumpPoint=hullId=>leavesByItself(hullId)||hasPartsHull(currentHullId(hullId));
export const arrivalMode=(arrival,hullId)=>arrival==='auto'?(hasOwnJumpPoint(hullId)?'vortex':'gate'):arrival;

const count=spawn=>spawn.ships.reduce((n,s)=>n+(s.count??1),0);
const stable=spawn=>spawn&&spawn.when===undefined&&spawn.chance===undefined&&!spawn.carrierGroup&&
  spawn.ships.every(s=>!s.disabled);
const capable=spawn=>stable(spawn)&&spawn.ships.every(s=>hasOwnJumpPoint(s.hullId));
const opener=spawn=>capable(spawn)&&count(spawn)===1;
const joins=(leader,wing)=>stable(wing)&&leader.systemId===wing.systemId&&!!leader.hostile===!!wing.hostile&&
  !!leader.hostileOnRelease===!!wing.hostileOnRelease;
export const canShareArrival=(leader,wing)=>opener(leader)&&['vortex','auto'].includes(leader.arrival)&&joins(leader,wing);

// Followers arrive *after* the opener in the same transaction, so no later
// wave, condition or retry can make an escort create a point on its own.
export function validateSharedPoints(definition,fail){
  const lists=Object.values(definition.nodes).flatMap(node=>[node.enter??[],
    ...[...node.choices??[],...node.events??[],...node.branches??[]].map(entry=>entry.effects??[])]);
  const spawns=lists.flat().filter(e=>e.type==='spawn');
  for(const effects of lists){
    const seen=new Map(),counts=new Map();
    for(const effect of effects){
      if(effect.type==='spawn'){
        if(effect.arrival==='shared'){
          const leader=seen.get(effect.sharedPoint);
          if(!canShareArrival(leader,effect)||definition.contract?.rankScaled)
            fail('shared arrival requires an earlier jump-capable opener on the same side and system');
          const total=(counts.get(leader)??0)+count(effect);
          if(total>8)fail('shared arrival allows at most eight followers');
          counts.set(leader,total);
        }else if(effect.sharedPoint!==undefined)fail('sharedPoint needs a shared arrival');
        seen.set(effect.group,effect);
      }
      if(effect.type!=='jumpOut'||effect.withGroups===undefined)continue;
      const followers=effect.withGroups,leaders=spawns.filter(s=>s.group===effect.group);
      if(!Array.isArray(followers)||!followers.length||followers.length>8||new Set(followers).size!==followers.length||
        followers.includes(effect.group)||!leaders.length||!leaders.every(capable)||definition.contract?.rankScaled)
        fail('shared departure needs distinct groups and a jump-capable lead group');
      if(spawns.some(s=>s.carrierGroup===effect.group||followers.includes(s.carrierGroup)))
        fail('shared departure cannot bypass carrier wing recovery');
      let total=Math.max(...leaders.map(count))-1;
      for(const group of followers){
        const variants=spawns.filter(s=>s.group===group);
        if(!variants.length||!variants.every(wing=>leaders.every(leader=>joins(leader,wing))))
          fail('shared departure needs allies in the same system');
        if(variants.some(wing=>wing.ships.some(s=>!hasOwnJumpPoint(s.hullId)&&(s.withdrawAt||s.jumpOutAt))))
          fail('shared departure escorts without drives cannot also jump on damage');
        total+=Math.max(...variants.map(count));
      }
      if(total>8)fail('shared departure allows at most eight followers');
    }
  }
}
