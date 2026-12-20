// Centauri Maximus-class defense frigate geometry in local tactical metres (+Z bow, +Y up), shared by the client
// model (apps/client/maximus.js), its collision boxes (ship-boxes.mjs) and its gun seats (fleet-roster.mjs).
// Measured off the painted AoG BW-259 miniature photographed from above (maximus-mini-top-01.jpg, rotated -9 degrees
// so the hull runs level, bow = the rounded gold end at the right; 171 px from the stern pods to the bow = 70 m,
// 0.409 m/px). The crescent's tips curve toward the bow and its convex edge faces aft, as on the Vorchan and Primus.
// Wing droop is inferred from the unpainted AoG FA-2415 photo (maximus-mini-01.jpg), where the far wing is seen
// almost edge-on from about 27 degrees up.
export const maximusLength=70;
const K=70/171;
const Z=px=>(px-143.5)*K;

// Wing root on the hull flank (the red sponson slab side), and the droop of the wing surface in the front plane: the
// angle below horizontal grows from 10 degrees at the root to 40 at the tip (an arched crescent seen from ahead).
export const maximusWingRoot=[11,-1.1];
// Surface length root -> tip: the drooped wing's horizontal half-span is 52 m, so the 70 m body is 0.67 of the
// 104 m span, as in the top photo (0.67 tip to tip as photographed).
export const maximusWingSpan=46;
const droop=f=>(10+30*f)*Math.PI/180;
// Planform rows [span fraction, convex (aft) edge px, straight (forward) edge px] read off the less foreshortened
// (port) wing: near-straight forward edge, convex trailing edge, tip curving forward to a point beside the bow block.
const planform=[[0,82,177],[.155,88,176],[.284,95,176],[.414,103,177],[.543,113,179],[.672,127,183],
  [.8,145,189],[.914,170,197],[.974,190,202],[1,205,205]];
const lerp=(table,f,col)=>{for(let i=1;i<table.length;i++)if(f<=table[i][0]){const a=table[i-1],b=table[i],t=(f-a[0])/(b[0]-a[0]);
  return a[col]+(b[col]-a[col])*t;}return table.at(-1)[col];};
// Chord at a span fraction: [forward-edge z, aft-edge z] in metres (forward > aft).
export const maximusChord=f=>[Z(lerp(planform,f,2)),Z(lerp(planform,f,1))];
// Point on the starboard wing's mid-surface at span fraction f: [x, y, droop angle]. Integrated in 64 steps.
export function maximusWingPoint(f){
  let x=maximusWingRoot[0],y=maximusWingRoot[1];const n=Math.max(1,Math.round(64*f)),ds=maximusWingSpan*f/n;
  for(let i=0;i<n;i++){const a=droop((i+.5)/n*f);x+=Math.cos(a)*ds;y-=Math.sin(a)*ds;}
  return [x,y,droop(f)];
}
// Half thickness of the wing at a span fraction (root 1.1 m, tip 0.15 m).
export const maximusWingHalfThickness=f=>1.1-.95*f;
// Panel seams across the wing (both wings, top view) and the silver guns pointing forward from the wing's straight
// forward edge (top view x=180..192, 31 % span).
export const maximusWingSeams=[.31,.66];
export const maximusWingGun={f:.31,length:5};
// Turret cones on the centre trough (top view x=92 and 148): [z, dome centre y, dome radius].
export const maximusTurrets=[[Z(92),7.4,1.8],[Z(148),7.4,1.8]];
// Hull blocks (metres): sponson slab, deck rails, trough, bow block, stern pods (front > back throughout).
export const maximusHull={
  slab:{w:11,bottom:-3.2,top:1,front:Z(178.5),back:Z(65)},
  deck:{w:6.6,trough:2.9,bottom:1,top:3.4,floor:2.8,front:Z(172),back:Z(68)},
  bow:{w:7.4,bottom:-3.2,top:3.4,front:Z(229),back:Z(172),recess:[Z(210),Z(222)]},
  pod:{inner:6.3,outer:13.2,front:Z(80),back:Z(58),bottom:-3.8,top:2.4,chamfer:[9.4,3.8]},
};
// Gun seats (fleet-roster.mjs), starboard side: the wing guns' muzzles and the forward turret dome's flank.
export const maximusWingGunMuzzle=(()=>{const [x,y]=maximusWingPoint(maximusWingGun.f);return [x,y,maximusChord(maximusWingGun.f)[0]+5.6];})();
export const maximusTurretSeat=[1.9,maximusTurrets[1][1],maximusTurrets[1][0]];

// Collision proxies (ship-boxes.mjs) built by the caller's box(x,y,z,width,height,depth,angles): slab, deck, bow
// block, stern pods, turret cones, and each wing in ten drooped span segments (rolled to the local droop, deep
// enough to cover the chord at both ends of the segment).
export function maximusBoxes(box){
  const {slab,deck,bow,pod}=maximusHull,mid=(a,b)=>(a+b)/2,out=[];
  out.push(box(0,mid(slab.bottom,slab.top),mid(slab.front,slab.back),2*slab.w,slab.top-slab.bottom,slab.front-slab.back),
    box(0,mid(deck.bottom,deck.top),mid(deck.front,deck.back),2*deck.w,deck.top-deck.bottom,deck.front-deck.back),
    box(0,mid(bow.bottom,bow.top),mid(bow.front,bow.back),2*bow.w,bow.top-bow.bottom,bow.front-bow.back));
  for(const [z,yd,rd] of maximusTurrets)out.push(box(0,mid(deck.floor,yd+rd),z,4.8,yd+rd-deck.floor,4.8));
  const cuts=[0,.1,.2,.3,.4,.5,.6,.7,.8,.9,1];
  for(const s of [-1,1]){
    out.push(box(s*mid(pod.inner,pod.outer),mid(pod.bottom,pod.top),mid(pod.front,pod.back),pod.outer-pod.inner,pod.top-pod.bottom,pod.front-pod.back));
    for(let i=1;i<cuts.length;i++){
      const [xa,ya]=maximusWingPoint(cuts[i-1]),[xb,yb]=maximusWingPoint(cuts[i]);
      const [fa,aa]=maximusChord(cuts[i-1]),[fb,ab]=maximusChord(cuts[i]),front=Math.max(fa,fb),aft=Math.min(aa,ab);
      out.push(box(s*mid(xa,xb),mid(ya,yb),mid(front,aft),Math.hypot(xb-xa,yb-ya),2*maximusWingHalfThickness(cuts[i-1])+.4,
        Math.max(.5,front-aft),{roll:s*Math.atan2(ya-yb,xb-xa)}));
    }
  }
  return out;
}
