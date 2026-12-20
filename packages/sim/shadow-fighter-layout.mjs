// Shadow fighter ("Shadow flyer") in local tactical metres, +Z forward, +Y up, +X starboard. Shared by the client
// mesh (apps/client/shadow-fighter.js) and its collision boxes (shadowFighterBoxes below), so the two never drift apart.
// NPC only (2026-12-04): escorts Shadow-war recon scouts (faction-fleet.mjs).
//
// Length: 15.3 m nose to the tips of the long trailing spines (B5tech's 15.33 m, as quoted by a fan 1/270 model
// listing; no on-screen or official figure found). That is 1.8x the Starfury (8.4 m) and 0.29x the Shadow scout (52 m).
//
// Built from the canon PTEN/Warner CGI renders (private study copies, docs/reviews/evidence/ship-refs/shadow-fighter/):
// top 600x349, side 600x143, front 600x268, rear and bottom. Silhouettes were measured per 8-10 px column and row
// (non-white pixels, captions blanked). Each view has its own scale, fixed by spans the views share:
//   top    nose x=4 .. spine tips x=583 (579 px = 15.3 m, 0.02642 m/px), centre line y=174
//   side   nose x=41 .. spine tip x=549 (508 px = 15.3 m, 0.03012 m/px), axis y=67 (the snout centre)
//   front  span x=25..574 (549 px = the top view's 8.78 m, 0.01600 m/px), axis (300,125) (the weapon port)
// The plan is mirror-symmetric to within 6 px (every port tip matches its starboard tip), so one side is measured
// and mirrored. Front/side heights agree: 3.90 m vs 3.97 m.
//
//  part                 views           measured (px)                                       metres (lat, y, z)
//  overall              top,side,front  579 long; 332 wide; 132 tall                         15.3 x 8.8 x 4.0
//  snout                top, side       half-width 21 (x 8) -> 42 (x 96); 28 tall at side x 48  1.1 wide, 0.85 tall
//  weapon port          front           white disc 60x40 at the axis                          0.96 x 0.64 on the nose
//  palm (body)          top, side       half-width 61 (x 248-288); top +1.0..1.2, keel -1.0      3.4 wide, 2.1 deep
//  dorsal hump          side, front     top y 28 at side x 128; front row 40 solid ±105         +1.2 at z 4.2
//  chin hooks           side, front     side x 85-100, low y 109; front tabs x ±21, y 205         ±0.35, -1.27, 6.0
//  A forward blade      top, front      tip (152,42); front tip (±220, 0)                       3.5, 0, 3.7
//  B lateral claw       top,side,front  tip (278,8); side low point (280,136); front (±275,+125) 4.4, -2.05, 0.4
//  C swept blade        top, front      tip (332,24); front tip (±252,-30)                       4.0, +0.48, -1.0
//  D dorsal spine       side, front     side top line y 34 (x 136) -> 4 (x 444); front tip ±105   1.7, +1.9, -4.4
//  E trailing spine     top, side       top tip (583,80); side tip (549,81)                      2.5, -0.42, -7.65
//  F tail spine         top, side       top tip (524,176); side tip (505,66)                     0, 0, -6.2
// Inferred: the body cross-section (an ellipse; the front view only shows the palm end-on behind the spines); the
// lateral run of the dorsal spines (hidden over the trailing spines in plan; taken as a straight spread from the hump
// to the front-view tip); each spine's thickness off the plan (thin blades, from the side/front band widths); where
// the roots enter the palm (inside it, so they read as grown from the body).
export const fighterLength=15.3;

// Body stations: [z, half-width, bottom, top] (m). The palm narrows aft into the tail spine (F).
// Plan half-widths include the webbing between the spine roots (top view: the outline runs unbroken from the A root
// to the B root, +-2.3 m at x 128-200); the client pinches the wide stations into a lens so that webbing stays thin.
export const fighterBody=Object.freeze([
  [-6.2,.015,-.01,.02],[-5.6,.1,-.06,.07],[-4.93,.21,-.1,.12],[-3.87,.34,-.2,.24],[-2.8,.52,-.27,.36],[-1.76,.8,-.42,.5],
  [-1.12,1.3,-.56,.62],[-.6,1.5,-.72,.76],[.2,1.62,-.88,.88],[1.2,1.7,-.96,.96],[1.9,1.95,-1,1.02],[2.5,2.25,-1,1.05],
  [3.5,2.2,-.96,1.04],[4.2,1.9,-.9,1.0],[4.6,1.6,-.85,1.08],[5.1,1.2,-.78,1.16],[5.5,1.02,-.7,1.08],[5.9,.9,-.62,.78],
  [6.5,.76,-.54,.56],[7.2,.6,-.45,.44],[7.65,.52,-.38,.37],
].map(row=>Object.freeze(row)));
// The weapon port: a recessed disc on the nose face (front view: 0.96 x 0.64 m).
export const fighterPort=Object.freeze({z:7.65,halfWidth:.42,halfHeight:.3,depth:.18});
// The muzzle point at the port's centre, for a future weapon mount.
export const fighterMuzzle=Object.freeze([0,0,7.65]);

// Starboard tubes (mirrored to port): rows of [lat, y, z, lateral radius, vertical radius] (m); radii end at 0.
const tubes={
  forwardBlade:[[1.0,.05,4.3,.75,.34],[1.64,.06,4.35,.48,.22],[2.06,.04,4.24,.3,.15],[2.5,.01,4.05,.24,.12],[2.9,-.03,3.86,.2,.09],[3.25,-.06,3.77,.12,.06],[3.49,-.08,3.74,0,0]],
  lateralClaw:[[1.2,-.3,2.4,.85,.42],[1.8,-.72,2.2,.62,.32],[2.4,-1.1,2.0,.48,.27],[2.95,-1.38,1.78,.4,.22],[3.35,-1.58,1.58,.34,.18],[3.75,-1.8,1.24,.24,.13],
    [4.12,-1.96,.75,.13,.07],[4.39,-2.05,.41,0,0]],
  sweptBlade:[[1.4,.15,1.7,.5,.3],[2.1,.3,1.45,.4,.22],[2.7,.45,1.18,.32,.17],[3.12,.52,.89,.27,.14],[3.54,.55,.2,.22,.11],[3.75,.53,-.25,.16,.08],
    [3.88,.5,-.65,.09,.05],[3.96,.48,-1.02,0,0]],
  // A blade broad across (front view: 0.74 m wide at y 1.68), thin top to bottom; its root runs into the hump.
  dorsalSpine:[[.3,.8,4.2,.6,.34],[.42,1.0,3.4,.55,.28],[.62,1.18,2.2,.48,.22],[.85,1.36,1.0,.42,.19],[1.05,1.53,-.3,.36,.16],[1.25,1.67,-1.6,.3,.13],
    [1.45,1.79,-2.9,.2,.1],[1.62,1.87,-3.9,.1,.06],[1.72,1.9,-4.45,0,0]],
  trailingSpine:[[.8,-.25,.2,.5,.34],[1.1,-.32,-.6,.42,.3],[1.36,-.38,-1.4,.34,.24],[1.6,-.42,-2.3,.27,.19],[1.79,-.44,-3.2,.22,.16],[1.95,-.44,-4.3,.19,.14],
    [2.12,-.43,-5.4,.13,.1],[2.27,-.42,-6.4,.08,.06],[2.4,-.42,-7.2,.04,.03],[2.48,-.42,-7.65,0,0]],
  // A thin vertical lobe, broad fore and aft (side view: 24 px = 0.72 m at y -1.0; front view: 12 px = 0.19 m thick).
  chinHook:[[.3,-.4,5.9,.12,.42],[.33,-.72,5.95,.11,.38],[.35,-.98,6.02,.09,.3],[.35,-1.16,6.1,.06,.17],[.35,-1.28,6.18,0,0]],
};
export const fighterTubes=Object.freeze(Object.fromEntries(Object.entries(tubes).map(([id,rows])=>
  [id,Object.freeze(rows.map(row=>Object.freeze(row)))])));

// Collision boxes: the body loft between every other station, and one oriented box per stretch of every tube (every
// second point), mirrored to port. Stretches whose both ends are under 0.1 m thick (needle tips) are left out.
const box=(x,y,z,width,height,depth,angles)=>Object.freeze({x,y,z,hx:width/2,hy:height/2,hz:depth/2,...angles});
function segment(a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
  return box((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,a[3]+b[3],a[4]+b[4],Math.hypot(dx,dy,dz),
    {yaw:Math.atan2(dx,dz),pitch:Math.atan2(dy,Math.hypot(dx,dz))});
}
const every=(rows,n)=>rows.filter((_,i)=>i%n===0||i===rows.length-1);
export function shadowFighterBoxes(){
  const stations=every(fighterBody,2);
  const body=stations.slice(1).map(([z,w,b,t],i)=>{const [z0,w0,b0,t0]=stations[i];
    return box(0,(t+b+t0+b0)/4,(z+z0)/2,w+w0,(t-b+t0-b0)/2,z-z0);});
  const limbs=[-1,1].flatMap(side=>Object.values(fighterTubes).flatMap(rows=>{
    const path=every(rows,2).map(([x,...rest])=>[side*x,...rest]);
    return path.slice(1).flatMap((row,i)=>Math.max(row[3],row[4],path[i][3],path[i][4])<.1?[]:[segment(path[i],row)]);
  }));
  return Object.freeze([...body,...limbs]);
}
