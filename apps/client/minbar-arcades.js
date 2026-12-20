import {vadd,vsub,vunit,vscale,vcross,rotY} from './station-kit.js';

const front=[0,0,1];
const blend=(p,q,t)=>vadd(vscale(p,1-t),vscale(q,t));
const cubic=([a,b,c,d],t)=>a.map((v,k)=>v*(1-t)**3+3*b[k]*t*(1-t)**2+3*c[k]*t*t*(1-t)+d[k]*t**3);

// Curved structural members. Control points carry a fourth coordinate, the local
// half-width. Each spar has a rounded, lenticular section and tapers into its support.
export function makeArcades(B,root,m){
  function sweep(points,mat=m.pearl,steps=24,thickness=.58,side=front,slices=8){
    const P=[],N=[],UV=[];
    for(let i=0;i<=steps;i++){
      const t=i/steps,p=cubic(points,t),r=p[3],tangent=vunit(vsub(cubic(points,t+.001),cubic(points,t-.001)));
      const x=vunit(vcross(side,tangent)),y=vcross(tangent,x),row=[],normals=[],coords=[];
      for(let k=0;k<=slices;k++){
        const a=2*Math.PI*k/slices,c=Math.cos(a),s=Math.sin(a);
        row.push(vadd(p,vadd(vscale(x,r*c),vscale(y,r*s*thickness))));
        normals.push(vunit(vadd(vscale(x,c),vscale(y,s/thickness))));
        coords.push([t,k/slices]);
      }
      P.push(row);N.push(normals);UV.push(coords);
    }
    B.grid(root,mat,P,N,UV);
    for(const i of [0,steps])if(points[i?3:0][3]>.2)B.fan(root,mat,P[i].slice(0,-1),vunit(vsub(P[i][0],P[i?i-1:1][0])));
  }
  // Rib with an inset dark flute and fine precious-metal ridge following its crown.
  function rib(points,steps=30,side=front){
    sweep(points,m.pearl,steps,.56,side,10);
    for(const [offset,width,mat] of [[.52,.135,m.shadow],[.59,.042,m.gold]]){
      const raised=points.map(p=>[...vadd(p,vscale(side,p[3]*offset)),p[3]*width]);
      sweep(raised,mat,steps,.7,side,5);
    }
  }
  // Airy spandrels between a flying buttress and its lower chord. Each fork
  // leaves an open arch and widens where the load transfers into the chord.
  function bridge(top,bottom,n=6){
    rib(top,26);
    sweep(bottom,m.edge,24,.65);
    const at=(path,t,w)=>[...cubic(path,t).slice(0,3),w];
    for(let k=1;k<n;k++){
      const t=k/n;
      for(const s of [-1,1]){
        const join=at(bottom,t,1.55),end=at(top,t+s*.83/n,.33);
        sweep([join,[...blend(join,at(top,t,0),.73),1.3],at(top,t+s*.16/n,1.8),end],m.pearl,8,.63,front,5);
      }
      const light=at(bottom,t,0);
      B.box(root,m.lamp,light.slice(0,3),[1.3,1.8,3.5]);
    }
  }
  // Pointed arches have curved shoulders and a cusp. Return a single outline
  // so the sill, recessed reveal and glass all meet at the same vertices.
  function opening(x,y,z,w,h,steps=8){
    const half=s=>Array.from({length:steps+1},(_,i)=>cubic([
      [x+s*w,y,z],[x+s*w*1.04,y+h*.49,z],[x+s*w*.85,y+h*.69,z],[x,y+h,z]
    ],i/steps));
    return [...half(-1),...half(1).reverse().slice(1)];
  }
  function link(a,b,mat,centre,inward=false,face=false){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length,q=[a[i],a[j],b[j],b[i]],dir=vsub(blend(q[0],q[2],.5),centre);
      const u=i*.13;
      B.quad(root,mat,q,face?front:inward?vscale(dir,-1):dir,[[u,0],[u+.13,0],[u+.13,1],[u,1]]);
    }
  }
  function tracery(x,y,z,w,h,r,mat){
    for(const s of [-1,1])sweep([[x+s*w,y,z,r],[x+s*w*1.04,y+h*.49,z,r*.62],
      [x+s*w*.85,y+h*.69,z,r*.54],[x,y+h,z,r*.32]],mat,9,.9,front,5);
  }
  function window(x,y,z,w,h,mat){
    if(mat!==m.glass){B.fan(root,mat,opening(x,y,z,w,h,4),front);return;}
    const outline=opening(x,y,z,w,h);
    for(let k=0;k<8;k++){
      const q=[outline[k],outline[k+1],outline[15-k],outline[16-k]];
      B.quad(root,mat,q,front,q.map(p=>[.5+(p[0]-x)/(2*w),(p[1]-y)/h]));
    }
  }
  // Each hall vault is partly buried in a facet. The exposed sides are structural
  // walls running back into the mineral. Light escapes through three nested arcades.
  function hall(pos,yaw,w,h,depth,count){
    B.at(rotY(yaw),pos,1,()=>{
      const arch=(size,z)=>opening(0,0,z,w*size,h*size,12);
      const outer=t=>arch(1+.13*t,-t*depth);
      for(const [a,b,mat] of [[0,.06,m.shadow],[.06,.18,m.frieze],[.18,.4,m.shadow],[.4,.52,m.frieze],[.52,1,m.shadow]])
        link(outer(b),outer(a),mat,[0,h*.4,-depth*.5]);
      // Stepped reveals wrap over the outer vault. Between them, the roof
      // alternates pale supporting bows with dark channels lit from below.
      for(const f of [.18,.41,.69]){
        tracery(0,0,-f*depth,w*(1.01+.13*f),h*(1.01+.13*f),w*.038,m.pearl);
      }
      for(const s of [-1,1]){
        for(let k=1;k<=6;k++){
          const t=k/7,p=[s*w*(1.013+t*.13),h*.12,-t*depth];
          B.beam(root,m.lamp,p,vadd(p,[0,h*.065,0]),.7,.7);
        }
      }
      link(arch(1,0),arch(.86,-2.4),m.pearl,[0,h*.45,-6],false,true);
      link(arch(.86,-2.4),arch(.84,-5),m.gold,[0,h*.4,0],true);
      B.fan(root,m.void,arch(.84,-5),front);
      window(0,1,-4.8,w*.76,h*.81,m.glass);
      for(let k=-2;k<=2;k++){
        const size=1-Math.abs(k)*.22;
        window(k*w*.272,1,-4.5,w*.115,h*.69*size,m.shadow);
        window(k*w*.272,1,-4.3,w*.083,h*.65*size,m.gold);
        window(k*w*.272,1,-4.1,w*.063,h*.62*size,m.glass);
      }
      for(const [factor,r,mat,z] of [[1,.092,m.pearl,.1],[.90,.027,m.gold,.3],[.79,.024,m.edge,-2.2],[.55,.027,m.gold,-2.5]])
        tracery(0,0,z,w*factor,h*factor,w*r,mat);
      for(let tier=0;tier<2;tier++){
        const span=w*(tier?.66:.94),Y=tier?h*.165:0,Z=tier?-1.5:1.5;
        const step=2*span/count;
        for(let i=0;i<count;i++){
          const x=-span+(i+.5)*step,ht=Math.min(h*.17,step*1.65)*(1-.32*(x/span)**2);
          window(x,Y,Z,step*.47,ht,m.shadow);
          window(x,Y,Z+.08,step*.31,ht*.88,i%5===2?m.ice:m.lamp);
          window(x,Y,Z+.16,step*.21,ht*.74,m.gold);
          window(x,Y,Z+.24,step*.12,ht*.64,m.lamp);
        }
        for(const s of [-1,1]){
          sweep([[0,Y,Z,1.2],[s*span*.49,Y,Z,1.3],[s*span*.94,Y,Z-1,1.1],[s*span*1.45,Y+h*(tier?.032:.012),Z-depth*.49,.12]],m.edge,12,2.5);
        }
      }
      for(const s of [-1,1]){
        sweep([[0,-1,2,w*.083],[s*w*.66,-1,3,w*.11],[s*w*1.39,-1,-1,w*.055],[s*w*1.94,1,-depth*.47,.08]],m.shadow,14,1.8);
        sweep([[s*w*1.38,0,-depth*.2,.1],[s*w*.56,-1,2,w*.12],[s*w*.42,-h*.24,-depth*.27,w*.10],[s*w*.29,-h*.48,-depth,.1]],m.pearl,14);
      }
    });
  }

  function dock(){
    const z=133;
    // A vaulted portal enclosed by the paired forward crystals. The back wall,
    // receding arches, ceiling ribs and approach markers are separate surfaces.
    const rim=(w,h,d,y=-13)=>opening(0,y,z+d,w,h,16);
    const roof=t=>rim(35+t*10,64+t*16,-3-61*t,-18-t);
    for(const [a,b,mat] of [[0,.12,m.shadow],[.12,.25,m.frieze],[.25,.47,m.shadow],[.47,.62,m.frieze],[.62,1,m.shadow]])
      link(roof(b),roof(a),mat,[0,5,z-30]);
    for(const t of [.12,.25,.47,.62]){
      tracery(0,-18-t,z-3-61*t,35.4+t*10,64.5+t*16,1.15,m.pearl);
    }
    link(rim(35,64,-3,-18),rim(30,52,2,-15),m.pearl,[0,6,z-10],false,true);
    tracery(0,-16,z+1.2,32,57,1.35,m.edge);
    tracery(0,-16,z+2.4,30,53,.65,m.shadow);
    link(rim(30,52,2,-15),rim(26,44,0),m.gold,[0,6,z-10],false,true);
    link(rim(29,50,2.1,-14),rim(27,46,1.4,-13.6),m.frieze,[0,6,z-10],false,true);
    link(rim(26,44,0),rim(19,34,-26,-10),m.void,[0,5,z-15],true);
    B.fan(root,m.void,rim(19,34,-26,-10),front);
    for(let k=0;k<5;k++){
      const t=k/4;
      tracery(0,-13+3*t,z-25*t,26-7*t,44-10*t,1.15,k===0?m.ice:m.shadow);
      tracery(0,-13+3*t,z-25*t+.45,25-7*t,43-10*t,.32,k%2?m.gold:m.guide);
    }
    for(let k=-3;k<=3;k++){
      const x=k*4.1;
      window(x,-9,z-25.6,1.7,26-3.3*Math.abs(k),m.glass);
      window(x,-9,z-25.4,1.05,19-2.5*Math.abs(k),m.lamp);
    }
    for(const s of [-1,1]){
      sweep([[0,-15,154,1.9],[s*26,-15,154,2.3],[s*46,-13,129,3.8],[s*74,-5,85,.12]],m.edge,18,1.8);
      sweep([[s*29,-15,131,5],[s*44,27,124,6],[s*7,42,119,4],[0,67,81,.2]],m.pearl);
      for(let i=0;i<11;i++){
        const t=i/10;
        B.box(root,m.guide,[s*(9+t*6),-8.25-t*3.45,108+45*t],[1.1,.34,2.2]);
      }
    }
    for(const s of [-1,1]){
      // Recessed access galleries and illuminated threshold teeth flank the lane.
      for(let i=0;i<8;i++){
        const t=i/8,x=s*(18.5+6*t),d=108+25*t;
        B.beam(root,m.gold,[x,-8,d],[x,-4,d],.4,.4);
        B.box(root,m.lamp,[x,-3.8,d],[.65,.85,1.15]);
      }
      for(let i=0;i<7;i++){
        const t=i/6,X=s*(10+4*t),Y=-8.68-t*3.31,Z=109+t*43;
        B.beam(root,m.shadow,[X*.22,Y,Z],[X*.83,Y,Z-1],.27,.25);
        B.beam(root,m.ice,[X*.37,Y+.09,Z-.25],[X*.5,Y+.09,Z-.47],.21,.24);
      }
      sweep([[s*17,-13,153,.4],[s*32,-15,142,2.8],[s*24,-8,135,1.9],[s*28,7,131,.3]],m.gold,14);
      sweep([[s*22,-14,154,.2],[s*39,-12,137,3.7],[s*30,6,134,1.9],[s*23,24,132,.12]],m.pearl,16);
    }
    B.hexa(root,m.void,(sx,sy,sz)=>[sx*(sz>0?18:32),-12.05+sy*1.3-sz*1.8,130+sz*24]);
    // Tight luminous lip at the outer end of the keel, over the arrival apron.
    B.beam(root,m.shadow,[-18,-13.65,154],[18,-13.65,154],1,1.65);
    B.beam(root,m.ice,[-16,-13.45,154.6],[16,-13.45,154.6],.28,.32);
    for(let k=-1;k<=1;k++)B.beam(root,k===0?m.gold:m.edge,[k*11,-8.6,107],[k*16,-12.1,154],.36,.36);
  }
  return {rib,sweep,hall,dock,bridge};
}
