import {canShareArrival,hasOwnJumpPoint,leavesByItself} from './mission-transit.mjs';

// Keep the exact source of each order. A shared group can have different
// spawn variants on mutually exclusive branches of the same mission.
function* entries(nodeId,path,effects){
  const seen=new Map();
  for(const [i,effect] of (effects??[]).entries()){
    yield {nodeId,path:path+'['+i+']',effect,opener:seen.get(effect.sharedPoint)};
    if(effect.type==='spawn')seen.set(effect.group,effect);
  }
}
function* orders(nodes){
  for(const [nodeId,node] of Object.entries(nodes)){
    yield* entries(nodeId,'enter',node.enter);
    for(const field of ['choices','branches','events']){
      for(const [j,row] of (node[field]??[]).entries()){
        yield* entries(nodeId,field+'['+(row.id??j)+'].effects',row.effects);
      }
    }
  }
}

// Expand a direct order against all the variants of its group. Thresholds
// and arrival settings apply only to the ship entries in that spawn.
function* findings(mission){
  const effects=[...orders(mission.nodes)],groups=new Map();
  for(const spawn of effects){
    const {type,group,ships}=spawn.effect;
    if(type!=='spawn')continue;
    if(!groups.has(group))groups.set(group,[]);
    for(const ship of ships){
      if(!hasOwnJumpPoint(ship.hullId))groups.get(group).push({spawn,ship});
    }
  }
  for(const source of effects){
    const {type,group,arrival,route}=source.effect;
    for(const variant of groups.get(group)??[]){
      const row={source,variant};
      if(type==='spawn'&&variant.spawn===source){
        if(arrival==='vortex')yield {...row,reason:'arrival=vortex'};
        if(arrival==='shared'&&!canShareArrival(source.opener,source.effect))yield {...row,reason:'arrival=shared without opener'};
        if(leavesByItself(variant.ship.hullId))continue;
        if(route?.jumpOut)yield {...row,reason:'route.jumpOut'};
        for(const reason of ['jumpOutAt','withdrawAt'])if(variant.ship[reason]>0)yield {...row,reason};
      }else if(leavesByItself(variant.ship.hullId))continue;
      else if(type==='jumpOut')yield {...row,reason:'jumpOut'};
      else if(type==='transit'&&route?.jumpOut)yield {...row,reason:'transit.route.jumpOut'};
    }
  }
}

// Retain the catalog guard's per-spawn view. Each branch can have its own
// count ceiling in the backlog, even when it shares a later departure.
export function transitAudit(definitions){
  const rows=new Map();
  for(const mission of definitions){
    for(const {variant,reason} of findings(mission)){
      const {spawn,ship}=variant;
      if(!rows.has(variant))rows.set(variant,{mission:mission.id,node:spawn.nodeId,group:spawn.effect.group,
        hull:ship.hullId,count:ship.count??1,orders:[]});
      const label=reason==='arrival=vortex'?'arrival':reason==='route.jumpOut'?'route':reason;
      const labels=rows.get(variant).orders;
      if(!labels.includes(label))labels.push(label);
    }
  }
  return [...rows.values()];
}

// An authoring check, independent of loading and validation. Legacy orders
// and special fleets may intentionally override the hull capability table.
export function auditTransitOrders(definitions,{includeRetired=false}={}){
  const rows=[];
  for(const mission of definitions){
    if(mission.retired&&!includeRetired)continue;
    let previous;
    const seen=new Set();
    for(const {source,variant,reason} of findings(mission)){
      if(source!==previous){seen.clear();previous=source;}
      const {nodeId,path,effect}=source,{hullId}=variant.ship;
      const key=reason+' '+hullId;
      if(seen.has(key))continue;
      seen.add(key);
      rows.push({missionId:mission.id,nodeId,path,group:effect.group,hullId,reason});
    }
  }
  return rows;
}
