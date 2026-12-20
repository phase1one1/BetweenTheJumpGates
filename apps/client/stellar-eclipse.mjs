import {starAngularDegrees,systemBodies,systemStar} from '../../packages/sim/system-bodies.mjs';

const RADIANS=Math.PI/180;

/** A view of the configured star through the real system body spheres. Returns 0 in light and 1 in umbra. */
export function systemOcclusion(system){
  const star=systemStar(system);
  const [x,y,z]=star?.direction??[];
  const length=Math.hypot(x,y,z);
  if(!Number.isFinite(length) || length===0)return ()=>0;
  const dx=x/length,dy=y/length,dz=z/length;
  const angularRadius=Math.tan(starAngularDegrees(star)*RADIANS/2);
  const bodies=systemBodies(system);
  return position=>{
    let occlusion=0;
    for(const body of bodies){
      const x=body.x-position.x,y=body.y-position.y,z=body.z-position.z;
      const axial=x*dx+y*dy+z*dz;
      if(!(axial>0) || !Number.isFinite(axial))continue;
      const distanceSquared=x*x+y*y+z*z;
      if(!Number.isFinite(distanceSquared) || distanceSquared<=body.radius*body.radius)continue;
      const radial=Math.sqrt(Math.max(0,distanceSquared-axial*axial));
      // The true angular limb is narrow at this scale. Give it a short feather for a legible flyby.
      const feather=Math.min(280,body.radius*.18)+axial*angularRadius;
      const t=Math.max(0,Math.min(1,(body.radius+feather-radial)/(2*feather)));
      occlusion=Math.max(occlusion,t*t*(3-2*t));
    }
    return occlusion;
  };
}
