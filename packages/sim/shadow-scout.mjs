// Shadow scout in local tactical metres, +Z forward. Shared by the client mesh (apps/client/shadow-scout.js) and the
// collision boxes (ship-boxes.mjs), so the two never drift apart.
//
// Built from the canon PTEN/Warner CGI renders (private study copies, docs/reviews/evidence/ship-refs/shadow-scout/):
// side 600x362, top 600x501, bottom 600x495, front 600x420, rear 600x426. Silhouettes were measured per 6 px column
// and row (non-white pixels; the copyright captions blanked). Side and top are at one scale (ship 584 px long); the
// front view is 1.154x larger. All numbers below are side-view pixels: x along the hull (tail tip x=6 on the left,
// beak tip x=590 on the right), y down the side image, lat = lateral offset from the top-view centre line (y=248).
// Reading: the "head" (right in the side and top views) is the bow. The spine roots, both jaws and the two beak horns
// are there; the long spines sweep back from it and the paired tail prongs taper away at the stern. The front/rear
// renders give the same silhouette from either end, so they fix the lateral fan of each spine, not the direction.
//
//  part                 views            measured (px)                                         metres
//  overall              side, top        length x 6..590 = 584; lateral +-243; height y 5..353  52.0 x 43.3 x 31.0
//  body (loft)          side, top, front x 112..500; top y 194->162; keel y 244->270; the side-view  34.5 long, 24.4 wide,
//                                        chest (keel y 300 at x 414..428) is the jaw and ventral     9.5 deep (front view:
//                                        spine roots, off the centre line; half-width 46 (x=132) ->  9.8 m, 0.22 of span)
//                                        136 (x=440); a short snout between the jaws (x=480: y 207-221)
//  upper beak horns     side, top        lat +-32, tip (590,121); 51 px tall at x=552, 26 wide   paired, 8.0 past the snout
//  A: dorsal arch       side, front      rises from the beak (x 520) to an apex y=10 at x 376,   apex 18.5 above the axis
//                                        tip (316,22); lat +-30 (front view: straight bars)
//  B: inner hook        side, top, front root lat 70 at the head, apex y 31, tip (284,49) lat 146
//  C: outer claw        side, top, front root lat 105, apex y 65 (x 372), tip (256,95) lat 226; tall
//                                        blade (22 px tall, 12 wide)
//  D: outer ventral     side, top, front root at the keel (x 442), tip (166,320) lat 240; flat blade
//  E: inner ventral     side, top, front tip (108,335) lat 145; flat blade
//  F: keel spine        side, top, front lat +-30, lowest y 350, tip (70,342)
//  lower jaw horns      side, top        lat +-90, tip (560,294); 34 px wide, 19 tall at x 516-528
//  tail prongs          side, top        from the body at x 150, lat 56 at x 96, curving in to (6,233) lat 32
// Inferred: the body's cross-section (front view only shows the whole head end-on; taken as a flattened superellipse
// 22.8 x 9 m from the front-view body block); where each spine root enters the head (hidden in every view; placed
// inside the head mass so the roots read as grown from it); which side spine of each overlapping pair is upper/lower
// in the plan views (matched by tip position against the side view).
export const scoutK=52/584;                  // metres per side-view pixel
const K=scoutK;
const P=(x,y,lat)=>[lat*K,(218-y)*K,(x-298)*K];

// Body stations: [x, half-width, top y, keel y] (px) -> [z, half-width, bottom, top] (m).
const bodyRows=[
  [112,6,222,232],[120,26,214,238],[132,46,204,243],[150,60,194,245],[180,68,186,247],[210,76,183,249],[240,86,181,258],
  [270,95,179,266],[300,105,175,269],[336,113,170,266],[372,119,166,266],[396,125,164,268],[414,131,162,270],[428,134,162,270],
  [442,134,164,268],[456,122,172,262],[468,96,184,254],[478,62,196,244],[488,32,205,232],[496,12,211,224],[500,2,216,219],
];
export const scoutBody=Object.freeze(bodyRows.map(([x,w,t,b])=>Object.freeze([(x-298)*K,w*K,(218-b)*K,(218-t)*K])));
// The mouth: the snout tip between the jaws (the shadow-ray mount sits on it).
export const scoutMouth=Object.freeze(P(497,217,0));

// Starboard tubes (mirrored to port): [x, y, lat, lateral radius, vertical radius] in px. Radii end at 0 at the tips.
const tubeRows={
  upperJaw:[[430,192,50,28,30],[440,180,50,28,30],[470,165,42,24,32],[490,152,37,20,30],[515,140,34,16,26],[545,128,32,12,20],[570,122,32,7,11],[590,121,32,0,0]],
  arch:[[528,122,32,8,10],[522,96,31,13,17],[500,66,30,12,15],[478,44,30,11,12],[452,28,30,10,9],[426,17,30,9,7.5],
    [400,11,30,8,6.5],[376,10,30,7,6],[352,12,30,5.5,5],[336,16,30,4,3.5],[324,19,30,2.5,2],[316,22,30,0,0]],
  innerHook:[[446,190,62,20,22],[460,150,62,20,22],[484,118,72,17,20],[496,90,80,14,16],[488,68,92,11,13],[468,53,108,10,12],[444,43,124,9,10],[420,36,133,8,8.5],
    [396,32,138,7.5,7.5],[372,31,140,7,7],[348,33,139,6,6],[324,38,139,5,5],[306,43,141,3.5,3.5],[292,47,144,2,2],[284,49,146,0,0]],
  outerClaw:[[436,195,95,22,26],[450,170,95,22,26],[478,155,112,20,26],[494,138,128,16,24],[494,120,140,14,22],[472,104,150,13.5,21],[444,90,155,13.5,19],
    [420,75,159,13,14],[396,67,172,11,12],[372,65,184,8,11.5],[348,69,194,7,11.5],[324,76,202,7,11],[300,82,211,6.5,10],
    [288,86,216,5.5,9.5],[276,89,220,4.5,8.5],[264,92,224,3.5,7],[256,95,226,0,0]],
  lowerJaw:[[404,262,66,22,26],[420,250,70,24,24],[450,270,76,22,20],[476,286,83,18,15],[500,292,88,17,12],[520,293,90,14,10],[536,294,92,9,7],[550,294,95,5,4],[560,294,97,0,0]],
  outerVentral:[[430,250,95,20,18],[432,276,125,18,14],[426,292,142,16,11],[408,303,155,15,9.5],[384,314,165,12,7.5],[360,321,168,12,6],
    [336,326,173,11.5,4.5],[300,328,187,10.5,4],[264,327,202,9,4],[240,326,211,8,3.5],[216,324,221,7,3],[192,322,230,5,2.5],
    [176,321,236,3,1.8],[166,320,240,0,0]],
  innerVentral:[[484,292,80,14,13],[466,310,84,11,9],[444,321,88,9,6.5],[416,330,94,8,5.5],[384,338,104,7,4.5],[336,342,112,6.5,3.5],
    [288,342,117,6,3.2],[240,341,124,5.5,3],[192,339,132,4.5,2.5],[144,337,140,3,2],[120,335,143,1.5,1.2],[108,335,145,0,0]],
  keel:[[466,250,31,13,13],[486,290,31,13.5,12],[476,304,31,13.5,10],[462,316,31,13.5,7],[440,324,31,13,5.5],[408,334,30,12,4.5],[372,341,30,10,3.5],[336,348,30,8,3],
    [300,350,30,5,2.8],[264,350,30,5,2.7],[216,348,30,4.5,2.5],[168,346,30,4,2.2],[120,344,30,3,1.8],[90,343,30,2,1.2],[70,342,30,0,0]],
  tail:[[154,228,36,11,10],[130,237,48,8,7],[110,245,54,7,6.5],[96,251,56,7,6],[80,255,56,6,5],[64,256,54,5.5,4.5],
    [48,255,50.5,4.5,3.8],[36,251,46.5,3.5,3.2],[24,246,40.5,2.5,2.5],[14,240,35,1.5,1.4],[6,237,32,0,0]],
};
// Each tube point: [x, y, z, lateral radius, vertical radius] in metres, starboard side.
export const scoutTubes=Object.freeze(Object.fromEntries(Object.entries(tubeRows).map(([id,rows])=>
  [id,Object.freeze(rows.map(([x,y,lat,rl,rv])=>Object.freeze([...P(x,y,lat),rl*K,rv*K])))])));
