// Dark ship in local tactical metres, +Z forward (chapter 5 visual item C6). Shared by the client mesh (apps/client/dark-ship.js)
// and the collision boxes (ship-boxes.mjs), like shadow-scout.mjs. A medium warship: about 74 m long, 36 m across the blades.
// Design (invented from canon descriptions and fan renders of the late-war raider silhouette; no frame-accurate source exists):
// a ribbed spindle body with a narrow neck behind the head, a beaked prow between two claw-like forward prongs, four swept
// blades aft and a dorsal spine. It shares the Shadow family's spines and claws without copying any Shadow hull.
// Body stations: [z, half-width, bottom, top]. Starboard tubes (mirrored to port): [x, y, z, lateral radius, vertical radius].
const body=[
  [-34,.5,-.5,.5],[-31,2.6,-2.2,2.2],[-26,4.2,-3.2,3.4],[-20,3.6,-2.8,3],[-14,3.4,-2.6,2.8],[-8,4.8,-3.6,4],[-2,6.4,-4.6,5.2],
  [6,7.4,-5.2,5.8],[14,6.8,-4.8,5.4],[21,5.4,-3.8,4.4],[27,3.8,-2.8,3.2],[31,2.2,-1.8,2],[33.4,.5,-.5,.5],
];
const girth=1.25;// the hull is a little heavier than its first sketch, so the blades do not swallow it
export const darkShipBody=Object.freeze(body.map(([z,w,b,t])=>Object.freeze([z,w*girth,b*girth,t*girth])));
const tubeRows={
  // Forward claws: grown from the shoulders, bowing outward then closing on the line of fire.
  claw:[[6,-1.4,8,3,2.4],[10,-1.8,16,2.8,2.3],[12.4,-2.2,24,2.3,1.9],[11.6,-2.4,32,1.7,1.4],[8.4,-2.2,38,1.1,.9],[4.4,-1.8,42,0,0]],
  // Aft blades: long, flat and swept, the outer pair reaching past the tail.
  bladeOuter:[[7,.6,6,4,1.6],[11,.8,-6,4.2,1.4],[14,1,-18,3,1.1],[16,1.2,-30,1.8,.8],[17,1.3,-42,0,0]],
  bladeInner:[[5.5,-1.2,2,3.2,1.3],[7.5,-1.4,-10,2.8,1.1],[9,-1.6,-24,1.8,.8],[10,-1.8,-38,0,0]],
  // Beak horn: a slim upper hook over the prow.
  horn:[[1.6,2.4,14,1.2,1.4],[1.8,4,22,.9,1.2],[1.3,3.8,30,.6,.8],[.6,2.2,36.5,0,0]],
};
export const darkShipTubes=Object.freeze(Object.fromEntries(Object.entries(tubeRows).map(([id,rows])=>
  [id,Object.freeze(rows.map(r=>Object.freeze(r)))])));
// The dorsal spine runs down the centre line (x=0, drawn once): [x, y, z, lateral radius, vertical radius].
export const darkShipSpine=Object.freeze([[0,4,-4,.5,1.2],[0,8,-12,.5,2.4],[0,9.4,-22,.45,2.6],[0,6.4,-32,.3,2],[0,3.4,-39,0,0]].map(r=>Object.freeze(r)));
// The cutting beam leaves the beak tip.
export const darkShipMuzzle=Object.freeze([0,-.2,33.4]);
