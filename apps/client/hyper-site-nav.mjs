// The hyperspace transmission as the one green objective marker (owner 2026-12-05, plan 3(6)). The sim's hyper.transmission view is
// {id,x,y,z,stage,label,distanceM}: stage 'transmission' (a point in the general area, "Unidentified transmission") or 'distress' (the exact ship
// within 4 km, "Automated distress signal"). Here it becomes the mission target the contact HUD draws as #missionCue: the same marker normal space
// uses for an objective, projected through the lane camera (laneContact). Sites have no other mark: no 3D plate, no waypoint, no overlay row.
export const transmissionEntityId=id=>'transmission:'+id;
export const transmissionLabels={transmission:'Unidentified transmission',distress:'Automated distress signal'};

// The signal the pilot chose with the waypoint key (V), for this trip; the nearest one until then, and again once the chosen one is gone.
let chosen=null;
export function chosenSignal(hyper) {
  const list=hyper?.signals ?? [];
  return chosen?.instance===hyper?.instance && list.find(signal=>signal.id===chosen.id) || hyper?.transmission;
}
/** Move the marker to the next signal, nearest first. Returns it, or null when there is none to choose. */
export function cycleSignal(hyper,direction=1) {
  const list=(hyper?.signals ?? []);
  if(!list.length)return null;
  const at=list.findIndex(signal=>signal.id===chosenSignal(hyper)?.id),next=list[(Math.max(0,at)+direction+list.length)%list.length];
  chosen={instance:hyper.instance,id:next.id};
  return next;
}

export function hyperTransmissionTarget(state) {
  const t=chosenSignal(state?.hyper);
  if(!t || t.id===undefined || state.hyper.state==='fight' || state.hyper.combat?.active)return null;
  if(![t.x,t.y,t.z].every(Number.isFinite))return null;
  const stage=t.stage==='distress'?'distress':'transmission';
  const name=typeof t.label==='string' && t.label?t.label:transmissionLabels[stage];
  return {id:transmissionEntityId(t.id),name,objectiveLabel:name,kind:'contact',x:t.x,y:t.y,z:t.z,radius:stage==='distress'?60:300,laneContact:true,transmission:stage};
}
// Screen point of a lane-frame entity for a ship at `pose` (yaw, pitch; +Z forward, +X right): pinhole with vertical fov `fov` (radians).
// Returns {x,y,behind} like the flight camera projection; null with no pose.
export function projectLaneContact(entity,pose,fov,width,height) {
  if(!pose || ![entity.x,entity.y,entity.z,pose.x,pose.y,pose.z].every(Number.isFinite))return null;
  const dx=entity.x-pose.x,dy=entity.y-pose.y,dz=entity.z-pose.z,yaw=pose.yaw ?? 0,pitch=pose.pitch ?? 0;
  const along=dx*Math.sin(yaw)+dz*Math.cos(yaw),right=dx*Math.cos(yaw)-dz*Math.sin(yaw);
  const up=dy*Math.cos(pitch)-along*Math.sin(pitch),forward=along*Math.cos(pitch)+dy*Math.sin(pitch);
  const focal=(height/2)/Math.tan(fov/2);
  if(forward<=1e-3)return {x:width/2+Math.sign(right||1)*width*4,y:height/2-Math.sign(up||0)*height*4,behind:true};
  return {x:width/2+focal*right/forward,y:height/2-focal*up/forward,behind:false};
}
