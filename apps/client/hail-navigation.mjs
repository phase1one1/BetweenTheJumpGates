const shipGroups=new Set(['pilots','traffic','targets']);

function localShip(entity){
  return entity && !entity.docked && !entity.jump && !entity.inTransit && !entity.destroyed &&
    !entity.departed && entity.hp!==0 && !entity.trainingRecoverySeconds &&
    [entity.x,entity.y,entity.z].every(Number.isFinite);
}

export function hailWaypoint(state,contact){
  if(!contact || !shipGroups.has(contact.kind))return;
  const ship=state[contact.kind]?.find(entity=>entity.id===contact.id && localShip(entity));
  if(!ship)return;
  const distress=state.distress?.freighterId===ship.id && contact.kind==='traffic' ? state.distress : null;
  const hailRange=distress?.stage==='under-fire' ? distress.respondRange : undefined;
  return {...ship,kind:'contact',group:contact.kind,radius:Math.max(180,(hailRange??210)-35),hailRange};
}

export function hailContactDistance(pilot,waypoint){
  if(!waypoint)return '';
  const distance=Math.hypot(waypoint.x-pilot.x,waypoint.y-pilot.y,waypoint.z-pilot.z);
  if(!Number.isFinite(distance))return '';
  return distance<1000 ? Math.round(distance)+' m' : (distance/1000).toFixed(1)+' km';
}
