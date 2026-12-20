// EarthForce Olympus-class corvette geometry in game metres (+Z bow, +Y up), shared by the client model
// (apps/client/olympus.js), its collision boxes (ship-boxes.mjs) and its gun seats (exported below for a future
// fleet-roster.mjs fit; the Olympus is not registered for play yet, 2026-12-04).
// References (private study copies, docs/reviews/evidence/ship-refs/olympus/): no on-screen CGI frame was found. The
// licensed Fantastic Plastic 1:3700 kit (pattern by Alfred Wong) leads for parts: its parts photo detail-02 shows each
// part (hull lying on its side, four pods, engine block, hex plate, corner housings, fins, side cannon, boom), its painted
// photos (front-01, rear-01, top-01, bottom-01, detail-01) and CGI composites (3q-02, 3q-03) place them. The fan ortho
// ortho-01 (1000x330, 1 km bar = 610 px; silhouettes measured per pixel column) gives the side and plan proportions,
// which the near-plan kit photo top-01 and the bow-on front-01 confirm; the AoG miniature (mini-01) confirms the layout.
//
// Size: no canon length exists. The kit is 5 in long at 1:3700 (about 470 m with its barrels) and the fan ortho reads
// 393 m hull and 470 m with barrels, so both put it at about half a Hyperion. The game does not use canon lengths
// (Hyperion 104 m, Omega 176 m, Artemis frigate 76 m), so the corvette is sized against them: 56 m from the pod noses
// to the fin tips (0.54 of the Hyperion, under the Artemis), 65 m with the bow barrels.
//
//  feature              reference                  measured                                    used (fraction of 56 m)
//  length split         ortho-01 side             fins x=15..45, aft body x=45..120, tower x=128..140,
//                                                 forward body x=145..252 of 239 px; barrels to x=296   fins 0.17, body 0.83
//  plan width           ortho-01 top, top-01      63 px fwd / 75 px aft of 239 (0.26 / 0.31); top-01 about 0.3   0.30 over pods
//  height               ortho-01 side, detail-02  49 px fwd, 58 px aft of 239 (0.21, 0.24); the kit hull's side
//                                                 profile steps 140 -> 172 px (0.81, ortho 0.84)            0.22 over pods
//  pod spacing          front-01, ortho           bow-on 132 px across : 72 px down (about 1.5 : 1 once the
//                                                 camera's elevation is taken out); ortho 49 : 39 px        1.54 : 1
//  pods (4, corners)    detail-02, ortho          235 of 362 px kit (0.65); ortho pods to x=252, noses ahead
//                                                 of the bow face (front-01, bottom-01)                     0.63 long, r 2.0 m
//  hull                 detail-02, ortho          kit 277 of 362 px (0.77): low narrow forward body, taller
//                                                 wider aft body the pods sink into                         0.70 (+0.04 prongs)
//  engine block + hex   detail-02, rear-01        100 px wide ribbed block, hex plate 75 px across, 7 nozzles
//  corner housings (4)  detail-02, rear-01, 3q-02 arch parts at the engine's diagonal corners, glowing (3q-02)
//  fins (2 per corner)  detail-02, rear-01        eight claw pieces sweeping aft and out; ortho tips
//                                                 +-10.5 wide (top col 20), +-8.8 tall (side col 20); rear-01, 3q-02:
//                                                 one claw out sideways and one up or down per corner
//  side cannon (port)   front-01, 3q-02, ortho    perpendicular at ortho x=130 (mid-aft); the kit outranks the ortho's
//                                                 9.6 m: 0.23 of the length beyond the hull side (13 m), about a
//                                                 pod's radius thick, muzzle cut at about 35 degrees (front-01, 3q-02)
//  boom (starboard)     detail-01, ortho          thin rod with collars, 33 px beyond the hull edge (7.7 m)
//  dorsal tower         ortho side, mini-01       x=128..140, mast top 50 px over the axis (11.8 m)
//  bow barrels (twin)   front-01, 3q-03, README   from the lower bow face, 0.16 of the length ahead of the pod noses
// Inferred: the pod rack and port positions on each
// pod's outer face, the deck greebles' layout, the bow face detail (front-01 and bottom-01 show a dark machinery recess).
export const olympusLength=56;
const r2=v=>Math.round(v*100)/100;

// Pods: four long cylinders at the hull's corners, an ogive nose with a yellow tip forward and a short taper aft.
export const olympusPods=Object.freeze({xs:Object.freeze([-6.3,6.3]),ys:Object.freeze([4.1,-4.1]),r:2,nose:28,body:24,tail:-4,end:-7});
// Hull sections [z, half-width, bottom, top]: the bow face slopes back to the deck (front-01: a wedge top), a narrow
// forward body between the pods, a flare to the wide aft body that the pods sink into (detail-02), an aft face.
export const olympusHull=Object.freeze([
  Object.freeze([24.5,3.2,-3,1.3]),Object.freeze([17,3.9,-3.8,3.2]),Object.freeze([5.5,3.9,-3.8,3.2]),
  Object.freeze([1.5,7.4,-5.4,5]),Object.freeze([-14,7.4,-5.4,5]),
]);
// Pylons tying the forward body to the pods (front-01, bottom-01: the pods stand off the narrow bow).
export const olympusPylons=Object.freeze([20.5,11]);
// Engine block (ribbed, detail-02) and the hex plate on its aft face, flat top and bottom, seven nozzles (rear-01).
export const olympusEngine=Object.freeze({fore:-13.5,aft:-20.5,half:4.6,bottom:-4.2,top:3.8,hexR:4.4,hexAft:-21.2,ring:2.5,nozzleR:.72});
// Corner thruster housings (the four arch parts, detail-02), at the engine's diagonals, each with a glowing nozzle
// (3q-02, 3q-03), and the fins: per housing one claw sweeping aft and out sideways and one aft and up or down
// (rear-01, 3q-02), each a blade with a shorter prong; reach is the outward run of the blade tips from the housing axis.
export const olympusCorners=Object.freeze({x:6,y:4.6,fore:-13,aft:-18.6,nozzleAft:-19.4,size:3.6,glowR:1.15});
export const olympusFins=Object.freeze({root:Object.freeze([-15.5,-19.4]),tip:-28,lateral:4,vertical:3.6,thick:.35});
// Each claw (rear-01, 3q-02): a root plate in the housing and three tapered prongs fanned 10 degrees apart from it toward
// the blade tip, in the claw's plane: [u outward from the housing axis, z] points, convex.
const CLAW_ROOT=Object.freeze([[1.6,-15.5],[3,-16.6],[3.2,-19.4],[1.6,-19.2]].map(p=>Object.freeze(p)));
export function olympusClaw(reach){
  const b=[2.3,-18],t=[reach+.2,olympusFins.tip],th=Math.atan2(t[1]-b[1],t[0]-b[0]),len=Math.hypot(t[0]-b[0],t[1]-b[1]);
  const prongs=[[-10,.9],[0,1],[10,.9]].map(([deg,k])=>{const a=th+deg*Math.PI/180,e=[Math.cos(a),Math.sin(a)],p=[-e[1],e[0]],l=len*k;
    const at=(s,w)=>[r2(b[0]+e[0]*s+p[0]*w),r2(b[1]+e[1]*s+p[1]*w)];
    return Object.freeze([at(0,.45),at(l,.06),at(l,-.06),at(0,-.45)]);});
  return Object.freeze({root:CLAW_ROOT,prongs:Object.freeze(prongs)});
}
// Port side cannon (perpendicular, top-01, front-01), starboard boom (detail-01) and the dorsal tower (ortho side).
export const olympusCannon=Object.freeze({z:-1,y:0,root:-7.2,collar:-13.5,end:-20.4,r:2,cut:35});
export const olympusBoom=Object.freeze({z:-1,y:0,root:7.2,end:15.1,r:.32});
export const olympusTower=Object.freeze({z:-1,half:1.8,length:4.6,top:7.4,capTop:9,mastTop:11.8});
export const olympusDome=Object.freeze({z:-8.5,r:2,h:1.5});
// Twin bow barrels (pulse cannons) under the bow face in a root housing.
export const olympusBarrels=Object.freeze({xs:Object.freeze([-1.3,1.3]),y:-1.6,root:24,housing:26,muzzle:37,r:.3});
// Pod turrets on the ring near each nose (detail-02: a round ring on every pod), on the pod's outer face.
const podOut=(x,y)=>[Math.sign(x)*.6,Math.sign(y)*.8];
export const olympusPodTurrets=Object.freeze(olympusPods.xs.flatMap(x=>olympusPods.ys.map(y=>{
  const [ox,oy]=podOut(x,y),l=Math.hypot(ox,oy),k=(olympusPods.r+.5)/l;
  return Object.freeze({id:(x>0?'starboard':'port')+'-'+(y>0?'upper':'lower')+'-pod',at:Object.freeze([r2(x+ox*k),r2(y+oy*k),20])});
})));
export const olympusPodOutward=podOut;

// Gun seats for a fleet fit: the twin bow pulse cannons at their muzzles, the port side cannon at its muzzle and the
// four pod turrets (canon loadout notes: 2 pulse, a missile rack, an interceptor).
export const olympusGunMounts=Object.freeze([
  ...olympusBarrels.xs.map(x=>Object.freeze({id:(x>0?'starboard':'port')+'-bow-gun',offset:Object.freeze([x,olympusBarrels.y,olympusBarrels.muzzle])})),
  Object.freeze({id:'port-side-cannon',offset:Object.freeze([olympusCannon.end,olympusCannon.y,olympusCannon.z])}),
  ...olympusPodTurrets.map(t=>Object.freeze({id:t.id+'-turret',offset:t.at})),
]);
// Missile racks: the hatch grid on each pod's outer face (detail-02), mid-pod.
export const olympusMissileMounts=Object.freeze(olympusPods.xs.flatMap(x=>olympusPods.ys.map(y=>{
  const [ox,oy]=podOut(x,y),l=Math.hypot(ox,oy),k=olympusPods.r/l;
  return Object.freeze({id:(x>0?'starboard':'port')+'-'+(y>0?'upper':'lower')+'-rack',offset:Object.freeze([r2(x+ox*k),r2(y+oy*k),12])});
})));

// Collision boxes [x, y, z, width, height, depth]: forward and aft hull, the four pods, engine block, corner housings,
// fin groups, tower, dome, side cannon, boom and the bow barrels with their housing. Thin masts are left out.
export function olympusBoxSpecs(){
  const H=olympusHull,P=olympusPods,E=olympusEngine,C=olympusCorners,F=olympusFins,K=olympusCannon,B=olympusBoom,T=olympusTower,G=olympusBarrels;
  const specs=[
    [0,(H[1][2]+H[1][3])/2,(H[0][0]+H[2][0])/2,2*H[1][1],H[1][3]-H[1][2],H[0][0]-H[2][0]],
    [0,(H[3][2]+H[3][3])/2,(H[2][0]+H[4][0])/2,2*H[3][1],H[3][3]-H[3][2],H[2][0]-H[4][0]],
    [0,(E.bottom+E.top)/2,(E.fore+E.hexAft)/2,2*E.half,E.top-E.bottom,E.fore-E.hexAft],
    [0,T.capTop/2+H[3][3]/2,T.z,2*T.half,T.capTop-H[3][3],T.length],
    [0,H[3][3]+olympusDome.h/2,olympusDome.z,2*olympusDome.r,olympusDome.h,2*olympusDome.r],
    [(K.root+K.end-K.r*Math.tan(K.cut*Math.PI/180))/2,K.y,K.z,K.root-K.end+K.r*Math.tan(K.cut*Math.PI/180),2*K.r+.4,2*K.r+.4],
    [(B.root+B.end)/2,B.y,B.z,B.end-B.root,2*B.r+.6,2*B.r+.6],
    [0,G.y,(G.root+G.muzzle)/2,G.xs[1]-G.xs[0]+2*G.r+1.2,2*G.r+1.2,G.muzzle-G.root],
  ];
  for(const x of P.xs)for(const y of P.ys)specs.push([x,y,(P.nose+P.end)/2,2*P.r,2*P.r,P.nose-P.end]);
  for(const sx of [-1,1])for(const sy of [-1,1]){
    specs.push([sx*C.x,sy*C.y,(C.fore+C.nozzleAft)/2,C.size,C.size,C.fore-C.nozzleAft]);
    // Fin boxes: the sideways claw and the up or down claw, from the housing axis to the prong tips.
    const ext=reach=>{const pts=[...olympusClaw(reach).root,...olympusClaw(reach).prongs.flat()];
      return [Math.max(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1]))];};
    const [ul,zl]=ext(F.lateral),[uv,zv]=ext(F.vertical);
    specs.push([sx*(C.x+ul/2),sy*C.y,(F.root[0]+zl)/2,ul,1,F.root[0]-zl],[sx*C.x,sy*(C.y+uv/2),(F.root[0]+zv)/2,1,uv,F.root[0]-zv]);
  }
  return specs.map(s=>s.map(r2));
}
