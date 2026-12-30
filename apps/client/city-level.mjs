import {planetBody} from '../../packages/sim/planet-flight.mjs';

// How much of a town on a planet is drawn, from where the camera is in the town's own axes (+Y out of the ground, the ground at the origin):
//   'near'    everything
//   'far'     each house in a few faces (a style's `distant`), when a house covers only a few pixels
//   'hidden'  nothing: the planet stands between
// A level is left only with some margin, so that a ship that circles at the edge does not make it flicker. Numbers only, no Babylon.
export const CITY={far:3100,near:2700,margin:.03};
const TOP=78;// metres; no building on a landing site is higher
export function cityLevel(previous,[x,y,z],radius){
  const R=planetBody.radius,from=Math.hypot(x,y+R,z),angle=Math.acos(Math.max(-1,Math.min(1,(y+R)/from)));
  const horizon=Math.acos(Math.min(1,R/from))+Math.acos(R/(R+TOP))+radius/R;
  if(angle>horizon+(previous==='hidden'?0:CITY.margin))return 'hidden';
  const distance=Math.max(0,Math.hypot(x,y,z)-radius);
  return distance>(previous==='far'?CITY.near:CITY.far)?'far':'near';
}
