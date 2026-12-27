// Torn pieces of an Earth ship, in tactical metres: set pieces any mission can place. The client meshes (apps/client/earth-wreck.js) and the
// collision boxes read this layout. Three shapes, each a hull of its own, so that a mission picks the piece by its hull id:
//   earth-wreck-disc    a wedge of a disc's rim: face plating, the window band, two decks behind it
//   earth-wreck-hull    a length of a round hull, open along the top: ribs and stringers stand out of both ends
//   earth-wreck-engine  the stub of a tank with its engine and claws
export const earthWrecks=Object.freeze({
  // The arc's middle points up; `drop` puts the middle of the piece at the origin.
  disc:Object.freeze({radius:80,inner:44,arc:.42,drop:62,front:5,back:-10}),
  // `gap` is half the open angle at the top.
  hull:Object.freeze({radius:13,half:25,gap:.95}),
  engine:Object.freeze({tank:10,fore:27,aft:4,radius:6.2,can:2,bell:-19,claw:-34}),
});
export const earthWreckIds=Object.freeze(['earth-wreck-disc','earth-wreck-hull','earth-wreck-engine']);

const {disc:D,hull:H,engine:E}=earthWrecks;
/** Collision boxes as [x,y,z,width,height,depth], a few metres inside the torn edges. */
export const earthWreckBoxes=Object.freeze({
  'earth-wreck-disc':[-2,-1,0,1,2].map(k=>{
    const a=k*D.arc/2.5,torn=Math.abs(k)*3,low=D.inner+4+torn,high=D.radius-1,r=(low+high)/2;
    return [Math.sin(a)*r,Math.cos(a)*r-D.drop,(D.front+D.back)/2,13,high-low,D.front-D.back-1];
  }),
  'earth-wreck-hull':[[0,-H.radius*.72,0,H.radius*1.3,H.radius*.55,2*H.half-4],
    ...[-1,1].map(s=>[s*H.radius*.8,-H.radius*.05,0,H.radius*.4,H.radius*1.05,2*H.half-6])],
  'earth-wreck-engine':[[0,0,(E.fore+E.aft)/2-1,E.tank*1.75,E.tank*1.75,E.fore-E.aft-4],[0,0,(E.can+E.bell)/2,E.radius*2,E.radius*2,E.can-E.bell],
    [0,E.radius*1.55,(E.can+E.claw)/2-2,2.4,E.radius*1.1,E.can-E.claw-8]],
});
