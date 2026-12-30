import {finishTexture} from './surface-finishes.js';
import {seeded} from './body-strike-layout.js';
import {basis,vcross,vunit} from './station-kit.js';
import {groundDrop} from '../../packages/sim/palace-site.mjs';
import {planetBody} from '../../packages/sim/planet-flight.mjs';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {cityLevel} from './city-level.mjs';

// What every landing site with buildings of its own is made with (palace-court.js, city-site.js): places on the planet's curve, sheets of
// painted ground laid over it, and the brushes for those paintings. An `area` is {x, z, span}: the middle and width in metres of a square map
// seen from above, with +z at the bottom of the canvas (uvOf turns a place into its texture point).
const R=planetBody.radius;
/** Follows how much of a site to draw (city-level.mjs): call the result every frame, it calls `changed(level)` when that changes. */
export function siteLevel(scene,root,radius,changed){
  let level='near';
  return ()=>{
    const camera=scene.activeCamera;if(!camera)return level;
    const eye=Vector3.TransformCoordinates(camera.globalPosition,root.getWorldMatrix().clone().invert()),next=cityLevel(level,[eye.x,eye.y,eye.z],radius);
    if(next!==level)changed(level=next);
    return level;
  };
}
export const uvOf=({x,z,span},px,pz)=>[.5+(px-x)/span,.5-(pz-z)/span];
export const step=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
export const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export function plan(scene,name,area,size){
  const texture=finishTexture(scene,name,size,size),c=texture.getContext(),k=size/area.span;
  c.setTransform(k,0,0,k,size/2-area.x*k,size/2-area.z*k);
  return {texture,c,size,done(){c.setTransform(1,0,0,1,0,0);texture.update();return texture;}};
}
export function glowSpot(color){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const c=canvas.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,`rgba(${color},1)`);g.addColorStop(.25,`rgba(${color},.42)`);g.addColorStop(1,`rgba(${color},0)`);
  c.fillStyle=g;c.fillRect(0,0,64,64);return canvas;
}
export const spot=(c,image,x,z,radius,alpha)=>{c.globalAlpha=alpha;c.drawImage(image,x-radius,z-radius,2*radius,2*radius);c.globalAlpha=1;};
export const line=(c,points)=>{c.beginPath();points.forEach(([x,z],i)=>i?c.lineTo(x,z):c.moveTo(x,z));c.stroke();};
export function along(points,gap,visit){
  let left=gap/2;
  for(let i=1;i<points.length;i++){const [a,b]=[points[i-1],points[i]],length=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
    let t=left;for(;t<length;t+=gap)visit(a[0]+dx*t,a[1]+dz*t,dx,dz);left=t-length;}
}


// A painted sheet of sixteen cells, 1024 across, with a second one for what shines. `cellAt(column, row)` is a cell's place in it.
export const cellAt=(i,j)=>[(i*256+5)/1024,1-(j*256+251)/1024,(i*256+251)/1024,1-(j*256+5)/1024];
export function cellSheet(scene,name,seed,draw){
  const wall=finishTexture(scene,name,1024,1024),light=finishTexture(scene,name+' windows',1024,1024),c=wall.getContext(),g=light.getContext(),random=seeded(seed);
  g.fillStyle='#000';g.fillRect(0,0,1024,1024);
  const inCell=(i,j,paint)=>{for(const x of [c,g]){x.save();x.beginPath();x.rect(i*256,j*256,256,256);x.clip();x.translate(i*256,j*256);}paint();c.restore();g.restore();};
  draw({c,g,random,inCell,back(color){c.fillStyle=color;c.fillRect(0,0,256,256);}});
  wall.update();light.update();return {wall,light};
}

// A place on the curved ground: `lift` metres up, with local axes that stand straight there.
export function ground(x,z,lift){
  const up=vunit([x,Math.sqrt(R*R-x*x-z*z),z]),side=vunit(vcross(up,[0,0,1]));
  return {at:[x+up[0]*lift,up[1]*lift-groundDrop(x,z,R),z+up[2]*lift],turn:basis(side,up,vcross(side,up))};
}
export function groundSheet(B,frame,finish,area,lift,cells){
  const P=[],N=[],UV=[];
  for(let j=0;j<=cells;j++){P.push([]);N.push([]);UV.push([]);
    for(let i=0;i<=cells;i++){const x=area.x+(i/cells-.5)*area.span,z=area.z+(j/cells-.5)*area.span,g=ground(x,z,lift);P[j].push(g.at);N[j].push([g.turn[1],g.turn[4],g.turn[7]]);UV[j].push(uvOf(area,x,z));}}
  B.grid(frame,finish,P,N,UV);
}
