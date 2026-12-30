import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder,seeded,basis,IDENT,rotY,vunit,vcross,loft,tank,truss,module,mast,dish,turretPod,bayHead,conduit,antennaFarm} from './station-kit.js';
import {kitMaterials,KITS} from './station-kit-paint.js';
import {stepped} from './build-queue.js';

// Narn Relief Anchorage (narn-port, plan 2.3): a massive armoured wedge in the G'Quan and T'Loth hull language. The
// narrow armoured prow points aft (-Z); the broad stern carries the hangar face on the berth side (+Z). A tall swept
// dorsal keel and a ventral fin stand on the spine; broad swept armour wings carry weapon blisters and, slung beneath,
// the water-tanker cradles of the relief role. Rust red and maroon armour with G'Quan fractured black fields, ochre
// chevron bands, sparse amber slit windows, white work floods on the bays, and battle scars (a torn port wing tip,
// scorch, breached plates). A sensor dish on the keel crest turns slowly (its own node). A broad cargo deck hangs on trusses under the stern:
// the tankers discharge there, and it is what tells the place from a warship. Its edge lamps are content (content/systems/station-lights.json).

const MIRROR_X=basis([-1,0,0],[0,1,0],[0,0,1]);
// Angular armour section: flat belly, wide chined shoulders, a narrower raised spine deck.
const armour=(w,h,y=0)=>[[-w*.5,y-h*.5],[w*.5,y-h*.5],[w*.92,y-h*.16],[w,y+h*.06],[w*.72,y+h*.36],[w*.28,y+h*.5],[-w*.28,y+h*.5],[-w*.72,y+h*.36],[-w,y+h*.06],[-w*.92,y-h*.16]];
const SECS=[[-178,3,5],[-150,14,18],[-112,30,34],[-60,48,50],[0,60,60],[50,66,64],[82,64,60],[96,56,52]];
const lerpSec=(z,k)=>{for(let i=1;i<SECS.length;i++)if(SECS[i][0]>=z){const a=SECS[i-1],b=SECS[i],t=(z-a[0])/(b[0]-a[0]);return a[k]+(b[k]-a[k])*t;}return SECS.at(-1)[k];};
const wAt=z=>lerpSec(z,1),hAt=z=>lerpSec(z,2);

export const buildNarnHero=stepped(function*(scene,root,material,{seed=1907}={}){
  const m=kitMaterials(scene,material,'narn'),kit=KITS.narn,r=seeded(seed);
  const B=makeStationBuilder(scene),K={B,m,kit,r};
  const sensor=new TransformNode('narn keel sensor',scene);sensor.parent=root;

  yield;
  // ---- Main wedge hull, armour belts and dorsal plate courses. ----
  loft(K,root,m.hull,SECS.map(([z,w,h])=>({z,pts:armour(w,h)})),{caps:[true,false]});
  for(const [z0,z1] of [[-128,-118],[-70,-56],[-6,6],[60,70]])
    loft(K,root,m.accent,[z0,z1].map(z=>({z,pts:armour(wAt(z)+1.6,hAt(z)+1.6)})));
  for(const [z0,z1] of [[-123.5,-122.5],[-63.5,-62.5],[64.5,65.5]])loft(K,root,m.trim,[z0,z1].map(z=>({z,pts:armour(wAt(z)+2.2,hAt(z)+2.2)})));
  yield;
  // Bevelled armour plates down the spine deck and the shoulders.
  for(let z=-140;z<86;z+=6.5){const w=wAt(z),h=hAt(z),top=h*.5;
    for(const [x,ww,mat] of [[-w*.14,w*.2,(Math.round(z/6.5))%3?m.hull:m.accent],[w*.14,w*.2,(Math.round(z/6.5))%3?m.hull:m.accent],[w*.6,w*.2,m.hull],[-w*.6,w*.2,m.hull]]){
      const y=Math.abs(x)>w*.3?h*.4:top;
      B.hexa(root,mat,(sx,sy,sz)=>[x+sx*(sy>0?ww*.42:ww*.5),y+(sy<0?-1:1.4),z+sz*(sy>0?2.4:2.9)+3.25],6);}
    // Amber slit windows on the flanks, sparse.
    if(r()<.55)for(const s of [-1,1])B.box(root,m.glow,[s*(w*.985+.2),-h*.02,z+5],[.25,.6,6+r()*3]);
  }
  for(let i=0;i<30;i++){const z=-110+r()*190,s=r()<.5?-1:1,w=wAt(z),h=hAt(z),y=-h*.3+r()*h*.4; // flank blisters and service blocks
    B.box(root,r()<.5?m.dark:m.trim,[s*(w*.96+.6),y,z],[1.8,2+r()*4,3+r()*8]);}
  for(const s of [-1,1])conduit(K,root,[[s*30,-16,-110],[s*48,-22,-60],[s*60,-26,0],[s*64,-27,50]],{r:.9,every:7});
  for(const s of [-1,1])conduit(K,root,[[s*12,18,-120],[s*18,26,-60],[s*22,31,0]],{r:.7,every:6});
  yield;
  // Prow: an armoured ram with a heavy gun mount and ring ribs.
  for(const z of [-160,-148,-136])loft(K,root,m.dark,[z-1.2,z+1.2].map(zz=>({z:zz,pts:armour(wAt(zz)+1.2,hAt(zz)+1.2)})));
  B.beam(root,m.dark,[0,-2,-178],[0,-2,-200],3,3);B.beam(root,m.trim,[0,-2,-196],[0,-2,-206],1.6,1.6);
  for(const s of [-1,1])B.at(IDENT,[s*12,5,-142],1,()=>turretPod(K,root,2.2));

  yield;
  // ---- Dorsal keel and ventral fin. ----
  const keel=[[-118,0],[70,0],[90,4],[70,30],[36,62],[6,86],[-14,92],[-30,84],[-84,30]];
  B.slab(root,m.hull,keel,9,(a,b,t)=>[t,18+b,a]);
  B.slab(root,m.accent,keel.map(([a,b])=>[a*.92+4,b*.82]),12,(a,b,t)=>[t,18+b,a]);
  for(let i=0;i<keel.length;i++){const [a0,b0]=keel[i],[a1,b1]=keel[(i+1)%keel.length];if(b0===0&&b1===0)continue;B.beam(root,m.trim,[0,18+b0,a0],[0,18+b1,a1],10,1.6,[1,0,0]);}
  for(let k=0;k<5;k++)for(const s of [-1,1])B.box(root,m.glow,[s*6.2,30+k*10,14-k*6],[.25,.6,10]);
  for(let k=0;k<5;k++)B.box(root,m.trim,[0,26+k*12,-30+k*5],[12.4,1.2,30-k*4]);
  for(let z=-104;z<60;z+=6)B.box(root,m.dark,[0,19,z],[11,2.4,1.6]); // chevron armour courses across the keel
  B.at(IDENT,[0,18+90,-8],1,()=>{antennaFarm(K,root,7,4,seed+5);});
  B.box(root,m.beacon,[0,18+96,-4],[2,2,2]);
  B.lathe(sensor,m.dark,[[0,3],[6,3]],12);
  B.at(basis([0,0,1],[0,1,0],[-1,0,0]),[4,8,0],1,()=>dish(K,sensor,9));
  B.box(sensor,m.beacon,[0,13,0],[1.2,1.2,1.2]);
  sensor.position.set(0,18+74,-30);
  yield;
  // Keel armour: bevelled plates on both faces in staggered courses, and a serrated leading edge.
  for(let row=0;row<6;row++)for(let z=-100+row*9;z<60-row*8;z+=12){const y=18+8+row*12;if(r()<.15)continue;
    for(const sd of [-1,1])B.hexa(root,row%2?m.hull:m.accent,(sx,sy,sz)=>[sd*(sy<0?6:7.3),y+sx*(sy<0?5.4:4.6),z+(row%2)*6+sz*(sy<0?5.6:4.8)],6);}
  for(let i=0;i<14;i++){const t=(i+.5)/14,a0=keel[7],a1=keel[6],z=-84+t*54,y=18+30+t*54;B.hexa(root,m.dark,(sx,sy,sz)=>[sx*2.2,y+sy*1.6,z+(sz<0?0:-5)+(sy>0?-2:0)]);}
  yield;
  // Armour skirts along both chines: angled plates with dark gaps and a weapon blister every few plates.
  for(const sd of [-1,1])for(let z=-136;z<90;z+=10){const w=wAt(z+5),h=hAt(z+5);
    B.hexa(root,(z/10)%3?m.hull:m.accent,(sx,sy,sz)=>[sd*(w+(sx>0?2.6:-.4)-(sy>0?0:1.8)),h*.06+sy*h*.12+(sx>0?-1:0),z+5+sz*4.4],6);
  }
  for(const [z,x] of [[-80,22],[-30,32],[20,38],[60,42]])for(const sd of [-1,1])B.at(IDENT,[sd*x,hAt(z)*.42+1.4,z],1,()=>turretPod(K,root,1.8));
  const ventral=[[-90,0],[40,0],[20,-34],[-30,-48],[-60,-30]];
  B.slab(root,m.hull,ventral,8,(a,b,t)=>[t,-22+b,a]);
  for(let i=1;i<ventral.length;i++)B.beam(root,m.trim,[0,-22+ventral[i-1][1],ventral[i-1][0]],[0,-22+ventral[i][1],ventral[i][0]],9,1.4,[1,0,0]);

  yield;
  // ---- Armour wings (port torn at the tip), weapon blisters, tanker cradles. ----
  for(const side of [1,-1])B.at(side>0?IDENT:MIRROR_X,[0,0,0],1,()=>{
    const torn=side<0;
    const wing=torn?[[48,-72],[118,-14],[176,46],[184,60],[174,66],[186,78],[176,92],[188,104],[172,120],[110,100],[48,92]]
                   :[[48,-72],[120,-12],[196,66],[206,116],[176,128],[110,100],[48,92]];
    B.slab(root,m.hull,wing,18,(a,b,t)=>[a,-12+t,b]);
    B.slab(root,m.dark,wing.map(([a,b])=>[48+(a-48)*.94,b*.96+2]),4,(a,b,t)=>[a,-23+t,b]);
    for(let x=64;x<190;x+=16)B.beam(root,m.dark,[x,-22,-60+(x-48)*.9],[x,-22,Math.min(96+(x-48)*.25,124)],2.4,3.4); // under-wing ribs
    // Painted chevrons as deliberate bands: ivory V marks pointing outboard across the wing.
    for(const [x0,z0] of [[78,20],[118,52]])for(const dz of [-1,1])B.beam(root,m.trim,[x0,-2+2.1,z0],[x0+22,-2+2.1,z0+dz*16],2.2,.3,[0,1,0]);
    const cx=wing.reduce((s,p)=>s+p[0],0)/wing.length,cz=wing.reduce((s,p)=>s+p[1],0)/wing.length;
    const inner=wing.map(([a,b])=>[cx+(a-cx)*.86,cz+(b-cz)*.86]);
    B.slab(root,m.accent,inner,4,(a,b,t)=>[a,-2+t,b]);
    for(let i=0;i<wing.length-1;i++){const [a0,b0]=wing[i],[a1,b1]=wing[i+1];if(a0<50&&a1<50)continue;B.beam(root,m.trim,[a0,-10,b0],[a1,-10,b1],1.8,6,[0,1,0]);B.beam(root,m.dark,[a0,-14.5,b0],[a1,-14.5,b1],2.4,3,[0,1,0]);}
    // Bevelled armour plates in rows over the wing (G'Quan stern wing), with dark gaps.
    for(let x=58;x<186;x+=9)for(let z=-56;z<124;z+=10.5){
      const inside=([px,pz])=>{let c=false;for(let i=0,j=inner.length-1;i<inner.length;j=i++){const [ax,az]=inner[i],[bx,bz]=inner[j];if((az>pz)!==(bz>pz)&&px<(bx-ax)*(pz-az)/(bz-az)+ax)c=!c;}return c;};
      if(!inside([x,z])||!inside([x+8,z+9.5])||!inside([x+8,z])||!inside([x,z+9.5])||r()<.1)continue;
      const ht=1+r()*1.2;B.hexa(root,r()<.3?m.accent:m.hull,(sx,sy,sz)=>[x+4+sx*(sy>0?3.3:3.9),(sy<0?0:ht),z+4.75+sz*(sy>0?4:4.6)],6);
      if(r()<.06)B.box(root,m.dark,[x+4,ht+.6,z+4.75],[2.4,1.2,3]);}
    // Plate courses across the wing, chevron bands near the root, slit windows on the leading edge.
    for(let k=0;k<6;k++){const x=62+k*20;B.box(root,k%2?m.hull:m.trim,[x,.6,(-60+(x-48)*.85+96)/2+8],[3,1.4,Math.max(20,140-(x-48)*1.1)]);}
    for(let k=0;k<8;k++){const t=k/8,x=56+t*120,z=-62+t*114;B.box(root,m.glow,[x,-10,z-1.6],[5,.5,.3],0);}
    // Weapon blisters along the wing, top and bottom, and a heavy turret at the tip.
    for(const [x,z] of [[90,10],[130,40],[160,80]])for(const up of [1,-1])B.at(up>0?IDENT:basis([1,0,0],[0,-1,0],[0,0,-1]),[x,up>0?-4:-16,z],1,()=>{
      B.at(basis([1,0,0],[0,0,-1],[0,1,0]),[0,0,0],1,()=>B.lathe(root,m.dark,[[0,6],[2.4,5.4],[4.4,3.6],[5.4,0]],14));
      for(const dx of [-1.4,1.4])B.beam(root,m.trim,[dx,3,0],[dx,3,-12],.9,.9);});
    if(!torn)B.at(IDENT,[190,2,104],1,()=>turretPod(K,root,3));
    // Battle scars: breached plates (dark holes with bent plates) and scorched patches.
    for(let i=0;i<(torn?6:2);i++){const x=110+r()*60,z=40+r()*50;B.box(root,m.dark,[x,2.1,z],[6+r()*6,.4,5+r()*5]);
      B.hexa(root,m.hull,(sx,sy,sz)=>[x+sx*3+sy*.6,2.4+(sx>0?2.2:0)+sy*.3,z+5+sz*2.4]);}
    // Water-tanker cradles slung under the wing: frames, clamp arms, a tanker in each, open to the berth side.
    for(const [x,len] of [[96,62],[150,48]]){
      const zc=50+(x-96)*.5,yc=-40;
      for(const dz of [-len*.32,0,len*.32]){
        B.beam(root,m.dark,[x-12,-16,zc+dz],[x-12,yc-10,zc+dz],2,2);B.beam(root,m.dark,[x+12,-16,zc+dz],[x+12,yc-10,zc+dz],2,2);
        B.beam(root,m.trim,[x-12,yc-10,zc+dz],[x+12,yc-10,zc+dz],2.2,2.2);
        for(const s of [-1,1])B.beam(root,m.trim,[x+s*12,yc-4,zc+dz],[x+s*8.4,yc-2,zc+dz],1.4,1.4);
      }
      for(const s of [-1,1])B.beam(root,m.dark,[x+s*12,-16,zc-len*.36],[x+s*12,-16,zc+len*.36],2,2);
      B.at(IDENT,[x,yc,zc],1,()=>tank(K,root,8,len*.72,{bands:4,mat:x<120?m.trim:m.hull}));
      module(K,root,[x,yc+2,zc+len*.5+6],[10,9,12],{chamfer:.3});
      B.box(root,m.bay,[x,yc+12,zc+len*.42],[2,1.2,2]);B.box(root,m.bay,[x,yc-12,zc+len*.42],[2,1.2,2]);
    }
    // Wing root fairing.
    B.hexa(root,m.hull,(sx,sy,sz)=>[sx<0?40:58,-10+sy*(sx<0?14:8),sz<0?-80:94]);
  });

  yield;
  // ---- Stern hangar face (berth side): main bay head and two side hangar slits with white floods. ----
  bayHead(K,root,{z0:78,z1:130,W:38,H:24,bw:20,bh:9,by:-2,depth:12,chamfer:.28,taper:.12,sideModules:false});
  B.fan(root,m.dark,armour(56,52).map(([x,y])=>[x*.97,y*.97,96.2]),[0,0,1]);
  for(const s of [-1,1]){
    const x=s*52;
    B.box(root,m.dark,[x,-6,96.6],[16,8,1]);
    B.box(root,m.trim,[x,-1.4,97.4],[18,1.2,1.2]);B.box(root,m.trim,[x,-10.6,97.4],[18,1.2,1.2]);
    for(let k=0;k<4;k++)B.box(root,m.bay,[x-6+k*4,-1.8,98.2],[1.4,.8,.6]);
    for(const dx of [-10,10])B.box(root,m.dark,[x+dx,6,98],[3,3,3]),B.box(root,m.bay,[x+dx,6,99.6],[2,2,.3]);
    for(let k=0;k<3;k++)B.box(root,m.glow,[s*(30+k*7),18,96.8],[4,.5,.3]);
  }
  for(const s of [-1,1])B.at(IDENT,[s*30,26,104],1,()=>turretPod(K,root,2.4));
  mast(K,root,[24,28,94],20);
  B.at(IDENT,[-26,28,84],1,()=>antennaFarm(K,root,8,6,seed+9));

  yield;
  // ---- Cargo deck under the stern (its top at y -60, never forward of the bay): landing spots, stores, a control cabin and a crane. ----
  const top=-60,[z0,z1]=[46,131],W=126;
  B.box(root,m.dark,[0,top-2,(z0+z1)/2],[W*2,4,z1-z0]);
  for(const z of [z0,z1])B.box(root,m.trim,[0,top-1.6,z],[W*2+2,5,1.6]);
  for(const s of [-1,1])B.box(root,m.trim,[s*W,top-1.6,(z0+z1)/2],[1.6,5,z1-z0]);
  for(let x=-112;x<=112;x+=16)B.box(root,m.dark,[x,top-5,(z0+z1)/2],[2.4,3,z1-z0-4]);
  for(const z of [62,88.5,115])B.box(root,m.dark,[0,top-7,z],[W*2-8,2,3]);
  for(let x=-108;x<=108;x+=24)B.box(root,m.trim,[x,top+.08,(z0+z1)/2],[.3,.2,z1-z0-3]);// plate seams
  for(const s of [-1,1]){
    for(const z of [62,90])truss(K,root,[s*40,top,z],[s*40,-24,z],7,3,{bar:1.3});
    truss(K,root,[s*116,top,70],[s*116,-22,70],7,3,{bar:1.3});
    B.beam(root,m.dark,[s*44,top,62],[s*76,-22,62],2,2);B.beam(root,m.dark,[s*44,top,90],[s*76,-22,90],2,2);
    for(const x of [96])B.beam(root,m.trim,[s*x,-50,60],[s*(x-7),top,66],1.6,1.6);// discharge hose
    // A landing spot: a square of paint with a dark cross.
    for(const [a,b,w,d] of [[-11,0,1,23],[11,0,1,23],[0,-11,23,1],[0,11,23,1]])B.box(root,m.trim,[s*68+a,top+.2,112+b],[w,.4,d]);
    B.box(root,m.accent,[s*68,top+.2,112],[13,.3,1.6]);B.box(root,m.accent,[s*68,top+.2,112],[1.6,.3,13]);
  }
  for(let i=0;i<34;i++){// stores in stacks, never on the spots or in front of the cabin
    const s=i%2?1:-1,x=s*(88+Math.floor(r()*4)*8.5),z=100+Math.floor(r()*4)*7,level=r()<.35?1:0;
    B.box(root,[m.accent,m.trim,m.dark,m.hull][Math.floor(r()*4)],[x,top+2.2+level*4.3,z],[7.8,4.1,5.4]);
  }
  module(K,root,[-14,top+6,78],[26,12,18],{chamfer:.16});
  B.box(root,m.dark,[-14,top+13.2,78],[18,2.4,12]);
  for(let k=0;k<6;k++)for(const y of [4.5,8.5])B.box(root,m.glow,[-24+k*4,top+y,87.6],[2.4,1.5,.4]);
  for(const s of [-1,1])for(let k=0;k<4;k++)B.box(root,m.glow,[-14+s*13.2,top+8.5,72+k*4],[.4,1.5,2.4]);
  B.beam(root,m.trim,[18,top,96],[18,top+24,96],2.6,2.6);B.beam(root,m.trim,[8,top+24,96],[52,top+24,96],2,2.4);
  B.beam(root,m.dark,[18,top+30,96],[50,top+25,96],.7,.7);B.beam(root,m.dark,[44,top+23,96],[44,top+9,96],.4,.4);B.box(root,m.accent,[44,top+7,96],[7,4,5]);
  yield;
  // Rows of lit cabins along the wing edges and the foot of the keel: people live here.
  for(const s of [-1,1])for(let k=0;k<15;k++)if(k%5!==4)B.box(root,m.glow,[s*6.4,25,-86+k*9],[.4,1.6,4.6]);
  for(const s of [-1,1])for(let k=0;k<11;k++)B.box(root,m.glow,[s*(66+k*9.4),-24.8,k%2?98.6:97],[4.2,1.7,.5]);

  const meshes=yield* B.buildSteps();
  return {meshes,rotating:[sensor],animate(t){sensor.rotation.y=t*.25;m.blink(t);},
    detail:{target:[0,-2,128],dir:[.45,.2,1],dist:120}};
});
