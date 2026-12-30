import {makeStationBuilder,rotY,vunit} from './station-kit.js';
import {ground} from './site-kit.js';

// A builder for the buildings of a landing site: one mesh, one painted sheet, each vertex tinted. `cells` of the sheet are [u0, v0, u1, v1].
// Every shape stands on y = 0 of the current place (`stand`), and is centred on it.
export function createMasonry(scene,root,finish){
  const B=makeStationBuilder(scene),colors=[];let tint=[1,1,1];
  const shade=(count,k)=>{for(let i=0;i<count;i++)colors.push(tint[0]*k,tint[1]*k,tint[2]*k,1);};
  const at=([u0,v0,u1,v1],u,v)=>[u0+(u1-u0)*u,v0+(v1-v0)*v];
  const quad=(q,out,cell,k=1)=>{B.quad(root,finish,q,out,[at(cell,0,0),at(cell,1,0),at(cell,1,1),at(cell,0,1)]);shade(4,k);};
  // One side of a building from foot a-b to top c-d (a, b, c, d run round it), the painted cell repeated in `bays` by `floors`.
  const side=([a,b,c,d],out,cell,bays=1,floors=1,k=1)=>{
    const p=(u,v)=>[0,1,2].map(i=>(a[i]*(1-u)+b[i]*u)*(1-v)+(d[i]*(1-u)+c[i]*u)*v);
    for(let i=0;i<bays;i++)for(let j=0;j<floors;j++)quad([p(i/bays,j/floors),p((i+1)/bays,j/floors),p((i+1)/bays,(j+1)/floors),p(i/bays,(j+1)/floors)],out,cell,k*(.86+.14*(j+1)/floors));
  };
  const ring=(w,d,y)=>[[-w/2,y,d/2],[w/2,y,d/2],[w/2,y,-d/2],[-w/2,y,-d/2]],outs=[[0,0,1],[1,0,0],[0,0,-1],[-1,0,0]];
  const flat=(w,d,y,cell,k)=>quad(ring(w,d,y),[0,1,0],cell,k);
  // Walls that lean in: `lean` is the top's share of the foot. With `roof` the top is closed.
  const block=(w,d,y0,y1,{wall,roof,lean=1,bay=0,floor=0,k=1})=>{
    const low=ring(w,d,y0),high=ring(w*lean,d*lean,y1);
    for(let i=0;i<4;i++){const j=(i+1)%4,wide=i%2?d:w;side([low[i],low[j],high[j],high[i]],outs[i],wall,bay?Math.max(1,Math.round(wide/bay)):1,floor?Math.max(1,Math.round((y1-y0)/floor)):1,k);}
    if(roof)flat(w*lean,d*lean,y1,roof,k);
  };
  // What is left of a block: walls broken off at uneven heights with the dark inside showing, and rubble on the floor.
  const ruin=(w,d,y0,y1,random,{wall,inside,rubble,lean=1,keep=.55,cut=5,k=1})=>{
    const low=ring(w,d,y0);
    for(let i=0;i<4;i++){const j=(i+1)%4,wide=i%2?d:w,n=Math.max(2,Math.round(wide/cut)),tops=Array.from({length:n+1},()=>random()<.16?.06:Math.min(1,keep*(.45+1.15*random())));
      const p=(t,h)=>{const s=1-(1-lean)*h;return [(low[i][0]*(1-t)+low[j][0]*t)*s,y0+(y1-y0)*h,(low[i][2]*(1-t)+low[j][2]*t)*s];};
      for(let c=0;c<n;c++){const q=[p(c/n,0),p((c+1)/n,0),p((c+1)/n,tops[c+1]),p(c/n,tops[c])],[u0,v0,u1,v1]=wall,part=[u0+(u1-u0)*(c%3)/3,v0,u0+(u1-u0)*((c%3)+1)/3,v0+(v1-v0)*Math.max(.2,(tops[c]+tops[c+1])/2)];
        quad(q,outs[i],part,k*.8);quad(q,outs[i].map(v=>-v),inside,k*.5);}
    }
    heap(w*.94,d*.94,(y1-y0)*.16+.4,random,rubble,k*.8,y0);
  };
  // A low, uneven mound.
  const heap=(w,d,h,random,cell,k=1,y=0)=>{
    const n=3,p=[];for(let j=0;j<=n;j++){p.push([]);for(let i=0;i<=n;i++){const edge=i===0||j===0||i===n||j===n;p[j].push([(i/n-.5)*w*(edge?1:.9),y+(edge?0:h*(.5+random())),(j/n-.5)*d]);}}
    for(let j=0;j<n;j++)for(let i=0;i<n;i++)quad([p[j+1][i],p[j+1][i+1],p[j][i+1],p[j][i]],[(i-1)*.4,1,(j-1)*.4],cell,k*(.75+.4*random()));
  };
  // Round walls through [radius, height] points, closed by the last one if it comes to 0. `from`, `to` leave part of the circle out.
  const drum=(profile,cell,{seg=14,wrap=1,from=0,to=1,k=1}={})=>{
    for(let j=1;j<profile.length;j++){const [r0,y0]=profile[j-1],[r1,y1]=profile[j],rise=y1-y0,run=r0-r1;
      for(let i=Math.round(seg*from);i<Math.round(seg*to);i++){const a=i/seg*2*Math.PI,b=(i+1)/seg*2*Math.PI,m=(a+b)/2,u=(i*wrap/seg)%1,[u0,v0,u1,v1]=cell,part=[u0+(u1-u0)*u,v0,u0+(u1-u0)*Math.min(1,u+wrap/seg),v1];
        const p=(t,r,y)=>[r*Math.sin(t),y,r*Math.cos(t)];quad([p(a,r0,y0),p(b,r0,y0),p(b,Math.max(r1,.01),y1),p(a,Math.max(r1,.01),y1)],vunit([rise*Math.sin(m),run,rise*Math.cos(m)]),part,k*(.8+.2*j/(profile.length-1)));}}
  };
  return {
    quad,side,flat,block,ruin,heap,drum,
    paint(r,g=r,b=r){tint=[r,g,b];},
    // Stand something at a place of the site: on the curved ground at (x, z), sunk by `sink` metres so no foot shows, turned by `turn`.
    stand(x,z,turn,draw,sink=1){const g=ground(x,z,-sink);B.at(g.turn,g.at,1,()=>B.at(rotY(turn),[0,0,0],1,draw));},
    move(x,y,z,draw,turn=0){B.at(rotY(turn),[x,y,z],1,draw);},
    vertices:()=>colors.length/4,
    build(name){const mesh=B.build()[0];if(!mesh)return null;mesh.name=name;mesh.setVerticesData('color',new Float32Array(colors));return mesh;},
  };
}
