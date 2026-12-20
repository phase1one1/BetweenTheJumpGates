export * from '../../packages/sim/mission-navigation.mjs';

export function findNavigationContact(state,id,eligible=()=>true){
  if(id==null)return;
  for(const group of ['targets','traffic','pilots']){
    const entity=state[group]?.find(item=>item.id===id && eligible(item));
    if(entity)return {entity,group};
  }
}

export function sameNavigationTarget(target,entity,group=entity?.group){
  return target?.id!=null && target.id===entity?.id && target.group===group;
}

export function projectWaypointCue(waypoint,objective,visibleSelection,project){
  if(!waypoint || sameNavigationTarget(waypoint,objective) ||
    sameNavigationTarget(waypoint,visibleSelection?.entity,visibleSelection?.group))return null;
  // Keep guidance when the destination ship is beyond its rendered range.
  return project(waypoint,waypoint.group) ?? (waypoint.group ? project(waypoint) : null);
}
