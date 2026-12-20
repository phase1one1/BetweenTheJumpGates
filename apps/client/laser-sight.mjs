import {contactDistance} from '../../packages/sim/flight-combat.mjs';
import {beamCone} from '../../packages/sim/beam-aim.mjs';

// Project the actual muzzle ray at the depth of the ship under the sights.
// Projecting only the far endpoint gives an offset cockpit or chase camera
// a different sightline from the gun at close range.
export function laserSightPoint(muzzle,mount,ships){
  const axis=muzzle.direction;
  let hitRange=Infinity, sightRange=mount.range, bestSlope=.25**2;
  for(const ship of ships){
    // Match the server's player-fired profile: fatter beam, shield bubble while shields hold.
    const entry=contactDistance(muzzle,axis,ship,mount.range,Math.max(mount.radius,mount.playerRadius ?? 0),undefined,true,beamCone(mount));
    if(entry<hitRange)hitRange=entry;
    const x=ship.x-muzzle.x,y=ship.y-muzzle.y,z=ship.z-muzzle.z;
    const depth=x*axis.x+y*axis.y+z*axis.z;
    if(depth<=0 || depth>mount.range)continue;
    const slope=((x-depth*axis.x)**2+(y-depth*axis.y)**2+(z-depth*axis.z)**2)/(depth*depth);
    if(slope<bestSlope){bestSlope=slope;sightRange=depth;}
  }
  const range=Number.isFinite(hitRange)?hitRange:sightRange;
  return {x:muzzle.x+range*axis.x,y:muzzle.y+range*axis.y,z:muzzle.z+range*axis.z};
}
