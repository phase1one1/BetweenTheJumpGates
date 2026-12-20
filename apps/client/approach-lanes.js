const sharedSites = new Set(['port','gate','escort','signal','asteroid','mission']);
const formationPoints = new Set(['convoy-muster','corridor-relay']);

export function approachLane(pilot,target,site,pilots,sites=[]) {
  // The outbound leg from a front berth to a gate behind the hull needs the reciprocal path.
  const port=sites.find(p=>p.kind==='port' && !p.surface && p.departure?.[2]===-1);
  if(port && site.id!==port.id && target.z>port.z+400 && pilot.z<port.z+400 &&
      Math.abs(pilot.x-port.x)<300 && Math.abs(pilot.y-port.y)<220 && pilot.z>port.z-350) {
    const side=Math.sign(pilot.x-port.x) || 1;
    target={...target,x:port.x+side*280,y:pilot.y,
      z:Math.abs(pilot.x-port.x)>220 ? port.z+450 : Math.min(pilot.z,port.z)};
  }
  // Physical berth departure clearance applies to every plotted destination,
  // including a courier or boarding prize. Only wing lanes depend on site type.
  if (!sharedSites.has(site.kind) || formationPoints.has(site.id) || site.radius<60) return target;
  const corridor = Math.max(1400,site.radius*12);
  const flying = pilots.filter(member=>!member.docked && !member.jump && !member.trainingRecoverySeconds &&
    Math.hypot(member.x-target.x,member.y-target.y,member.z-target.z)<=corridor);
  if (flying.length<2 || !flying.some(member=>member.id===pilot.id)) return target;

  // Give parallel arrivals space across the published approach axis. Choose
  // lanes in the order pilots already occupy so assistants do not cross paths.
  const [dx,,dz] = site.departure || (site.kind==='asteroid' ? [site.x,0,site.z] : [0,0,1]);
  const horizontal = Math.hypot(dx,dz);
  const sideX = horizontal ? dz/horizontal : 1;
  const sideZ = horizontal ? -dx/horizontal : 0;
  const crossTrack = member=>member.x*sideX+member.z*sideZ;
  flying.sort((left,right)=>crossTrack(left)-crossTrack(right) || left.id.localeCompare(right.id));
  const index = flying.findIndex(member=>member.id===pilot.id);
  const signedLane = 2*index/(flying.length-1)-1;
  const offset = signedLane*Math.min(36,site.radius*.45);
  const lane = offset ? {...target,x:target.x+offset*sideX,z:target.z+offset*sideZ} : target;
  return avoidWingmate(pilot,lane,flying);
}

function avoidWingmate(pilot,aim,flying) {
  let closest, clearance = 36;
  for (const peer of flying) {
    if (peer.id===pilot.id) continue;
    const [x,y,z] = [peer.x-pilot.x,peer.y-pilot.y,peer.z-pilot.z];
    const [vx,vy,vz] = [peer.vx-pilot.vx,peer.vy-pilot.vy,peer.vz-pilot.vz];
    const speed2 = vx*vx+vy*vy+vz*vz;
    const seconds = speed2 ? Math.max(0,Math.min(1.6,-(x*vx+y*vy+z*vz)/speed2)) : 0;
    const projected = Math.hypot(x+vx*seconds,y+vy*seconds,z+vz*seconds);
    if (projected<clearance) { closest=peer; clearance=projected; }
  }
  if (!closest) return aim;

  // Split the immediate approaches before returning to the inbound lanes.
  const [dx,dy,dz] = [aim.x-pilot.x,aim.y-pilot.y,aim.z-pilot.z];
  const horizontal = Math.hypot(dx,dz);
  if (horizontal<1) return aim;
  const rightX=dz/horizontal,rightZ=-dx/horizontal;
  const peerSide=(closest.x-pilot.x)*rightX+(closest.z-pilot.z)*rightZ;
  const sign=Math.abs(peerSide)>1 ? -Math.sign(peerSide) : Math.sign(pilot.id.localeCompare(closest.id));
  const forward=Math.min(1,80/Math.hypot(dx,dy,dz));
  return {...aim,x:pilot.x+dx*forward+60*sign*rightX,y:pilot.y+dy*forward,z:pilot.z+dz*forward+60*sign*rightZ,avoidingWingmate:true};
}
