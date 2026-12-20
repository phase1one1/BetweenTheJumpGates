// Only propulsion uses these tiers. Hull damage and shield flashes keep their own range.
export const OFF=0, DRIVE=1, FULL=2;

// Four nearest distances, in place. Ties at the boundary retain detail.
export function nearestCut(groups,camera,nearest){
  nearest.fill(Infinity);
  let count=0;
  for(const [,meshes] of groups)for(const {position:p} of meshes.values()){
    const d=(p.x-camera.x)**2+(p.y-camera.y)**2+(p.z-camera.z)**2;
    count++;
    let i=nearest.length-1;
    if(d>=nearest[i])continue;
    while(i>0 && nearest[i-1]>d){nearest[i]=nearest[i-1];i--;}
    nearest[i]=d;
  }
  return nearest[Math.min(count,nearest.length)-1]??0;
}

// In dense fights keep the main plume but skip tiny steering jets and nozzle cores.
// A generous margin prepares ships before they enter the frame. Hysteresis prevents
// repeatedly switching at the same projected nozzle size while a ship is turning.
export function propulsionDetail(point,halfWidth,halfHeight,pixelsPerMetre,bankSize,previous){
  const margin=200+Math.max(0,point.z)*.25;
  if(point.z < -margin || Math.abs(point.x)>point.z*halfWidth+margin || Math.abs(point.y)>point.z*halfHeight+margin)return OFF;
  return pixelsPerMetre*bankSize >= (previous===FULL?1.25:1.75)?FULL:DRIVE;
}
