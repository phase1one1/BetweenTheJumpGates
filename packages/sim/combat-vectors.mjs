// Vector geometry with no game state dependencies.
export const length=v=>Math.hypot(v.x,v.y,v.z);
export const between=(from,to)=>({x:to.x-from.x,y:to.y-from.y,z:to.z-from.z});
export const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
export function unit(v) {
  const norm=length(v);
  return norm ? {x:v.x/norm,y:v.y/norm,z:v.z/norm} : {x:0,y:0,z:1};
}
export function launchFrame(pilot,offset) {
  const cy=Math.cos(pilot.yaw),sy=Math.sin(pilot.yaw),cp=Math.cos(pilot.pitch),sp=Math.sin(pilot.pitch);
  const cr=Math.cos(pilot.roll || 0),sr=Math.sin(pilot.roll || 0);
  const direction={x:sy*cp,y:sp,z:cy*cp};
  const right=offset[0]*cr+offset[1]*sr, up=offset[1]*cr-offset[0]*sr;
  return {direction,x:pilot.x+right*cy-up*sy*sp+offset[2]*direction.x,
    y:pilot.y+up*cp+offset[2]*direction.y,z:pilot.z-right*sy-up*cy*sp+offset[2]*direction.z};
}

export function along(from,axis,distance) {
  return {x:from.x+axis.x*distance,y:from.y+axis.y*distance,z:from.z+axis.z*distance};
}
