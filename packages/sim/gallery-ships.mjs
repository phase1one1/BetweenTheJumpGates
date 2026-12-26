// The three hulls of the unnamed people who probe the station ("A View from the Gallery", 2262), in game metres, +Z forward. Our own
// design. The client meshes (apps/client/gallery-*.js), the collision boxes, the drive plumes and the gun seats all read this file.
//
// One idea, three sizes: a split hoop hung from a high keel. A hoop is a ring of wedge blocks, open at the bottom, leaning forward at
// the crown, and the thing the ship exists for hangs in the middle of it: an eye (scout), a cutting collar (breacher), a brood of
// breachers (carrier). The open ends carry a shoe: a gun, a clamp or a drive.
const freeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const DOWN=-Math.PI/2;

// Hoop: centre height y and station z, middle radius, radial thickness, axial depth, forward lean of the crown (radians), half-angle
// of the opening at the bottom, number of blocks (odd: one block is the crown).
// Keel stations: [z, half width, bottom, top].
export const galleryScout=freeze({
  hoops:[{y:0,z:1.4,radius:4.1,thick:.95,depth:1.35,lean:.34,gap:.6,blocks:9}],
  keel:[[5.3,.3,4.05,4.35],[4.3,.72,3.65,4.95],[2.8,.95,3.35,5.15],[.2,.92,3,4.85],[-3,.82,2.25,4],[-6,.72,1.5,3.05],[-7.8,.62,1.15,2.55]],
  eye:{at:[0,.1,2.2],radius:1.75},
  neck:[[1.1,1.2,-1.1,1.3],[-.6,1.05,-.6,1.95],[-2.3,.85,.35,2.65],[-5.4,.4,1.85,2.5]],
  shoe:{fore:2,aft:-2,radius:.62,muzzle:2.8},
  tail:{at:[0,1.85,-8.5],radius:.72},shoeDrive:.44,
});
export const galleryBreacher=freeze({
  hoops:[{y:0,z:3.4,radius:5.3,thick:1.5,depth:2.3,lean:.1,gap:.64,blocks:9},{y:.3,z:-5,radius:4.35,thick:1.2,depth:1.8,lean:.24,gap:.62,blocks:9}],
  keel:[[6.6,.5,5.7,6.2],[5.4,1.15,5,7.1],[2.6,1.4,4.6,7.3],[-3,1.3,3.9,6.5],[-8,1.1,2.6,5],[-11.2,.95,1.7,3.9]],
  // The boarding tunnel: bands shrunk on over one another, [aft, fore, radius].
  bands:[[-9.4,-5.4,2.55],[-5.4,-1.2,3.05],[-1.2,3,3.5],[3,6.3,3.15]],
  collar:{fore:8.7,aft:6.1,outer:3.4,inner:2.45,teeth:9.5},
  // Six clamps on the forward hoop: elbow and tip as [distance from the axis, z].
  clamps:{angles:[60,120,3,177,-50,-130].map(d=>d*Math.PI/180),root:[5.3,4.6],elbow:[6.35,8.6],tip:[4.75,11.1],width:1.15},
  shoe:{fore:2.2,aft:-2.8,radius:.95},
  tail:{at:[0,2.8,-12],radius:1.05},shoeDrive:.74,guns:[.52,6.55,8.1],
});
export const galleryCarrier=freeze({
  hoops:[{y:0,z:70,radius:53,thick:9.5,depth:13,lean:.3,gap:.6,blocks:13},{y:0,z:22,radius:43,thick:8,depth:11,lean:.3,gap:.95,blocks:9},
    {y:0,z:-12,radius:41,thick:8,depth:11,lean:.3,gap:.95,blocks:9},{y:0,z:-45,radius:36,thick:7.4,depth:10.5,lean:.3,gap:.95,blocks:9},
    {y:0,z:-77,radius:29,thick:6.8,depth:10,lean:.3,gap:.62,blocks:9}],
  keel:[[119,2.2,47.5,50],[108,7,43.5,55.5],[88,10,41.5,60],[60,10.5,38.5,57.5],[35,11,35,54],[0,11,33,51.5],[-34,10,28,46],[-68,9,21,38.5],[-88,9,15.5,32]],
  // Armour shells hang between the hoops from this angle over the crown to its mirror; the belly stays open.
  shell:{bays:[1,2,3],from:-.34,plates:8,thick:2.6},
  eye:{at:[0,1,82],radius:15.5},
  neck:[[72,10.5,-9.5,12],[54,8.5,-7.5,13],[34,12,-10,20]],
  trunk:[[36,11,-10,20],[22,14.5,-13,24],[-34,14,-13,23],[-62,11,-9,19],[-84,8.5,0,19],[-92,8,7,21]],
  // Breachers held nose-in on the trunk: [z, angle about the trunk's axis].
  brood:{axis:4,stand:28,seats:[-1.5,-34].flatMap(z=>[-31,-90,-149].map(d=>[z,d*Math.PI/180]))},
  block:[[-84,9,14.5,33],[-91,13.4,12.8,32],[-104,12.4,12.4,29]],
  shoe:{fore:12,aft:-11,radius:4.6,muzzle:17},
  tail:{at:[6.3,20.7,-109],radius:5},shoeDrive:3.7,
  turrets:{hoops:[1,3],angle:.16,stand:7},
});

/** Point of a hoop at angle a (0 starboard, a quarter turn is the crown), distance r from its centre and w along its own axis. */
export function hoopPoint(H,a,r=H.radius,w=0){
  const up=r*Math.sin(a),c=Math.cos(H.lean),s=Math.sin(H.lean);
  return [r*Math.cos(a),H.y+up*c-w*s,H.z+up*s+w*c];
}
/** First and last angle of a hoop's ring of blocks. */
export const hoopArc=H=>[DOWN+H.gap,DOWN+2*Math.PI-H.gap];
/** Radial thickness at angle a: heaviest at the crown, where the hoop hangs from the keel. */
export const hoopThick=(H,a)=>H.thick*(1.28-.5*Math.min(1,Math.abs(a-Math.PI/2)/(Math.PI-H.gap)));
/** The two open ends, starboard first. */
export const hoopEnds=H=>[hoopPoint(H,DOWN+H.gap),hoopPoint(H,DOWN-H.gap)];

// Collision boxes as [x,y,z,width,height,depth,angles]: the form ship-boxes.mjs reads.
function hoopBoxes(H,count,[from,to]=hoopArc(H),thick,depth=H.depth){
  const step=(to-from)/count;
  return Array.from({length:count},(_,i)=>{
    const a=from+(i+.5)*step;
    return [...hoopPoint(H,a,H.radius*(1+Math.cos(step/2))/2),thick??hoopThick(H,a),2*H.radius*Math.sin(step/2)*1.02,depth,{pitch:-H.lean,roll:-a}];
  });
}
const beamBoxes=rows=>rows.slice(1).map(([z,w,b,t],i)=>{
  const [z0,w0,b0,t0]=rows[i];
  return [0,(b+t+b0+t0)/4,(z+z0)/2,w+w0,(t-b+t0-b0)/2,Math.abs(z0-z)];
});
const eyeBox=({at,radius})=>[...at,radius*1.8,radius*1.8,radius*2];
// A shoe is a pod along the ship on each open end of a hoop; its stations are measured from that end.
const shoeBoxes=(H,{fore,aft,radius})=>hoopEnds(H).map(([x,y,z])=>[x,y,z+(fore+aft)/2,radius*2,radius*2,fore-aft]);

export function galleryScoutBoxes(){
  const S=galleryScout;
  return [...hoopBoxes(S.hoops[0],9),...beamBoxes(S.keel),eyeBox(S.eye),...beamBoxes(S.neck),...shoeBoxes(S.hoops[0],S.shoe)];
}
export function galleryBreacherBoxes(){
  const S=galleryBreacher,C=S.clamps,mid=S.hoops[0].y;
  const link=(a,[r0,z0],[r1,z1])=>{const c=Math.cos(a),s=Math.sin(a),r=(r0+r1)/2;
    return [c*r,mid+s*r,(z0+z1)/2,C.width*1.4,C.width*1.4,Math.hypot(r1-r0,z1-z0),{yaw:Math.atan2(c*(r1-r0),z1-z0),pitch:Math.atan2(s*(r1-r0),Math.hypot(c*(r1-r0),z1-z0))}];};
  return [...S.hoops.flatMap(H=>hoopBoxes(H,8)),...beamBoxes(S.keel),
    ...S.bands.map(([aft,fore,r])=>[0,0,(aft+fore)/2,r*1.85,r*1.85,fore-aft]),
    [0,0,(S.collar.fore+S.collar.aft)/2,S.collar.outer*1.85,S.collar.outer*1.85,S.collar.teeth-S.collar.aft],
    ...C.angles.flatMap(a=>[link(a,C.root,C.elbow),link(a,C.elbow,C.tip)]),...shoeBoxes(S.hoops[1],S.shoe)];
}
/** The space between two hoops, as a hoop of its own: the shell and its boxes hang on it. */
export function galleryBay(i){
  const [a,b]=[galleryCarrier.hoops[i],galleryCarrier.hoops[i+1]];
  return {y:0,z:(a.z+b.z)/2,radius:(a.radius+b.radius)/2-1.5,lean:a.lean,gap:a.gap,depth:a.z-b.z-(a.depth+b.depth)/2};
}
export function galleryCarrierBoxes(){
  const S=galleryCarrier,B=S.brood;
  return [...S.hoops.flatMap(H=>hoopBoxes(H,8)),...S.shell.bays.flatMap(i=>{const H=galleryBay(i);return hoopBoxes(H,6,[S.shell.from,Math.PI-S.shell.from],S.shell.thick,H.depth+2);}),
    ...beamBoxes(S.keel),...beamBoxes(S.block),eyeBox(S.eye),...beamBoxes(S.neck),...beamBoxes(S.trunk),
    ...B.seats.map(([z,a])=>[B.stand*Math.cos(a),B.axis+B.stand*Math.sin(a),z,24,11,12,{roll:-a}]),
    ...shoeBoxes(S.hoops[0],S.shoe),...shoeBoxes(S.hoops[4],S.shoe)];
}

const drives=(S,tails)=>[[...tails.map(at=>[...at,S.tail.radius*1.6]),
  ...hoopEnds(S.hoops.at(-1)).map(([x,y,z])=>[x,y,z+S.shoe.aft-S.shoeDrive*.9,S.shoeDrive*1.7])],[]];
/** Drive sockets per hull, [main, braking], each [x,y,z,diameter]: the keel's tail and the shoes of the last hoop. */
export const galleryDrives=freeze({
  'gallery-scout':drives(galleryScout,[galleryScout.tail.at]),'gallery-breacher':drives(galleryBreacher,[galleryBreacher.tail.at]),
  'gallery-carrier':drives(galleryCarrier,[1,-1].map(s=>[s*galleryCarrier.tail.at[0],...galleryCarrier.tail.at.slice(1)])),
});
/** Main gun muzzles per hull. */
export const galleryGuns=freeze({
  scout:hoopEnds(galleryScout.hoops[0]).map(([x,y,z])=>[x,y,z+galleryScout.shoe.muzzle]),
  breacher:[1,-1].map(s=>[s*galleryBreacher.guns[0],galleryBreacher.guns[1],galleryBreacher.guns[2]]),
  carrier:[[0,galleryCarrier.eye.at[1],galleryCarrier.eye.at[2]+galleryCarrier.eye.radius*.78],
    ...hoopEnds(galleryCarrier.hoops[0]).map(([x,y,z])=>[x,y,z+galleryCarrier.shoe.muzzle])],
});
/** Seats of the carrier's four small turrets on the outside of two hoops (the same places are in npc-loadouts.json). */
export const galleryTurrets=freeze(galleryCarrier.turrets.hoops.flatMap(i=>{
  const H=galleryCarrier.hoops[i],a=galleryCarrier.turrets.angle;
  return [a,Math.PI-a].map(t=>hoopPoint(H,t,H.radius+galleryCarrier.turrets.stand));
}));
