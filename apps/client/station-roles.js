import {vadd,vsub,vscale,basis,rotZ,rotY,IDENT,UPRIGHT,vunit,vcross,seeded,chamferRect,module,tank,truss,collectorFin,radiatorFin,mast,dish,turretPod,dockArm,bayHead,conduit,antennaFarm,loft,hullSection,rockAnchor,crescentOutline} from './station-kit.js';

// Role modules (station models plan 2.4) and faction docking heads, shared by every archetype recipe.
// A role module is built at the current builder transform: local +Y points away from its mount, local +Z toward the
// station's berth face. Each stays inside about 60 m outward and 40 m either side, so recipes can place it on a hull.
// They only use the kit's material set (hull, accent, trim, dark, collector, glow, beacon, bay; rock for mining).

// Port seeds are nearby integers, and the kit LCG's first draws barely differ for nearby seeds (1321 and 1327 built
// the same spire). Scramble the seed first (murmur3 finaliser) so every port gets its own composition.
export function seededPort(seed){let h=(seed|0)^0x9e3779b9;h=Math.imul(h^(h>>>16),0x85ebca6b);h=Math.imul(h^(h>>>13),0xc2b2ae35);h^=h>>>16;return seeded(h>>>0);}
export const MIRROR_X=basis([-1,0,0],[0,1,0],[0,0,1]);
// Basis that stands a part on a cylinder of the Z axis at polar angle a (local Y outward, local Z along the axis).
export const onHull=a=>{const up=[Math.cos(a),Math.sin(a),0],z=[0,0,1];return basis(vunit(vcross(up,z)),up,z);};
// Basis standing on a vertical (Y) cylinder at azimuth a: local Y outward (horizontal), local Z up the tower.
export const onTower=a=>{const out=[Math.sin(a),0,Math.cos(a)],z=[0,1,0];return basis(vunit(vcross(out,z)),out,z);};
const formOf=K=>K.kit.form||'plated';

// Shipyard and breakers: an open gantry frame on struts, a cradled hull section (plated forward, bare ribs aft; breakers:
// cut open, ribs broken, a cutting glow), a crane bridge with trolley and work floods.
export function yardGantry(K,f,{len=80,w=30,h=26,breakers=false,lift=10,freight=false}={}){
  const {B,m,r}=K,y0=lift,yc=y0+h/2;
  for(const sx of [-1,1])for(const sy of [-1,1])truss(K,f,[sx*w/2,y0+(sy+1)*h/2,-len/2],[sx*w/2,y0+(sy+1)*h/2,len/2],3.2,Math.round(len/8),{bar:.8});
  for(let k=0;k<=4;k++){const z=-len/2+k*len/4;
    for(const [a,b] of [[[-w/2,y0,z],[w/2,y0,z]],[[-w/2,y0+h,z],[w/2,y0+h,z]],[[-w/2,y0,z],[-w/2,y0+h,z]],[[w/2,y0,z],[w/2,y0+h,z]]])B.beam(f,m.trim,a,b,1.6,1.6);
    for(const sx of [-1,1])B.beam(f,m.dark,[sx*w*.3,0,z],[sx*w/2,y0,z],1.4,1.4);}
  // Crane bridge and trolley on the top rails.
  const cz=-len*.15+r()*len*.3;B.box(f,m.accent,[0,y0+h+1.8,cz],[w+4,2.4,4]);B.box(f,m.dark,[0,y0+h-.4,cz],[5,3,5]);
  for(const sx of [-1,1])B.beam(f,m.dark,[sx*1.2,y0+h-2,cz],[sx*1.2,yc+6,cz],.3,.3);
  B.box(f,m.beacon,[w/2+2,y0+h+3.2,cz],[1,1,1]);
  for(let k=0;k<4;k++){const z=-len/2+len*(k+.5)/4;for(const sx of [-1,1])B.box(f,m.glow,[sx*(w/2-1.5),y0+h-1.2,z],[1.6,.4,1.6]);}
  if(freight){ // bonded freight drums in cradles (New Harbor)
    for(let k=0;k<3;k++){const z=-len/2+len*(k+.5)/3;B.at(IDENT,[0,yc,z],1,()=>tank(K,f,h*.36,len/3-14,{bands:2,mat:k%2?m.accent:m.hull}));
      for(const sx of [-1,1])B.box(f,m.dark,[sx*(h*.36+2),yc,z],[3,4,len/3-10]);}
    return;
  }
  // Cradled hull section: a ship under construction (or being broken up).
  const L=len*.8,sec=t=>hullSection(w*.28*(1-.35*t*t),h*.3*(1-.25*t),12,2.3,yc);
  const plated=breakers?.35:.55,zA=-L/2,zP=zA+L*plated;
  loft(K,f,breakers?m.accent:m.hull,[0,.25,.5].map(t=>({z:zA+L*plated*t*2,pts:sec(t)})).slice(0,2).concat([{z:zP,pts:sec(.5)}]),{caps:[true,breakers]});
  for(let k=0;k<7;k++){const z=zP+2+k*(L/2-zP+zA+L/2)/7,s=sec(.5+k*.06);if(breakers&&r()<.35)continue;
    for(let i=0;i<s.length;i++){if(breakers&&r()<.25)continue;const a=s[i],b=s[(i+1)%s.length];B.beam(f,m.dark,[a[0],a[1],z],[b[0],b[1],z],.9,.9);}}
  for(const sx of [-1,1])B.beam(f,m.dark,[sx*w*.2,yc-h*.15,zP],[sx*w*.12,yc-h*.1,L/2],.9,.9);
  for(const t of [-.3,0,.3])for(const sx of [-1,1])B.beam(f,m.trim,[sx*w/2,yc,t*len],[sx*w*.24,yc,t*len],1.2,2.2);
  if(breakers){for(let i=0;i<10;i++)B.box(f,m.accent,[(r()-.5)*w*.8,y0+r()*h,(r()-.5)*len],[2+r()*5,.5,2+r()*5],r()*3);
    B.box(f,m.bay,[0,yc,zP+1],[w*.4,h*.45,.4]);B.box(f,m.glow,[w*.15,yc+h*.1,zP+1.6],[1.2,1.2,1.2]);}
  else for(let k=0;k<6;k++)B.box(f,m.bay,[(k%2?1:-1)*w*.18,yc+h*.25,zA+k*L*plated/6],[.8,.8,.8]);
}

// Refinery / foundry: vertical tank cluster on a manifold deck, heat radiator panels, glow vents; foundry adds a smelter drum.
export function refineryBlock(K,f,{foundry=false,n=6}={}){
  const {B,m,r}=K;
  B.box(f,m.dark,[0,2,0],[34,4,30]);B.box(f,m.trim,[0,4.4,0],[35,.8,31]);
  const cols=n>4?3:2;
  for(let i=0;i<n;i++){const x=(i%cols-(cols-1)/2)*11,z=(Math.floor(i/cols)-.5)*12,rad=4+r()*.8;
    B.at(UPRIGHT,[x,5+rad*.8+9,z],1,()=>tank(K,f,rad,16,{bands:2,mat:i%3===1?m.accent:m.hull}));}
  conduit(K,f,[[-16,6,-14],[-16,6,14],[16,6,14],[16,6,-14]],{r:.7});
  for(const sx of [-1,1]){const a=sx>0?0:Math.PI;
    B.at(IDENT,[sx*17,18,0],1,()=>radiatorFin(K,f,a,[1,foundry?40:30],[-12,12],{taper:.7}));}
  for(let k=0;k<3;k++)B.box(f,m.glow,[-12+k*12,4.9,15.6],[6,1.2,.3]);
  if(foundry){B.at(UPRIGHT,[0,6,0],1,()=>B.lathe(f,m.dark,[[0,0],[0,14],[2,15],[16,15],[18,12],[24,6],[24,0]],20,{tile:4}));
    B.at(UPRIGHT,[0,6,0],1,()=>B.lathe(f,m.trim,[[8,15.2],[8,15.9],[10,15.9],[10,15.2]],20,{tile:4}));
    for(let k=0;k<6;k++){const a=k*Math.PI/3;B.box(f,m.bay,[Math.cos(a)*15.3,15,Math.sin(a)*15.3],[2.2,5,2.2]);}
    B.beam(f,m.dark,[0,30,0],[0,46,0],3,3);B.box(f,m.beacon,[0,46.8,0],[1.2,1.2,1.2]);}
}

// Trade: a container rack (seeded stack of cargo pods in kit colours) on a truss cradle, with a gantry hoist.
export function cargoRack(K,f,{cols=4,rows=3,deep=2}={}){
  const {B,m,r}=K,cw=9,ch=4.2,cd=4.6;
  truss(K,f,[-cols*cw/2-2,1.5,0],[cols*cw/2+2,1.5,0],3,cols+1,{bar:.7});
  for(let c=0;c<cols;c++)for(let y=0;y<rows;y++)for(let d=0;d<deep;d++){if(r()<.18)continue;
    const M=[m.hull,m.accent,m.trim,m.collector,m.accent][Math.floor(r()*5)];
    B.box(f,M,[(c-(cols-1)/2)*cw,3.5+ch/2+y*(ch+.3),(d-(deep-1)/2)*(cd+.4)],[cw-.6,ch,cd]);
    if(r()<.3)B.box(f,m.dark,[(c-(cols-1)/2)*cw,3.5+ch/2+y*(ch+.3),(d-(deep-1)/2)*(cd+.4)+cd/2+.05],[cw*.5,ch*.6,.1]);}
  for(const sx of [-1,1])B.beam(f,m.dark,[sx*(cols*cw/2+2),1,0],[sx*(cols*cw/2+2),5+rows*(ch+.3),0],1.4,1.4);
  B.box(f,m.trim,[0,6+rows*(ch+.3),0],[cols*cw+6,1.6,2.4]);B.box(f,m.beacon,[cols*cw/2+3,7+rows*(ch+.3),0],[1,1,1]);
}

// Rescue / clinic: a row of lit isolation berths (clinic: white cross frames) and a tug cradle holding a rescue tug.
export function rescueBerths(K,f,{clinic=false,n=3}={}){
  const {B,m}=K;
  B.box(f,m.dark,[0,1.5,0],[n*14+6,3,10]);
  for(let i=0;i<n;i++){const x=(i-(n-1)/2)*14;
    module(K,f,[x,9,0],[11,11,13],{chamfer:.3});
    B.box(f,m.bay,[x,9,6.7],[7,1.4,.3]);B.box(f,m.bay,[x,9,6.75],[1.4,7,.3]);
    if(clinic){B.box(f,m.trim,[x,9,6.9],[9,9,.3]);B.box(f,m.dark,[x,9,6.95],[7.6,7.6,.2]);B.box(f,m.bay,[x,9,7.1],[6,1.6,.2]);B.box(f,m.bay,[x,9,7.1],[1.6,6,.2]);}
    B.box(f,m.beacon,[x,15.3,0],[.8,.8,.8]);}
  // Tug cradle on a short arm: U frame and a stubby tug.
  B.beam(f,m.trim,[n*7+3,3,0],[n*7+16,3,0],2,2);
  for(const sz of [-1,1])B.box(f,m.trim,[n*7+20,3,sz*5],[10,3,1.4]);
  B.box(f,m.accent,[n*7+20,3,0],[8,4,6]);B.box(f,m.hull,[n*7+20,3,4.5],[5,3,3]);B.box(f,m.glow,[n*7+20,3,6.1],[3,.8,.2]);
}

// Science: a big tracking dish on a yoke, an interferometer boom with small dishes and a sensor dome.
export function scienceArray(K,f,{big=1}={}){
  const {B,m}=K,R=9*big;
  B.box(f,m.dark,[0,2,0],[12,4,12]);B.at(UPRIGHT,[0,4,0],1,()=>B.lathe(f,m.trim,[[0,5],[2,5],[3,3.6],[3,0]],16,{tile:4}));
  B.beam(f,m.dark,[-3,7,0],[-3,14,0],1.2,1.2);B.beam(f,m.dark,[3,7,0],[3,14,0],1.2,1.2);
  B.at(basis([1,0,0],[0,.6,-.8],[0,.8,.6]),[0,15,0],1,()=>dish(K,f,R));
  truss(K,f,[-46*big,3,-6],[46*big,3,-6],2.4,12,{bar:.5});
  for(const sx of [-1,1]){B.at(basis([1,0,0],[0,0,-1],[0,1,0]),[sx*46*big,4,-6],1,()=>dish(K,f,3.2));B.box(f,m.beacon,[sx*46*big,1.5,-6],[.8,.8,.8]);}
  B.at(UPRIGHT,[14,4,8],1,()=>B.lathe(f,m.hull,[[0,4],[2,4],[4,3.2],[5.5,1.6],[6,0]],14,{tile:4}));
  B.box(f,m.glow,[14,6.2,12.1],[3,.4,.2]);mast(K,f,[-14,4,8],16);
}

// Defense: turret pods on armoured plinths along a strip.
export function defensePods(K,f,{n=3,s=1.6}={}){
  const {B,m}=K;
  for(let i=0;i<n;i++){const x=(i-(n-1)/2)*14;B.box(f,m.dark,[x,1,0],[8,2,8]);B.box(f,m.trim,[x,2.2,0],[8.6,.5,8.6]);B.at(IDENT,[x,2.4,0],1,()=>turretPod(K,f,s));}
}

// Mining: a rock anchor held by a clamp frame with drill heads bored into it and a covered conveyor back to the station.
// Built along local -Z from the mount (the rock sits behind); returns nothing.
export function miningAnchor(K,f,{R=46,seed=7,reach=70}={}){
  const {B,m}=K,cz=-reach-R*.7;
  B.at(IDENT,[0,0,cz],1,()=>rockAnchor(K,f,R,seed));
  for(const [a,e] of [[0,.2],[2.1,-.1],[4.2,.3]]){const d=[Math.cos(a)*Math.cos(e),Math.sin(e),Math.sin(a)*Math.cos(e)],tip=[d[0]*R*.75,d[1]*R*.75,cz+d[2]*R*.75],base=[d[0]*R*1.35,d[1]*R*1.35,cz+d[2]*R*1.35];
    B.beam(f,m.dark,tip,base,4,4);B.beam(f,m.hull,[base[0]*1.02,base[1]*1.02,cz+(base[2]-cz)*1.02],[d[0]*R*1.6,d[1]*R*1.6,cz+d[2]*R*1.6],8,8);
    B.beam(f,m.trim,base,[d[0]*R*1.38,d[1]*R*1.38,cz+d[2]*R*1.38],9,9);B.box(f,m.beacon,[d[0]*R*1.65,d[1]*R*1.65+5,cz+d[2]*R*1.65],[1.2,1.2,1.2]);}
  // Conveyor gallery: a ribbed box tube on a truss from the rock face to the mount, with a lit transfer head.
  const z0=cz+R*.8;B.box(f,m.hull,[0,6,(z0)/2],[6,5,-z0]);truss(K,f,[0,0,z0],[0,0,0],4,Math.max(3,Math.round(-z0/9)),{bar:.7});
  for(let z=z0+3;z<-2;z+=5)B.box(f,m.trim,[0,6,z],[7,6,.8]);
  B.box(f,m.glow,[3.05,6.6,z0/2],[.15,.6,-z0*.8]);
  B.box(f,m.accent,[0,6,z0-4],[14,12,8]);B.box(f,m.bay,[0,6,z0-8.1],[8,6,.3]);
}

// Place the archetype's role list on the sites it offers: sites [{rot, at}] in order. trade is skipped (archetypes give
// it dock arms) unless a site is left over, where it adds a cargo rack. Returns the sites used.
export function placeRoles(K,f,roles,sites,{seed=1}={}){
  const order=roles.filter(r=>r!=='trade').concat(roles.includes('trade')?['trade']:[]);let i=0;
  for(const role of order){const s=sites[i++];if(!s)break;
    K.B.at(s.rot,s.at,s.scale||1,()=>{
      if(role==='shipyard'||role==='breakers')yardGantry(K,f,{len:64,w:24,h:20,breakers:role==='breakers'});
      else if(role==='refinery'||role==='foundry')refineryBlock(K,f,{foundry:role==='foundry'});
      else if(role==='trade')cargoRack(K,f,{cols:4,rows:3,deep:2});
      else if(role==='rescue'||role==='clinic')rescueBerths(K,f,{clinic:role==='clinic'});
      else if(role==='science')scienceArray(K,f);
      else if(role==='defense')defensePods(K,f);
      else if(role==='mining')miningAnchor(K,f,{seed:seed+5,R:30,reach:40});
    });}
  return i;
}

// Faction docking head along +Z from z0 to z1, the berth face at z1, by kit form: plated kits use the recessed bay head;
// crystal (Minbari) a faceted prism with a glowing slot; organic (Vorlon) a smooth bulb with a lit iris; chitin (Shadow)
// a ribbed spined maw. Returns {front, top}.
export function factionHead(K,f,{z0,z1,W=26,H=20,style}={}){
  const {B,m}=K,form=formOf(K);
  if(form==='plated')return bayHead(K,f,{z0,z1,W,H,bw:W*.48,bh:H*.32,by:-2,depth:10,chamfer:style==='wedge'?.34:.4,taper:style==='wedge'?0:.25});
  const L=z1-z0;
  if(form==='crystal'){
    const sec=(s,y=0)=>[[0,H*s+y],[W*s*.8,H*s*.35+y],[W*s*.8,-H*s*.35+y],[0,-H*s+y],[-W*s*.8,-H*s*.35+y],[-W*s*.8,H*s*.35+y]];
    loft(K,f,m.hull,[{z:z0,pts:sec(.7)},{z:z0+L*.45,pts:sec(1)},{z:z1,pts:sec(.78)}]);
    loft(K,f,m.collector,[{z:z1-.2,pts:sec(.46)},{z:z1+.6,pts:sec(.4)}],{caps:[false,true]});
    B.box(f,m.bay,[0,0,z1+.8],[W*.7,H*.12,.4]);B.box(f,m.glow,[0,0,z1+.9],[W*.9,.5,.3]);
    for(const s of [-1,1])B.beam(f,m.glow,[s*W*.8,H*.35,z0+L*.45],[s*W*.62,H*.27,z1],.35,.35);
    return {front:z1,top:H};
  }
  if(form==='organic'){
    B.lathe(f,m.hull,[[z0,W*.6],[z0+L*.3,W],[z0+L*.75,W*.92],[z1-2,W*.6],[z1,W*.44],[z1-1,W*.3]],40,{tile:8});
    B.lathe(f,m.bay,[[z1-1.1,W*.3],[z1-1.1,W*.42]],40);B.lathe(f,m.dark,[[z1-1,W*.3],[z1-6,W*.1],[z1-6,0]],24);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;B.box(f,m.glow,[Math.cos(a)*W*.36,Math.sin(a)*W*.36,z1-.6],[1.2,1.2,.4]);}
    return {front:z1,top:W};
  }
  // chitin
  const sec=(s,y=0)=>hullSection(W*s,H*s,8,1.6,y);
  loft(K,f,m.hull,[{z:z0,pts:sec(.8)},{z:z0+L*.5,pts:sec(1)},{z:z1,pts:sec(.65)}]);
  B.box(f,m.bay,[0,0,z1+.2],[W*.5,H*.25,.4]);
  for(let i=0;i<8;i++){const a=i*Math.PI/4+Math.PI/8,c=Math.cos(a),s=Math.sin(a);
    B.at(IDENT,[c*W*.62,s*H*.62,z1-2],1,()=>B.lathe(f,m.accent,[[0,2.2],[10+i%2*6,.2]],6,{tile:4}));}
  return {front:z1,top:H};
}
// A swept blade along a polyline of centre points, faceted: each segment a hexa of width w (along side) and thickness t.
export function sweep(B,f,mat,pts,ws,ts,side){
  const sec=i=>{const p=pts[i],d=vunit(vsub(pts[Math.min(i+1,pts.length-1)],pts[Math.max(i-1,0)])),s=vunit(vsub(side,vscale(d,side[0]*d[0]+side[1]*d[1]+side[2]*d[2]))),n=vcross(d,s);return {p,s,n};};
  for(let i=0;i<pts.length-1;i++){const a=sec(i),b=sec(i+1);
    B.hexa(f,mat,(sx,sy,sz)=>{const q=sz<0?a:b,w=(sz<0?ws[i]:ws[i+1])/2,t=(sz<0?ts[i]:ts[i+1])/2;return vadd(vadd(q.p,vscale(q.s,sx*w)),vscale(q.n,sy*t));},8);}
}
export const bez=(a,c,b,n)=>Array.from({length:n+1},(_,i)=>{const t=i/n;return vadd(vadd(vscale(a,(1-t)*(1-t)),vscale(c,2*t*(1-t))),vscale(b,t*t));});

// Faction shape accents over a pressurised module at [x,y,z] of size [w,h,d] (modules run along Z, top +Y): the same
// recipe changes silhouette per faction, not just paint. Narn: bevelled armour slab, angled skirts, weapon blister.
// Drazi: bolted rib bands, a forward-swept spar fin, work floods. Centauri: gold courses, a crescent finial, amber
// gallery strip. EarthForce: rib collars, a cobra-bay cube, turret. League: coloured wrap bands and light banks. Civil and
// frontier: hazard collars, strapped cargo pods, a patch plate.
export function accentModule(K,f,[x,y,z],[w,h,d]){
  const {B,m,r}=K,id=K.kitId,top=y+h/2;
  if(id==='narn'){
    B.hexa(f,m.accent,(sx,sy,sz)=>[x+sx*(sy<0?w*.62:w*.4),top+(sy<0?-.6:2.6),z+sz*(d/2+(sy<0?1.2:-1))]);
    for(const s of [-1,1])B.hexa(f,m.accent,(sx,sy,sz)=>{const o=sx<0?w/2+.2:w/2+3.2,yy=sx<0?(sy<0?y-h*.2:top-1):(sy<0?y-h*.45:y+h*.1);return [x+s*o,yy,z+sz*(d/2-1)];});
    B.at(IDENT,[x,top+2.6,z+d*.2],1,()=>turretPod(K,f,.9));
    B.box(f,m.trim,[x,top+2.7,z-d*.25],[w*.5,.4,2]);
  }else if(id==='drazi'){
    for(let k=0;k<3;k++)B.box(f,m.trim,[x,y,z-d/2+d*(k+.5)/3],[w+1.4,h+1.4,1.6]);
    B.hexa(f,m.accent,(sx,sy,sz)=>[x+sx*(sz<0?.9:.4),top+(sy<0?0:(sz<0?5:11)),z+(sz<0?-d*.35:d*.45)+(sy<0?0:(sz<0?0:4))]);
    for(const s of [-1,1])B.box(f,m.glow,[x+s*(w/2+.2),y-h*.3,z+d*.4],[.3,1.2,2.4]);
  }else if(id==='centauri'){
    for(const t of [-.38,0,.38])B.box(f,m.trim,[x,y,z+t*d],[w+.9,h+.9,.9]);
    B.slab(f,m.trim,crescentOutline(7,10,3,8),.8,(u,v,t)=>[x+t,top+v,z+d*.2-u]);
    for(const s of [-1,1])B.box(f,m.glow,[x+s*(w/2+.12),y+h*.25,z],[.2,1.2,d*.7]);
  }else if(id==='earthforce'){
    for(const t of [-.42,.42])B.box(f,m.trim,[x,y,z+t*d],[w+1.6,h+1.6,1.6]);
    B.box(f,m.trim,[x,top+1.6,z-d*.2],[3.6,3.2,3]);if(r()<.5)B.at(IDENT,[x,top,z+d*.25],1,()=>turretPod(K,f,.9));
  }else if(id==='league'){
    B.box(f,m.collector,[x,y,z],[w+.6,h+.6,d*.22]);
    for(const s of [-1,1])for(let k=0;k<3;k++)B.box(f,m.glow,[x+s*(w/2+.35),y-h*.25+k*1.4,z],[.2,.5,d*.5]);
    B.box(f,m.accent,[x,top+.5,z-d*.3],[w*.6,1,d*.25]);
  }else if(id==='civil'||id==='frontier'){
    for(const t of [-.45,.45])B.box(f,m.trim,[x,y,z+t*d],[w+.7,h+.7,1]);
    for(let k=0;k<2;k++)B.box(f,r()<.5?m.accent:m.collector,[x+(k?-1:1)*w*.2,top+1.4,z+(r()-.5)*d*.5],[w*.32,2.8,d*.25]);
    B.box(f,m.accent,[x+w/2+.1,y+(r()-.5)*h*.4,z+(r()-.5)*d*.4],[.3,h*.35,d*.22]);
  }
}
// Spine-scale faction accent along local Z from z0 to z1 at height y (cluster spine, yard keel): Narn dorsal keel fin,
// Drazi split crest, Centauri crescent pair, League light-bank fin.
export function spineAccent(K,f,z0,z1,y){
  const {B,m}=K,id=K.kitId,L=z1-z0;
  if(id==='narn'){B.slab(f,m.accent,[[0,0],[L,0],[L*.84,L*.16],[L*.3,L*.24],[0,L*.1]],3,(u,v,t)=>[t,y+v,z0+u]);
    B.slab(f,m.trim,[[L*.1,L*.14],[L*.78,L*.2],[L*.76,L*.215],[L*.12,L*.155]],3.6,(u,v,t)=>[t,y+v,z0+u]);}
  else if(id==='drazi')for(const s of [-1,1])B.at(rotZ(s*.3),[0,0,0],1,()=>{B.slab(f,m.accent,[[0,0],[L*.8,0],[L,L*.12],[L*.2,L*.2]],2,(u,v,t)=>[t,y+v,z0+u]);B.box(f,m.beacon,[0,y+L*.14,z0+L*.98],[1.2,1.2,1.2]);});
  else if(id==='centauri')for(const s of [-1,1])B.at(rotZ(s*.5),[0,0,0],1,()=>B.slab(f,m.accent,crescentOutline(L*.4,L*.35,L*.09),2,(u,v,t)=>[t,y+v,z0+L*.55-u]));
  else if(id==='league'){B.slab(f,m.collector,[[0,0],[L,0],[L*.9,L*.12],[L*.1,L*.12]],2,(u,v,t)=>[t,y+v,z0+u]);for(let k=0;k<8;k++)B.box(f,m.glow,[0,y+L*.05,z0+L*(k+1)/9],[2.3,L*.06,.6]);}
}

// Minbari crystal keel along local Z through sections [[z, size]], n-gon cross-section, with a glowing seam on every
// facet edge (longitudinal and round each section) and raised ridge shells over the widest sections.
export function crystalKeel(K,f,secs,{n=12,flat=1.1,mat}={}){
  const {B,m}=K,poly=s=>Array.from({length:n},(_,k)=>{const a=k*2*Math.PI/n+Math.PI/n;return [Math.cos(a)*s*flat,Math.sin(a)*s];});
  loft(K,f,mat||m.hull,secs.map(([z,s])=>({z,pts:poly(s)})));
  for(let i=0;i<secs.length-1;i++){const [za,sa]=secs[i],[zb,sb]=secs[i+1],pa=poly(sa),pb=poly(sb);
    for(let k=0;k<n;k++){B.beam(f,m.glow,[pa[k][0],pa[k][1],za],[pb[k][0],pb[k][1],zb],.32,.32);
      if(i>0)B.beam(f,m.glow,[pa[k][0],pa[k][1],za],[pa[(k+1)%n][0],pa[(k+1)%n][1],za],.25,.25,[0,0,1]);}}
  const wi=secs.reduce((b,s,i)=>s[1]>secs[b][1]?i:b,0);
  for(const j of [wi-1,wi]){if(j<0||j>=secs.length-1)continue;const [za,sa]=secs[j],[zb,sb]=secs[j+1];
    for(let k=0;k<n;k+=2){const a0=k*2*Math.PI/n+Math.PI/n,a1=a0+2*Math.PI/n,P=(a,s,z,o)=>[Math.cos(a)*s*flat*o,Math.sin(a)*s*o,z];
      B.quad(f,m.collector,[P(a0,sa,za+(zb-za)*.15,1.06),P(a1,sa,za+(zb-za)*.15,1.06),P(a1,sb,zb-(zb-za)*.15,1.06),P(a0,sb,zb-(zb-za)*.15,1.06)],[Math.cos(a0+Math.PI/n),Math.sin(a0+Math.PI/n),0],[[0,0],[1,0],[1,1],[0,1]]);}}
}
export {formOf,rotZ,rotY,seeded,chamferRect,antennaFarm,dockArm,module,tank,truss,mast,dish,turretPod,conduit,collectorFin,loft,hullSection};
