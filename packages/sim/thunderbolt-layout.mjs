// EarthForce SA-26 Thunderbolt two-seat Starfury geometry in game metres (+Z bow, +Y up, +X starboard), shared by the
// client model (apps/client/thunderbolt.js) and its collision boxes (thunderboltBoxSpecs below). Not registered for
// play yet (2026-12-04): no hull entry, loadout, spawn or ship-boxes.mjs wiring.
//
// Measured off the canon CGI orthographic renders (private study copies, docs/reviews/evidence/ship-refs/thunderbolt/):
// plan from thunderbolt-top-01.jpg (871x1024, bow to the right, centre line at row 513.5), profile from
// thunderbolt-side-01.jpg (800x334, bow to the left, pod mid-plane at row 168), the pod X from thunderbolt-front-01.jpg
// (800x270, pods at columns 162 / 642 and rows 42 / 229). The full measurement table is in the client module header.
//
// Scale: no canon source gives a length. The fan ortho sheet (thunderbolt-ortho-01.jpg) gives a 19.78 m beam, which
// is the fin-tip span (top-01 rows 7..1008 = 1001 px) and makes the two-seat canopy (side-01 x=105..315) 4.6 m long,
// about twice the game Starfury's one-seat canopy (2.25 m, starfury.js), so that scale is used: 0.01976 m per top-view
// px; side-01 is 1.103 times coarser (0.0218 m per px), front-01 0.0262 m per px. Overall 17 m long (chin gun to fin
// tips; 15 m to the engine bells), 19.8 m across the fins, 6.4 m tall across the pods: about twice the Starfury's size
// each way, as the two-seat heavy fighter reads beside it on screen.
export const thunderboltK=19.78/1001;
const r2=v=>Math.round(v*1000)/1000;
// Top-view column (px) to metres along the hull, origin halfway between the bow and the engine bells.
export const tbZ=px=>r2((px-486)*thunderboltK);

// Fuselage stations [z, top half-width, top y, shoulder half-width, shoulder y, waist half-width, waist y, keel
// half-width, keel y]: a narrow, tall blade (top-01 forward body 1.25 m wide; side-01 2.8 m tall) under a raised two-seat
// canopy, widening behind it into the wing-root block (top-01 x=480..300, 2.96 m across) whose section is an inverted
// trapezoid (front-01 and rear-01: 3.8 m wide at the top, 1.2 m at y=-0.7) over a narrow keel.
export const thunderboltFuselage=Object.freeze([
  [tbZ(840),.1,-.22,.22,-.35,.22,-.85,.1,-.95],
  [tbZ(823),.2,-.15,.42,-.42,.45,-1.55,.25,-1.95],
  [tbZ(790),.26,-.08,.58,-.45,.6,-1.5,.3,-1.92],
  [tbZ(757),.3,.15,.62,-.3,.62,-1.45,.3,-1.92],
  [tbZ(724),.32,.39,.7,-.12,.72,-1.42,.32,-1.98],
  [tbZ(691),.32,.6,.64,.08,.64,-1.38,.3,-1.85],
  [tbZ(641),.32,.74,.6,.25,.6,-1.3,.28,-1.62],
  [tbZ(600),.34,.8,.62,.32,.62,-1.2,.3,-1.66],
  [tbZ(542),.38,.88,.62,.4,.62,-1,.32,-1.8],
  [tbZ(480),.4,.95,.62,.45,.62,-.75,.36,-1.8],
  [tbZ(300),.4,.95,.62,.45,.62,-.75,.36,-1.8],
  [tbZ(288),.35,.9,.55,.45,.55,-.75,.3,-1.7],
].map(Object.freeze));
// Canopy panes (side-01 x=115..182, 192..238, 250..290; top-01 the three dark panes): z ranges, glazed between the
// shoulder and the roof, with hull-grey frames between.
export const thunderboltPanes=Object.freeze([[3.68,5.14],[2.45,3.46],[1.32,2.19]].map(Object.freeze));
// Wing-root block behind the cockpit (top-01 x=300..420, 2.96 m across with red bands; side-01 the white box
// x=415..520, rows 115..160, behind a dark slanted face; front-01 / rear-01 an inverted trapezoid 3.8 m wide at the top,
// 1.2 m at y=-0.7). Section corners [half-width, y] from the top down.
export const thunderboltBlock=Object.freeze({fore:-1.2,aft:tbZ(288),section:Object.freeze([[1.48,1.15],[1.3,.25],[.62,-.7]].map(Object.freeze))});
// Dorsal tail housing behind the wing-root block (top-01 x=288..228, 63 px wide; side-01 x=525..590, rows 115..150).
export const thunderboltTail=Object.freeze({fore:tbZ(292),aft:tbZ(228),half:.62,top:1.15,bottom:.4});
// Chin cannon under the nose (side-01 x=8..45, rows 215..246; top-01 x=816..864, 29..34 px across).
export const thunderboltGun=Object.freeze({y:-1.36,aft:tbZ(800),fore:tbZ(864),r:.3,brake:.34,tip:r2(tbZ(864)+.08)});

// Engine pods in an X (front-01: columns 162 / 642 = +-6.28 m, rows 42 / 229 = +-2.45 m; side-01 rows 55 / 281.5):
// a chisel nose (side-01: the top slopes up over 2.6 m while the bottom stays flat; top-01 a pointed red cone
// x=470..514), a rounded-octagon body (front-01 61 px, side-01 66 px tall; top-01 64 px wide), a red ring, a dark
// nozzle and bell (top-01 x=108..215).
export const thunderboltPod=Object.freeze({x:6.3,y:2.45,tip:tbZ(514),cone:tbZ(470),aft:tbZ(215),ring:tbZ(200),
  nozzle:tbZ(150),end:tbZ(108),half:.7,top:.74,bottom:.74});
export const thunderboltPodCentres=Object.freeze([[1,1],[-1,1],[1,-1],[-1,-1]].map(([s,t])=>Object.freeze([s*thunderboltPod.x,t*thunderboltPod.y])));

// Wings, one per pod, cranked at a knuckle block (top-01 x=161..317 at rows 265..320, front-01 columns 228..252).
// Inner panel from the root to the knuckle, swept back (top-01: leading edge 1.31 m aft per metre outboard, trailing
// edge 0.64); outer panel from the knuckle to the pod, its leading edge running forward to the pod's nose cone
// (top-01 rows 256 / 240 / 224). Upper wings rise from the block's top corners at 31 degrees (front-01 (336,95) ->
// (264,51)); lower wings leave the keel with a shallow anhedral (front-01 (370,185) -> (240,216)).
// [lateral x, y, leading-edge z, trailing-edge z] per wing station, for the starboard upper (t=1) and lower (t=-1) wing.
const LE=lat=>r2(tbZ(480)-(lat-1.45)*1.31), TE=lat=>r2(-4.05-(lat-1.45)*.64);
export const thunderboltKnuckle=Object.freeze({x:4.38,yUpper:2.35,yLower:-2.12,fore:tbZ(317),aft:tbZ(161),half:.43,halfHeight:.35});
export const thunderboltWings=Object.freeze({
  // Upper root strake: the upper wing's leading edge starts on the fuselage flank under the canopy's aft pane and
  // climbs out to the block's top corner (side-01: the dark wedge from (240,160) up to (510,90); top-01: the
  // triangle widening from x=600 to x=480).
  strake:Object.freeze([[.55,.35,tbZ(600),-3.9],[1.45,1.05,LE(1.45),TE(1.45)]]),
  upper:Object.freeze({inner:Object.freeze([[1.45,1.05,LE(1.45),TE(1.45)],[4.05,2.33,LE(4.05),TE(4.05)]]),
    outer:Object.freeze([[4.75,2.38,-3.13,-5.68],[5.8,2.45,-.45,-4.9]])}),
  lower:Object.freeze({inner:Object.freeze([[.5,-1.36,r2(LE(1.45)+.95*1.31-.3),TE(.5)],[4.05,-2.06,LE(4.05),TE(4.05)]]),
    outer:Object.freeze([[4.75,-2.18,-3.13,-5.68],[5.8,-2.45,-.45,-4.9]])}),
  thickness:.22,
});
// Aft fins: flat horizontal blades at each pod's mid-plane, swept out and back from the nozzle (top-01 rows 160..16:
// chord 1.0 m, 0.72 m aft per metre outboard, tip at 9.9 m; front-01 a 3 px line at the pod row). [dx from the pod
// centre, leading-edge z, trailing-edge z].
export const thunderboltFin=Object.freeze({stations:Object.freeze([[.45,-5.6,-7.4],[1,-6.86,-7.88],[3.6,-8.75,-9.3]].map(Object.freeze)),thickness:.1});
// Two antenna rods aft of each nozzle at the pod's flanks (top-01 rows 165 and 231, x=36..160).
export const thunderboltRods=Object.freeze({dx:.65,fore:tbZ(160),aft:tbZ(36),r:.05});

// Gun seat: the chin cannon muzzle (the only gun the references show; no fleet fit yet).
export const thunderboltGunMounts=Object.freeze([Object.freeze({id:'chin-cannon',offset:Object.freeze([0,thunderboltGun.y,thunderboltGun.tip])})]);

// Collision boxes [x, y, z, width, height, depth, angles?] (angles as ship-boxes.mjs: yaw, pitch, roll in radians):
// fuselage in three bands, wing-root block, tail, chin gun, each pod (body and nozzle), knuckle, wing panels (inner
// in two rolled halves, outer flat) and fin (yawed). Antenna rods are left out (thin).
export function thunderboltBoxSpecs(){
  const F=thunderboltFuselage,P=thunderboltPod,G=thunderboltGun,T=thunderboltTail,Kn=thunderboltKnuckle,W=thunderboltWings,B=thunderboltBlock;
  const specs=[
    // Nose and cockpit (stations 1..6), chest (6..9), wing-root block (9..12).
    [0,-.6,(F[1][0]+F[6][0])/2,1.3,2.7,F[1][0]-F[6][0]],
    [0,-.45,(F[6][0]+F[8][0])/2,1.6,2.6,F[6][0]-F[8][0]],
    [0,-.33,(F[8][0]+F[11][0])/2,1.5,2.94,F[8][0]-F[11][0]],
    [0,(B.section[0][1]+B.section[1][1])/2,(B.fore+B.aft)/2,2*B.section[0][0],B.section[0][1]-B.section[1][1],B.fore-B.aft],
    [0,(B.section[1][1]+B.section[2][1])/2,(B.fore+B.aft)/2,B.section[1][0]+B.section[2][0],B.section[1][1]-B.section[2][1],B.fore-B.aft],
    [0,(T.top+T.bottom)/2,(T.fore+T.aft)/2,2*T.half,T.top-T.bottom,T.fore-T.aft],
    [0,G.y,(G.aft+G.tip+.05)/2,2*G.brake,2*G.brake,G.tip+.05-G.aft],
  ];
  for(const [x,y] of thunderboltPodCentres){
    specs.push([x,y,(P.tip+P.ring)/2,2*P.half,P.top+P.bottom,P.tip-P.ring],[x,y,(P.ring+P.end)/2,1.1,1.1,P.ring-P.end]);
  }
  for(const s of [1,-1]){
    const [a,b]=W.strake,roll=-Math.atan2(b[1]-a[1],s*(b[0]-a[0]));
    specs.push([s*(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[3])/2,Math.hypot(b[0]-a[0],b[1]-a[1])+.1,W.thickness+.1,a[2]-b[3],{roll}]);
  }
  for(const s of [1,-1])for(const [wing,ky] of [[W.upper,Kn.yUpper],[W.lower,Kn.yLower]]){
    specs.push([s*Kn.x,ky,(Kn.fore+Kn.aft)/2,2*Kn.half,2*Kn.halfHeight,Kn.fore-Kn.aft]);
    const [a,b]=wing.inner;
    // Inner panel in two halves, each rolled to the panel's dihedral and spanning its chord at mid-half.
    const roll=-Math.atan2(b[1]-a[1],s*(b[0]-a[0])),span=Math.hypot(b[0]-a[0],b[1]-a[1]);
    for(const f of [.25,.75]){
      const lat=a[0]+(b[0]-a[0])*f,y=a[1]+(b[1]-a[1])*f,le=a[2]+(b[2]-a[2])*f,te=a[3]+(b[3]-a[3])*f;
      specs.push([s*lat,y,(le+te)/2,span/2+.1,W.thickness+.1,le-te+.5,{roll}]);
    }
    const [c,d]=wing.outer;
    specs.push([s*(c[0]+d[0])/2,(c[1]+d[1])/2,(c[2]+d[3])/2-.6,d[0]-c[0]+.2,W.thickness+.2,(c[2]+d[2])/2-(c[3]+d[3])/2+.4]);
  }
  const fin=thunderboltFin.stations;
  for(const [x,y] of thunderboltPodCentres){
    const s=Math.sign(x),root=fin[0],tip=fin[2],lat0=root[0],lat1=tip[0];
    const z0=(root[1]+root[2])/2,z1=(tip[1]+tip[2])/2,len=Math.hypot(lat1-lat0,z1-z0);
    specs.push([x+s*(lat0+lat1)/2,y,(z0+z1)/2,len,.2,1.2,{yaw:s*Math.atan2(z0-z1,lat1-lat0)}]);
  }
  return specs.map(s=>s.map(v=>typeof v==='number'?r2(v):Object.freeze(Object.fromEntries(Object.entries(v).map(([k,a])=>[k,r2(a)])))));
}
