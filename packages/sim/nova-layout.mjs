// EarthForce Nova-class dreadnought geometry in game metres (+Z bow, +Y up), shared by the client model
// (apps/client/nova.js), its collision boxes (ship-boxes.mjs) and its gun and launch seats (exported below for a future
// fleet-roster.mjs fit; the Nova is not registered for play yet, 2026-12-04).
// Profile measured off the painted AoG miniature photographed side-on (nova-mini-side-01.jpg, the left ship: bow face
// x=64 .. engine nozzle ends x=508 = 444 px), plan widths off nova-mini-top-01.jpg and the fan plan render
// nova-top-02.jpg, shapes and the bow masts from the canon CGI frame nova-3q-01.png. Scale: no source read gives a
// length; the Wertzone says the Omega began as a refit of the Nova's spaceframe, so the hull is the Omega's game
// length, 264 m (apps/client/omega.js), 0.595 m per side-view pixel.
export const novaLength=264;
const K=264/444;
const r2=v=>Math.round(v*100)/100;
const Z=px=>r2((286-px)*K), Y=py=>r2((85-py)*K);

// Bow block: an upper slab +-17 m wide (side outline [z, y], measured) over a V keel that narrows to +-2.5 m at its
// flat bottom (front-01: a shield seen bow-on; 3q-01: the sloped lower face carrying the hazard-framed marking).
// The slab top is raised 11.1 m over the miniature's (side-01 y=54 -> 18.4 m) so the bow towers over the dorsal
// turrets as it does in the CGI frame (3q-01, which outranks the miniature); both top chamfers keep their measured run.
const BOW_TOP=29.5;
export const novaBow=Object.freeze({
  half:17,
  outline:Object.freeze([[Z(76),BOW_TOP],[Z(66),r2(BOW_TOP-(Y(54)-Y(72)))],[Z(64),Y(123)],[Z(123),Y(123)],[Z(123),r2(BOW_TOP-(Y(54)-Y(69)))],[Z(111),BOW_TOP]]),
  keel:Object.freeze({top:Y(123),bottom:Y(163),half:2.5,frontTop:Z(64),frontBottom:Z(83),aftBottom:Z(96),aftTop:Z(120)}),
});
// Two forward sensor pods under the bow slab, on the keel's front slope (3q-01: a drum with a rounded nose ahead of
// the hazard-framed face): lateral x, height y, aft and fore ends, radius.
export const novaBowPods=Object.freeze({x:9,y:-27,aft:118,fore:136,r:3.6});
// Half-width of the keel's sloped flank at height y.
export const novaKeelHalf=y=>{const {top,bottom,half}=novaBow.keel;return novaBow.half-(novaBow.half-half)*(top-y)/(top-bottom);};

// Spine: box beam from inside the bow to inside the stern block (side y 62..112). Plan +-13 m (0.10 of the length):
// the miniature's plan (top-01) reads wider than the fan plan's 0.08 once its gun groups are measured (review round 4).
export const novaSpine=Object.freeze({half:13,top:13.5,bottom:-16,fore:100,aft:-64});
// Gun clusters: a collar round the spine at each (side x=188, 305, 395), carrying a dorsal, a ventral and a turret on
// each flank, every one a twin-barrel pulse cannon lying forward (side-01, 3q-01).
export const novaCollars=Object.freeze([58,-11,-58]);
export const novaCollar=Object.freeze({length:10,half:16,top:16.5,bottom:-19});

// Stern block: flares in plan from the spine to +-19 m (top-02: a trapezoid), with vertical rib slots (3q-01, top-02).
export const novaStern=Object.freeze({fore:-62,flareEnd:-84,aft:Z(455),foreHalf:14.5,foreTop:14.5,foreBottom:-17,half:19,top:19,bottom:-19});
// Four drives in a 2 x 2 square (side-01 nozzles at y 54..76 and 89..109; top-02 two abreast): a grey collar, the red
// band and the blue nozzle (painted miniatures and top-02), each 12 m across.
export const novaDrives=Object.freeze({xs:Object.freeze([-10.5,10.5]),ys:Object.freeze([11.5,-8.5]),r:6,
  collar:Z(455),band:r2(Z(455)-3.5),nozzle:Z(470),end:Z(508)});
// Stern spike between the drives (side-01 x=470..520).
export const novaSpike=Object.freeze({y:1.5,fore:Z(455),tip:Z(520),r:3.2});

// Twin-barrel turrets: mount box centre, size [w, h, l], barrel axis offsets [dx, dy] from the mount centre, barrel
// length forward of the mount and barrel radius. Bow turrets: two per flank on the bow block, barrels reaching
// 20 m ahead of the bow face (side-01 x=27..35, four barrels at y 80, 93, 103, 115; 3q-01).
// Spine clusters (side-01): a dorsal and a ventral turret, and an upper and a lower flank turret on each side (the
// flank barrels show at y 63..75 and 97..120 in side-01). Barrels are thick: side-01 tubes 0.018..0.020 of the length,
// the CGI bow guns about 0.017, so 2.4 m radius. The flank guns reach +-26 m (top-01 gun groups 0.20..0.21 of the length
// across), each mount running out from the collar.
const BARREL_R=2.4;
function turret(id,[x,y,z],size,pair,length){
  return Object.freeze({id,at:Object.freeze([x,y,z]),size:Object.freeze(size),barrels:Object.freeze(pair.map(Object.freeze)),length,r:BARREL_R});
}
export const novaTurrets=Object.freeze((()=>{
  const out=[],{length:cl,half:ch,top:ct,bottom:cb}=novaCollar,ml=12;
  for(const s of [1,-1]){
    const side=s>0?'starboard':'port';
    // Long mounts covering most of the bow flank (3q-01).
    out.push(turret(side+'-prow',[s*21,-.9,105],[8,11,18],[[0,3.4],[0,-3.4]],38));
    out.push(turret(side+'-bow-lower',[s*21,-14.25,105],[8,11,18],[[0,3.4],[0,-3.4]],38));
  }
  novaCollars.forEach((cz,i)=>{
    const n=i+1,front=i===0?94:cz+ml/2+32;   // the forward cluster's barrels stop short of the bow block
    out.push(turret('dorsal-'+n,[0,ct+5,cz],[13,7.5,ml],[[3.4,0],[-3.4,0]],front-(cz+ml/2)));
    out.push(turret('ventral-'+n,[0,cb-5,cz],[13,7.5,ml],[[3.4,0],[-3.4,0]],front-(cz+ml/2)));
    for(const s of [1,-1])for(const [tier,y] of [['upper',8],['lower',-11]])
      out.push(turret((s>0?'starboard':'port')+'-'+tier+'-'+n,[s*(ch+5),y,cz],[10,12,ml],[[s*1.5,3.4],[s*1.5,-3.4]],front-(cz+ml/2)));
  });
  return out;
})());
// Muzzle point (between the two barrels) of a turret, in hull metres.
export const novaMuzzle=t=>{const m=i=>t.barrels.reduce((a,b)=>a+b[i],0)/t.barrels.length;
  return [r2(t.at[0]+m(0)),r2(t.at[1]+m(1)),r2(t.at[2]+t.size[2]/2+t.length)];};
// Gun seats for a fleet fit: every turret's muzzle, ids as above (starboard first, then port).
export const novaGunMounts=Object.freeze(novaTurrets.map(t=>Object.freeze({id:t.id,offset:Object.freeze(novaMuzzle(t))})));
// Launch points abeam the mid collar, clear of every box (no reference shows a hangar; inferred, like the Omega's).
export const novaLaunchMounts=Object.freeze([
  Object.freeze({id:'port-fighter-bay',offset:Object.freeze([-40,0,-11])}),
  Object.freeze({id:'starboard-fighter-bay',offset:Object.freeze([40,0,-11])}),
]);

// Collision boxes [x, y, z, width, height, depth]: bow slab and its chamfered top, the keel in two bands, spine,
// collars, stern block in two steps, drives, spike, bow pods and the gun groups (below). Masts and the bow boom
// are left out (thin).
export function novaBoxSpecs(){
  const B=novaBow,KL=B.keel,S=novaSpine,C=novaCollar,T=novaStern,D=novaDrives;
  const [front,aft]=[B.outline[2][0],B.outline[3][0]],slabTop=B.outline[4][1],top=B.outline[0][1];
  const specs=[
    [0,(slabTop+KL.top)/2,(front+aft)/2,2*B.half,slabTop-KL.top,front-aft],
    [0,(top+slabTop)/2,(B.outline[0][0]+B.outline[5][0]+front+aft)/4,2*B.half,top-slabTop,(B.outline[0][0]+front)/2-(B.outline[5][0]+aft)/2],
  ];
  // Keel bands: each as wide as the V at its mid height, as long as the keel there.
  const zAt=(y,a,b)=>a+(b-a)*(KL.top-y)/(KL.top-KL.bottom);
  const mid=(KL.top+KL.bottom)/2;
  for(const [y0,y1] of [[KL.top,mid],[mid,KL.bottom]]){
    const ym=(y0+y1)/2,f=zAt(ym,KL.frontTop,KL.frontBottom),a=zAt(ym,KL.aftTop,KL.aftBottom);
    specs.push([0,ym,(f+a)/2,2*novaKeelHalf(ym),y0-y1,f-a]);
  }
  const PD=novaBowPods;
  for(const s of [-1,1])specs.push([s*PD.x,PD.y,(PD.aft+PD.fore)/2,2*PD.r,2*PD.r,PD.fore-PD.aft]);
  specs.push([0,(S.top+S.bottom)/2,(S.fore+S.aft)/2,2*S.half,S.top-S.bottom,S.fore-S.aft]);
  for(const cz of novaCollars)specs.push([0,(C.top+C.bottom)/2,cz,2*C.half,C.top-C.bottom,C.length]);
  specs.push([0,(T.foreTop+T.foreBottom+T.top+T.bottom)/4,(T.fore+T.flareEnd)/2,T.foreHalf+T.half,(T.foreTop-T.foreBottom+T.top-T.bottom)/2,T.fore-T.flareEnd],
    [0,(T.top+T.bottom)/2,(T.flareEnd+T.aft)/2,2*T.half,T.top-T.bottom,T.flareEnd-T.aft]);
  for(const x of D.xs)for(const y of D.ys)specs.push([x,y,(D.collar+D.end)/2,2*D.r+1.8,2*D.r+1.8,D.collar-D.end]);
  specs.push([0,novaSpike.y,(novaSpike.fore+novaSpike.tip)/2,2*novaSpike.r,2*novaSpike.r,novaSpike.fore-novaSpike.tip]);
  // Turrets in groups (each side's bow guns; per collar the dorsal, the ventral and each flank's pair): one box round
  // the group's mounts and barrels, so the gun battery stays 14 boxes.
  const groups=new Map();
  for(const t of novaTurrets){
    const key=/prow|bow/.test(t.id)?'bow'+Math.sign(t.at[0]):t.id.replace(/upper|lower/,'flank');
    const [x,y,z]=t.at,[w,h,l]=t.size,lo=[x-w/2,y-h/2,z-l/2],hi=[x+w/2,y+h/2,z+l/2+t.length];
    for(const [dx,dy] of t.barrels){lo[0]=Math.min(lo[0],x+dx-t.r);hi[0]=Math.max(hi[0],x+dx+t.r);lo[1]=Math.min(lo[1],y+dy-t.r);hi[1]=Math.max(hi[1],y+dy+t.r);}
    const g=groups.get(key);
    groups.set(key,g?[g[0].map((v,i)=>Math.min(v,lo[i])),g[1].map((v,i)=>Math.max(v,hi[i]))]:[lo,hi]);
  }
  for(const [lo,hi] of groups.values())specs.push([0,1,2].map(i=>(lo[i]+hi[i])/2).concat([0,1,2].map(i=>hi[i]-lo[i])));
  return specs.map(s=>s.map(r2));
}
