// Earthforce One, the Earth President's ship (canon: Survivors, Chrysalis), in tactical metres, +Z forward. The client mesh
// (apps/client/earthforce-one.js), the collision boxes, the drive plumes and the mission lights all read this layout.
// A flat-faced disc flies first, with a small command saucer ahead of it on a truss. Behind it sit four tanks in a diamond, one
// engine on each, and a long six-sided radiator blade standing out from each tank.
export const earthforceOne=Object.freeze({
  discRadius:80,discFront:61,discBack:28,
  saucer:Object.freeze({z:94,y:3,radius:18,half:4}),
  tank:Object.freeze({offset:17,radius:10,fore:8,aft:-52}),
  engine:Object.freeze({fore:-56,aft:-76,radius:6.2,prongs:-108}),
  // Half-chord along the keel at each distance from it.
  blade:Object.freeze({z:-7,thick:1.8,outline:Object.freeze([[27,7],[52,19],[141,5]].map(Object.freeze))}),
});
/** The four cardinal directions the tanks, engines and blades stand in: starboard, top, port, bottom. */
export const earthforceOneArms=Object.freeze([[1,0],[0,1],[-1,0],[0,-1]].map(Object.freeze));

const S=earthforceOne;
/** Collision boxes as [x,y,z,half width,half height,half length]: saucer, truss, the disc as stacked slabs, tanks, engines, blades. */
export function earthforceOneBoxes(){
  const z=(S.discFront+S.discBack)/2,h=(S.discFront-S.discBack)/2,R=S.discRadius,rows=[
    [0,S.saucer.y,S.saucer.z,S.saucer.radius*.9,S.saucer.half,S.saucer.radius*.9],[0,0,70,5,5,12],
    // Three slabs across the disc: they fill it to within a few metres of the rim.
    [0,0,z,R*.94,R*.34,h],...[-1,1].map(s=>[0,s*R*.56,z,R*.72,R*.22,h]),...[-1,1].map(s=>[0,s*R*.86,z,R*.4,R*.1,h*.8]),
    [0,0,22,34,34,8]];
  const T=S.tank,E=S.engine;
  for(const [x,y] of earthforceOneArms){
    rows.push([x*T.offset,y*T.offset,(T.fore+T.aft)/2,T.radius*.9,T.radius*.9,(T.fore-T.aft)/2]);
    rows.push([x*T.offset,y*T.offset,(E.fore+E.aft)/2-8,E.radius,E.radius,(E.fore-E.aft)/2+10]);
    const [root,wide,tip]=S.blade.outline;
    for(const [a,b,chord] of [[root[0],wide[0],14],[wide[0],(wide[0]+tip[0])/2,15],[(wide[0]+tip[0])/2,tip[0],8]]){
      const mid=(a+b)/2,half=(b-a)/2,thin=S.blade.thick;
      rows.push([x*mid,y*mid,S.blade.z,x?half:thin,y?half:thin,chord]);
    }
  }
  return rows;
}
/** Main drive nozzles [x,y,z,diameter] and two small braking jets on the disc rim. */
export const earthforceOneDrives=Object.freeze([
  Object.freeze(earthforceOneArms.map(([x,y])=>Object.freeze([x*S.tank.offset,y*S.tank.offset,S.engine.aft,9.2]))),
  Object.freeze([-1,1].map(s=>Object.freeze([s*60,0,S.discFront+.5,1.8]))),
]);
