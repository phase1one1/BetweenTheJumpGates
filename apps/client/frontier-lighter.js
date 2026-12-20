import {hullBuilder,sectionAt,SIDES,ATLAS} from './original-hull-kit.js';

// Frontier cargo lighter (polish 2026-12-04). Silhouette job: an armoured cargo wedge. A broad hold whose deck slopes
// down to a blunt armoured nose, a bolted armour belt over the forward flanks, an armoured bridge with a slit of small
// windows, four hazard-edged cargo doors on the deck and a stern cargo ramp, and two drive pods tied to the hold by
// trusses, each with a recessed block of four bells. Game metres, bow toward +Z.
// Envelope (29.4 x 19.2 x 8.5 m) and anchors unchanged: sim boxes (ship-boxes.mjs frontier), chin gun [0,-2.12,14.45],
// flank guns [±5.9,-2.72,6.5], drive apertures [±7.5,-.45,-15.35] (ship-effects.js), retrofit [-10.09,.14,-8.88]
// with its strut contact on the pod flank.
// Paint: grey deck, grey-white flanks, dark armour belt, muted rust pods, small registry, hazard edging at the doors.

const HOLD=[[-14.8,5.6,-3,2.9,.9],[-12,6.9,-3.5,3.4,1.1],[4,6.9,-3.5,3.4,1.1],[10,5.4,-3,2.7,1],[14,3,-2,1.8,.7]];
const BRIDGE=[[0,2.5,3,4.1,.5],[4,2.5,3,5,.6],[8.6,2.1,2.8,4.6,.6],[11.4,1.4,2.2,3,.5]];
const POD=[[-14.6,1.9,-2.7,1.8,.6],[-12,2.1,-2.8,2.2,.7],[-3,1.8,-2.5,2,.6],[2,1,-1.9,.9,.4]];

export function buildFrontier(scene,F){
  const B=hullBuilder();
  // Hold and nose wedge.
  B.prism(k=>['grey','hull','hull','belly','belly','belly','hull','hull'][k],HOLD,{caps:['grey','grey']});
  // Bolted armour plates over the forward flanks, one per hull face, each a thick slab with a chamfered bow edge.
  for(const s of SIDES)for(const [z0,z1,y0,y1] of [[4.3,9.7,-1.7,1.8],[10.3,13.4,-1.25,1.1]]){
    const [wa]=sectionAt(HOLD,z0),[wb]=sectionAt(HOLD,z1),n=[s*(z1-z0),0,-(wb-wa)];
    const nl=Math.hypot(n[0],n[2]),o=[n[0]/nl*.16,0,n[2]/nl*.16];
    const at=(z,y)=>{const w=sectionAt(HOLD,z)[0];return [s*w+o[0],y,z+o[2]];};
    const ch=Math.min(.9,(y1-y0)*.3);
    B.slab('grey',[at(z0,y0),at(z1-ch,y0),at(z1,y0+ch),at(z1,y1-ch),at(z1-ch,y1),at(z0,y1)],n,.24,'dark');
    for(const z of [z0+.5,(z0+z1)/2,z1-.6]){const p=at(z,0);B.box('dark',[p[0]-.17,p[0]+.17],[y0+.25,y1-.25],[z-.05,z+.05]);}
  }
  // Chin gun housing under the nose; flank gun pads at the hull mounts.
  B.box('machinery',[-.6,.6],[-2.3,-1.6],[12.4,14.3]);
  for(const s of SIDES)B.box('machinery',[s*5.45,s*6.2].sort((a,b)=>a-b),[-3.05,-2.45],[5.8,7.2]);
  // Armoured bridge: a slit of small windows on the sloped front, two more each side.
  B.prism(['grey','grey','hull','belly','belly','belly','hull','grey'],BRIDGE,{caps:['grey','dark']});
  {
    const t0=sectionAt(BRIDGE,8.75)[2],t1=sectionAt(BRIDGE,9.35)[2];
    for(let i=-2;i<=2;i++){const x=i*.62;
      B.poly('windows',[[x-.18,t0+.02,8.8],[x+.18,t0+.02,8.8],[x+.18,t1+.02,9.3],[x-.18,t1+.02,9.3]],[0,1,.4]);}
    for(const s of SIDES)for(const z of [5,6,7]){const x=s*(sectionAt(BRIDGE,z+.2)[0]+.02);B.sideQuad('windows',x,[z,z+.4],[4.05,4.35],s);}
    for(const s of SIDES)B.box(s<0?'navRed':'navGreen',[s*2.35,s*2.62].sort((a,b)=>a-b),[4.25,4.45],[3.4,3.7]);
  }
  // Cargo deck: four doors with hazard edging either side of a dark centre rail; a hazard strip at the aft edge.
  B.box('dark',[-.32,.32],[3.38,3.68],[-12.2,1.2]);
  for(const s of SIDES)for(const [z0,z1] of [[-11.4,-5.8],[-5.2,.6]])B.topQuad('atlas',[s*.6,s*5.2].sort((a,b)=>a-b),3.42,[z0,z1],ATLAS.cargoDoor);
  B.decal(ATLAS.hazard,[[-4.6,3.2,-12.06],[4.6,3.2,-12.06],[4.6,3.38,-11.95],[-4.6,3.38,-11.95]],[0,.4,-1]);
  // Stern cargo ramp on the aft face.
  B.decal(ATLAS.cargoDoor,[[2.6,-2.3,-14.83],[-2.6,-2.3,-14.83],[-2.6,1.6,-14.83],[2.6,1.6,-14.83]],[0,0,-1]);
  for(const s of SIDES){
    B.sideQuad('atlas',s*(sectionAt(HOLD,-1)[0]+.02),[-.6,3.4],[1.7,2.2],s,ATLAS.regFrontier);
    // Drive pod: rust flanks, a recessed dark block of four bells, two collar bands and trusses to the deck edge.
    const cx=s*7.5;
    B.prism(['hull','rust','rust','belly','belly','belly','rust','rust'],POD.map(([z,w,b,t,c])=>[z,w,b,t,c,cx]),{caps:['machinery','grey']});
    for(const dx of [-.8,.8])for(const dy of [-.85,.85])B.bell(cx+dx,-.45+dy,-14.6,.6,{len:.72,sides:14});
    for(const z of [-13.1])B.prism('machinery',[[z-.25,sectionAt(POD,z)[0]+.12,-2.75,2.25,.65,cx],[z+.25,sectionAt(POD,z)[0]+.12,-2.75,2.25,.65,cx]]);
    // Clamp straps over the pod: from the hold's upper chamfer, across the pod top, down its outer flank.
    for(const z of [-10,-6.5,-3]){
      const [w,,t]=sectionAt(POD,z),A=[s*6.3,2.92,z],P=[cx+s*.3,t+.12,z],C=[cx+s*(w+.1),t-.75,z];
      B.rod('dark',A,P,.34);B.rod('dark',P,C,.34);
      B.box('machinery',[C[0]-.25,C[0]+.25],[C[1]-.35,C[1]+.1],[z-.3,z+.3]);
    }
    B.topQuad('atlas',[cx-.85,cx+.85],2.22,[-12.3,-10.6],ATLAS.grille);
  }
  return B.build(scene,'Frontier',F);
}
