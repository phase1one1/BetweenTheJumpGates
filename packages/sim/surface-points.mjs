// Places round a spot on a planet, for mission content. World Y is not "up" there: up is the direction from the planet's centre through the spot.
// `surfaceFrame(systemId,[x,y,z])` gives two functions, both in metres:
//   over(east,up,north)   a point that far from the spot in the air
//   ground(east,north)    the point on the planet's surface under over(east,0,north)
// East and north are the landing sites' own ground axes, +X and +Z (kilo-site.mjs), so a site's layout numbers fit straight in.
import {systemBodies} from './system-bodies.mjs';

const unit=v=>{const size=Math.hypot(...v);return v.map(value=>value/size);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const round=v=>v.map(Math.round);
export function surfaceFrame(systemId,spot){
  const body=systemBodies(systemId)[0],centre=[body.x,body.y,body.z],up=unit(spot.map((value,i)=>value-centre[i]));
  const flat=Math.hypot(up[0],up[2]),north=unit([up[0]/flat*up[1],-flat,up[2]/flat*up[1]]),east=cross(up,north);// the landing sites' own axes (kilo-site.mjs)
  const exact=(e,u,n)=>spot.map((value,i)=>value+east[i]*e+up[i]*u+north[i]*n);
  return {up,east,north,
    over:(e,u,n)=>round(exact(e,u,n)),
    ground:(e,n)=>{const out=unit(exact(e,0,n).map((value,i)=>value-centre[i]));return round(centre.map((value,i)=>value+out[i]*body.radius));}};
}
