// Contacts use the same vertical field of view as the flight camera.
// Return a world-space radius for the soft halo, leaving the core at the hit.
export function contactRadius(distance,fov,height,own,mass){
  const pixels=(own?10:6)+mass*4;
  return Math.min(125,2*distance*Math.tan(fov*.5)*pixels/Math.max(1,height));
}

export function contactStyle(id,cls){
  if(cls==='railgun'||cls==='coil')return 'slug';
  if(/^shadow|^darkShipBeam|^hybridSpinal/.test(id))return 'fracture';
  if(/^vorlon/.test(id))return 'fork';
  if(/neutron/i.test(id))return 'cut';
  if(cls==='particleBeam')return 'arc';
  if(cls==='laser'||cls==='pulse')return 'pin';
  return 'flash';
}

export const nearBeamContactRange=800;
export function isCuttingContact(weapon,layer){
  return weapon?.beamSeconds>0 && !weapon.pointDefense && (layer==='armor'||layer==='hull');
}

// Bias fragments downrange along the plate while keeping the plume
// on the outside of the hull. Fall back to radial for unknown shooters.
export function ejectAxis(n,point,origin){
  if(!origin)return n;
  const x=point.x-origin.x,y=point.y-origin.y,z=point.z-origin.z;
  const length=Math.hypot(x,y,z);
  if(!(length>.01))return n;
  const normal=x*n.x+y*n.y+z*n.z;
  const a=n.x+1.6*(x-normal*n.x)/length;
  const b=n.y+1.6*(y-normal*n.y)/length;
  const c=n.z+1.6*(z-normal*n.z)/length;
  const scale=1/Math.hypot(a,b,c);
  return {x:a*scale,y:b*scale,z:c*scale};
}

// Held beams publish one contact every four simulation ticks. An interrupted
// beam, a reused target id or a jump to another surface starts a fresh cut.
export function cutSegment(last,hull,local,tick,radius,maxStep=18){
  if(!last||last.hull!==hull||!(tick>last.tick&&tick-last.tick<=6))return null;
  const [x,y,z]=local,dx=x-last.x,dy=y-last.y,dz=z-last.z;
  const length=Math.hypot(dx,dy,dz);
  if(!(length>radius*.25&&length<radius*maxStep))return null;
  return {lx:x-.5*dx,ly:y-.5*dy,lz:z-.5*dz,
    localAxis:[dx/length,dy/length,dz/length],len:length*.64};
}

// Lift the ribbon clear of the struck plate. A chord between two points
// can dip beneath a convex hull even when both endpoints are on the surface.
export function liftCut(anchor,radius,normal){
  if(normal){
    const offset=Math.min(.2,radius*.14);
    anchor.lx+=normal.x*offset;anchor.ly+=normal.y*offset;anchor.lz+=normal.z*offset;
    return anchor;
  }
  const {lx,ly,lz}=anchor,length=Math.hypot(lx,ly,lz);
  if(length>0){
    const scale=1+radius*.55/length;
    anchor.lx*=scale;anchor.ly*=scale;anchor.lz*=scale;
  }
  return anchor;
}
