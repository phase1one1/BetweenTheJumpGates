// Bulk freighter (canon "Achilles" type, scaled up to eight long cargo slabs; apps/client/bulk-freighter.js, 2026-12-04).
// One layout in game metres, bow toward +Z, spine on the Z axis, shared by the client model and the sim hit boxes
// (ship-boxes.mjs) so the two cannot drift apart. The boxed hull stays inside +-64 m of the origin so the blast class
// (ship-blast.mjs: heavy below a 64 m radius) and the boarding class bonus stay what they were.
export const bulkFreighterLayout=Object.freeze({
  // Bow command disc: centre z, radius, top and underside heights at the centre.
  disc:Object.freeze({z:46,r:14,top:2.4,under:2.2}),
  antennaTip:68,
  bridge:Object.freeze({z:38,r:3.6,h:2.6}),
  // Banded spine from the drive sleeve (aft) to the disc neck (fore); a collar joint at the bay gap.
  spine:Object.freeze({r:5.5,fore:28,aft:-50}),
  joints:Object.freeze([-16]),
  // Ventral keel under the spine that carries the lower clamp arms: half-width, bottom, top.
  keel:Object.freeze({half:1.6,bottom:-13,top:-4.5}),
  // Drive block between the aft slabs, and its single bell.
  drive:Object.freeze({fore:-52,aft:-58,r:5.2,bell:3.8,bellLen:5}),
  // Cargo slabs, long and low (3q-01, 3q-02): per side two bays along the spine, each a stack of two tiers, hung
  // from a dark clamp frame beside the spine so its banded top shows above them. Inner face x, width, end slope,
  // edge chamfer, tiers [bottom y, top y], bays [aft z, fore z].
  modules:Object.freeze({inner:7,width:20,slope:4,chamfer:1.6,
    tiers:Object.freeze([Object.freeze([-15,-7]),Object.freeze([-6,2])]),
    bays:Object.freeze([Object.freeze([-60,-17]),Object.freeze([-15,28])])}),
});

// Hit boxes as [x,y,z,width,height,depth] centres and sizes: disc, spine, drive, keel, and per side every slab.
export function bulkFreighterBoxSpecs(){
  const {disc:D,spine:P,drive:E,modules:M,keel:K}=bulkFreighterLayout;
  const specs=[
    [0,(D.top-D.under)/2,D.z,2*D.r*.86,D.top+D.under,2*D.r*.86], // disc (inscribed square-ish slab)
    [0,(D.top-D.under)/2,D.z,2*D.r*.5,D.top+D.under,2*D.r],       // disc fore-aft core
    [0,0,(P.fore+P.aft)/2,2*P.r,2*P.r,P.fore-P.aft],              // spine
    [0,0,(E.fore+E.aft-E.bellLen)/2,2*E.r,2*E.r,E.fore-E.aft+E.bellLen], // drive block and bell
    [0,(K.top+K.bottom)/2,(P.fore+P.aft)/2,2*K.half,K.top-K.bottom,P.fore-P.aft], // ventral keel
  ];
  for(const s of [-1,1])for(const [z0,z1] of M.bays)for(const [y0,y1] of M.tiers)
    specs.push([s*(M.inner+M.width/2),(y0+y1)/2,(z0+z1)/2,M.width,y1-y0,z1-z0]);
  return specs;
}
