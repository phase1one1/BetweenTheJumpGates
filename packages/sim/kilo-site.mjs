import {planetBody} from './planet-flight.mjs';

// Local +Y points out of the ground. The navigation waypoint stays above the site.
export function kiloGroundFrame(site){
  const dx=site.x-planetBody.x,dy=site.y-planetBody.y,dz=site.z-planetBody.z;
  const length=Math.hypot(dx,dy,dz),scale=planetBody.radius/length;
  return {x:planetBody.x+dx*scale,y:planetBody.y+dy*scale,z:planetBody.z+dz*scale,
    yaw:Math.atan2(dx,dz),pitch:-Math.acos(dy/length),roll:0};
}

export const kiloLayout={
  pad:{x:12,z:4,radius:34,deck:7},
  modules:[{x:-33,z:-13},{x:-33,z:6},{x:-33,z:25}],
  dish:{x:-17,z:-39,radius:15,pivot:21},
  tower:{x:31,z:-35,height:44},
};

export function kiloCollisionBoxes(){
  const boxes=[];
  const block=(x,y,z,w,h,d,yaw=0)=>boxes.push({x,y,z,hx:w/2,hy:h/2,hz:d/2,yaw});
  const {pad,modules,dish,tower}=kiloLayout;
  // The octagonal apron fits in two crossed rectangles, clear of the adjacent buildings.
  const width=pad.radius*2*Math.cos(Math.PI/8);
  for(const angle of [0,Math.PI/4,Math.PI/2,3*Math.PI/4])block(pad.x,pad.deck/2,pad.z,width,pad.deck,width*Math.tan(Math.PI/8),angle);
  for(const m of modules)block(m.x,8.4,m.z,13.5,13.6,16);
  block(-24,6,5,10,5,4.4);
  block(dish.x,8,dish.z,8,16,8);
  block(dish.x,22,dish.z,25,14,25);
  block(tower.x,20,tower.z,5,40,5);
  return boxes;
}
