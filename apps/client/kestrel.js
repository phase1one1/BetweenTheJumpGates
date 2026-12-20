import {hullBuilder,sectionAt,SIDES,ATLAS} from './original-hull-kit.js';

// Kestrel escort and its raider conversion (polish 2026-12-04). Silhouette job: a gun-forward light fighter. A long
// chined fuselage ends in a keel gun housing and barrel shroud; a framed, angular canopy; cranked, slightly drooped
// wings carry two boxy drive nacelles with outward-canted tail fins. Deliberately neither a Starfury (no cross arms,
// no four engine pods) nor a Thunderbolt (no blended lifting body). Game metres, bow toward +Z.
// Envelope (28.5 x 17.4 x 5.3 m) and anchors unchanged: sim boxes (ship-boxes.mjs kestrel), keel gun [0,-.85,15.1],
// wing rack [±3.3,-.38,3], drive apertures [±5.1,-.105,-13.52] (ship-effects.js), retrofit [-9.18,-.35,-4.36] with
// its strut contact on the wing.
// Escort paint: grey-white plates, darker belly, muted ochre outer wing panels, a small registry on the nacelles.
// Raider paint (canon raiders): mismatched salvaged panels on the upper hull, rust outer wing panels, crude red trim
// on the outer leading edges, the nacelles and a band round the nose. No registry.

const BODY=[[-12.4,2,-1.75,.9,.5],[-9,3.4,-1.75,1.85,.7],[-1,3.3,-1.6,2.1,.7],[5,2.3,-1.25,1.55,.6],[9.2,1.5,-1,.9,.45],[12.2,.95,-.85,.45,.3],[14,.6,-.75,.15,.2]];
const CANOPY=[[-4,1.6,1.6,2.32,.4],[-1.4,1.54,1.8,3,.5],[3,1.24,1.7,2.84,.45],[7,.7,1.2,1.48,.25]];
const NACELLE=[[-13,1.4,-1.35,1.15,.45],[-10.6,1.55,-1.5,1.52,.5],[-3,1.27,-1.12,1.1,.45],[.5,.77,-.75,.64,.3]];
const PLAN=[[2,4],[6.1,-.55],[8.7,-8.1],[6.5,-8.7],[2,-6]];            // wing planform (x, z), root to tip
const DROOP=-.16;                                                        // anhedral, radians (sim fin -.24, kept within the height)
const wingY=x=>x*Math.sin(DROOP),wingT=x=>.9-(x-2)*.075;                // centre line and thickness at span x

// Clips a planform polygon to x >= a (keep 1) or x <= a (keep -1).
function clipX(poly,a,keep){
  const out=[],inside=([x])=>keep*(x-a)>=0;
  for(let i=0;i<poly.length;i++){
    const p=poly[i],q=poly[(i+1)%poly.length];
    if(inside(p))out.push(p);
    if(inside(p)!==inside(q)){const f=(a-p[0])/(q[0]-p[0]);out.push([a,p[1]+(q[1]-p[1])*f]);}
  }
  return out;
}

export function buildKestrel(scene,F,raider=false){
  const B=hullBuilder();
  const light=raider?'patched':'hull',mid='grey',accent=raider?'rust':'ochre';
  const paint=k=>[light,light,mid,'belly','belly','belly',mid,light][k];
  // Fuselage with its nose gun housing.
  B.prism(paint,BODY,{caps:['machinery','machinery']});
  B.box('machinery',[-.55,.55],[-1.3,-.7],[7.5,13.2]);
  B.lathe('machinery',[0,-.85,12.6],[0,0,1],[[0,0],[0,.4],[.9,.4],[1.1,.3,'dark'],[2.3,.24,'dark'],[2.3,0,'dark']],12);
  // Framed canopy: a solid rear fairing, glazed panels split by dark frames.
  B.prism((k,seg)=>seg>0&&[0,1,7].includes(k)?'glass':[2,6].includes(k)?'dark':light,CANOPY,{caps:[light,'dark']});
  for(const z of [-1.4,1,3,5.2]){const [w,,t]=sectionAt(CANOPY,z);B.prism('dark',[[z-.09,w+.03,t-.9,t+.04,.45],[z+.09,w+.03,t-.9,t+.04,.45]]);}
  // Dorsal spine behind the canopy and twin grille vents on the fuselage flanks.
  B.prism(['machinery','machinery','dark','dark','dark','dark','dark','machinery'],[[-11.6,.55,.9,1.5,.2],[-4,.8,1.6,2.2,.3]],{caps:['dark',null]});
  // Nose band on the raider: a crude red ring.
  if(raider){const z=9.6,[w,b,t]=sectionAt(BODY,z+.3);B.prism('trim',[[z,w+.04,b-.04,t+.04,.45],[z+.6,w+.04-.12,b-.02,t+.02,.42]]);}
  // Aft face: two small bells on the tail bulkhead.
  for(const s of SIDES)B.bell(s*.8,-.45,-12.4,.42,{len:.38,sides:12});
  for(const s of SIDES){
    // Wings: a thick drooped plate; the outer panels past the nacelle carry the accent.
    const top=([x,z])=>[s*x,wingY(x)+wingT(x)/2,z],bot=([x,z])=>[s*x,wingY(x)-wingT(x)/2,z];
    const inner=clipX(PLAN,5.1,-1),outer=clipX(PLAN,5.1,1);
    B.poly(light,inner.map(top),[0,1,0]);B.poly(accent,outer.map(top),[0,1,0]);B.poly('belly',PLAN.map(bot),[0,-1,0]);
    for(let i=0;i<PLAN.length;i++){
      const p=PLAN[i],q=PLAN[(i+1)%PLAN.length];
      if(i===PLAN.length-1)continue;                                    // root edge is inside the fuselage
      const out=[s*((p[0]+q[0])/2-5.2),0,(p[1]+q[1])/2+3.6];
      B.poly(i===0?'machinery':'dark',[top(p),top(q),bot(q),bot(p)],out);
    }
    // Raider: crude red trim painted along the outer leading edge.
    if(raider){
      const p=[6.1,-.55],q=[8.7,-8.1],len=Math.hypot(q[0]-p[0],q[1]-p[1]),d=[(q[0]-p[0])/len,(q[1]-p[1])/len],n=[-d[1],d[0]];
      if(n[0]*(5.2-p[0])+n[1]*(-3.6-p[1])<0){n[0]=-n[0];n[1]=-n[1];}
      const pt=(a,b)=>{const x=p[0]+d[0]*a+n[0]*b,z=p[1]+d[1]*a+n[1]*b;return [s*x,wingY(x)+wingT(x)/2+.02,z];};
      B.decal(ATLAS.raiderTrim,[pt(.3,.15),pt(len-.6,.15),pt(len-.6,.75),pt(.3,.75)],[0,1,0]);
    }
    // Rack hardpoint pad on the wing top at the rack anchor.
    const ry=wingY(3.3)+wingT(3.3)/2;
    B.box('machinery',[s*3.3-.32,s*3.3+.32].sort((a,b)=>a-b),[ry-.1,ry+.12],[1.9,4.1]);
    // Drive nacelle: boxy, with an intake ring at the front and a main bell aft.
    const cx=s*5.1;
    B.prism([light,light,mid,'belly','belly','belly',mid,light],NACELLE.map(([z,w,b,t,c])=>[z,w,b,t,c,cx]),{caps:['machinery','dark']});
    B.prism('machinery',[[-6.4,1.4,-1.28,1.28,.5,cx],[-5.9,1.4,-1.28,1.28,.5,cx]]);
    B.prism('machinery',[[-11.8,1.62,-1.58,1.6,.55,cx],[-11.3,1.62,-1.58,1.6,.55,cx]]);
    B.bell(cx,-.105,-13,.72,{len:.52});
    const xo=s*(cx*s+sectionAt(NACELLE,-8)[0]+.02);
    if(raider)B.sideQuad('atlas',xo,[-10.4,-6.8],[-.3,.15],s,ATLAS.raiderTrim);
    else B.sideQuad('atlas',xo,[-10.2,-7.2],[-.55,-.17],s,ATLAS.regKestrel);
    B.sideQuad('atlas',s*(sectionAt(BODY,-6)[0]+.02),[-7.4,-5],[.1,.9],s,ATLAS.grille);
    // Outward-canted tail fin rising from the nacelle top (sim box roll .53).
    const lean=Math.tan(.53),fin=(y,z)=>[cx+s*(y-1.2)*lean,y,z];
    B.slab(mid,[fin(1.2,-12.6),fin(1.2,-7.6),fin(3.45,-10.3),fin(3.45,-12.1)],[s*Math.cos(.53),-Math.sin(.53),0],.3,'dark');
    const tip=fin(3.5,-11.9);
    B.box(s<0?'navRed':'navGreen',[tip[0]-.09,tip[0]+.09],[tip[1]-.06,tip[1]+.1],[tip[2]-.15,tip[2]+.15]);
  }
  return B.build(scene,raider?'Kestrel raider':'Kestrel',F);
}
