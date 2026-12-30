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

/** A hull this far from its centre to its furthest corner, metres, can hide the star. Smaller ones are left to the sun shadows. */
export const COVERING_HULL=1000;
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
/** Right, up and forward of a ship as it is drawn (scene.js turns its model by -pitch, yaw, -roll). */
export function hullAxes(yaw=0,pitch=0,roll=0){
  const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch),sr=Math.sin(roll),cr=Math.cos(roll);
  const right=[cy,0,-sy],up=[-sy*sp,cp,-cy*sp];
  return [right.map((v,i)=>v*cr-up[i]*sr),up.map((v,i)=>v*cr+right[i]*sr),[sy*cp,sp,cy*cp]];
}
/**
 * How much of the star very large hulls hide from a point: 0 in the light, 1 behind the hull. The planets' rule for a hull's collision boxes.
 * hulls: [{x,y,z,axes,boxes,cut?}] (axes from hullAxes, boxes from ship-boxes.mjs, cut: the plane of a jump mouth, whose far side is not there); sun: unit vector to the star; angularRadius: tangent of half its drawn size.
 */
export function hullOcclusion(hulls,position,sun,angularRadius){
  let hidden=0;
  for(const {x,y,z,axes,boxes,cut} of hulls){
    const away=[x-position.x,y-position.y,z-position.z];
    for(const box of boxes){
      const local=[box.x,box.y,box.z],half=[box.hx,box.hy,box.hz];
      const centre=away.map((v,i)=>v+axes[0][i]*local[0]+axes[1][i]*local[1]+axes[2][i]*local[2]);
      const axial=dot(centre,sun);
      if(!(axial>0)||cut&&cut[0]*(centre[0]+position.x)+cut[1]*(centre[1]+position.y)+cut[2]*(centre[2]+position.z)+cut[3]>0)continue;
      // Seen along the sun's rays a box is a hexagon. Each pair of its sides runs along one of the box's own axes.
      let outside=-Infinity;
      for(let k=0;k<3;k++){
        const side=cross(sun,axes[k]),length=Math.hypot(...side);
        if(length<1e-4)continue;
        let reach=0;
        for(let i=0;i<3;i++)reach+=Math.abs(dot(axes[i],side))*half[i];
        outside=Math.max(outside,(Math.abs(dot(centre,side))-reach)/length);
      }
      const feather=30+axial*angularRadius,t=Math.max(0,Math.min(1,(feather-outside)/(2*feather)));
      hidden=Math.max(hidden,t*t*(3-2*t));
    }
  }
  return hidden;
}
