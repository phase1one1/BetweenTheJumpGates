// Shadow planet-killer (the Death Cloud superstructure of *The Long Night* and *Into the Fire*, 2261) in local tactical
// metres, +Z forward. Canon frames (A Call to Arms tactical scans, Coriana VI arrival) show a dark organic hub with a
// recessed mouth, ten long latticework spines radiating from it, ring-shaped lattice junctions carrying drill-nosed
// thermonuclear missiles, rows of small dark missile pods along the struts and one control junction near the hub
// armed with short-range purple beams. In its travelling form the spines splay forward like an opening hand, ready to
// close around a world. The client mesh (apps/client/shadow-planet-killer.js) and the collision boxes both read this.
// The game hull spans about 2.7 km across the spine tips.
export const planetKillerScale=.75;
const S=planetKillerScale;
const scaled=point=>point.map(value=>value*S);

// Hub stations along Z: [z, half-width, half-height]. The last rows fold back inside the lip to form the mouth.
const hubRows=[
  [-300,40,36],[-280,150,140],[-236,262,246],[-170,340,320],[-90,380,360],[0,376,356],[78,340,322],
  [140,282,268],[180,228,216],[198,196,184],[192,160,150],[164,120,112],[130,82,77],[112,70,66],
];
export const planetKillerHub=hubRows.map(scaled);
// The mouth narrows to a dark throat at the last hub row.
export const planetKillerThroat=scaled(hubRows.at(-1));

// [angle from dorsal in degrees, tip distance, forward cant in degrees, tip curl, junction fractions].
// Off-axis spines are mirrored to port. Junction stations are staggered so they never read as concentric rings.
const spineSpecs=[
  [0,1560,16,.10,[.40,.71]],[44,1220,22,.16,[.53]],[80,1800,13,.08,[.36,.62,.84]],[116,1360,19,.12,[.47,.78]],
  [150,1100,25,.18,[.58]],[180,1640,15,.10,[.44,.74]],
];
const ROOT=180,SHOULDER=400;
// Spine radius at a distance d from the axis: a muscular shoulder, a fast taper, then a long thin rod.
function spineRadius(d,length){
  // Canon: the struts are thin rods that only thicken where they grow out of the hub.
  if(d<=SHOULDER)return 74-(d-ROOT)/(SHOULDER-ROOT)*30;
  const t=(d-SHOULDER)/(length-SHOULDER);
  if(t<.14)return 44-t/.14*22;
  if(t<.9)return 22-(t-.14)/.76*9;
  return Math.max(1.2,13*(1-(t-.9)/.1));
}
function spinePoint(phi,side,length,cant,curl,d){
  const a=phi*Math.PI/180,u=[side*Math.sin(a),Math.cos(a)];
  const reach=Math.max(0,d-SHOULDER*.7),t=d/length;
  // The forward sweep grows toward the tip, like fingers starting to close.
  const z=40+Math.tan(cant*Math.PI/180)*reach+curl*length*t**3;
  // The dorsal and ventral spines stay on the centre plane so the hull keeps its mirror symmetry.
  const sway=phi%180?length*.018*Math.sin(t*Math.PI*1.7+phi*.05):0;
  return [u[0]*d-side*Math.cos(a)*sway,u[1]*d+Math.sin(a)*sway,z];
}
const unit=a=>{const n=Math.hypot(...a);return a.map(v=>v/n);};
function station(phi,side,length,cant,curl,d){
  const at=spinePoint(phi,side,length,cant,curl,d),next=spinePoint(phi,side,length,cant,curl,d+10);
  return {at:scaled(at),dir:unit(next.map((v,k)=>v-at[k])),rod:spineRadius(d,length)*S};
}

export const planetKillerSpines=spineSpecs.flatMap(([phi,length,cant,curl,fractions])=>(phi%180?[1,-1]:[1]).map(side=>{
  const distances=[ROOT,250,310,SHOULDER,470,560];
  for(let d=660;d<length-60;d+=Math.round((length-700)/9))distances.push(d);
  distances.push(length-40,length);
  const path=distances.map(d=>scaled([...spinePoint(phi,side,length,cant,curl,d),spineRadius(d,length)]));
  // The first junction on each spine is a missile node (drills); later ones are plain lattice knots.
  const junctions=fractions.map((f,i)=>({...station(phi,side,length,cant,curl,f*length),major:i===0}));
  // Missile pods ride the forward face between the junctions.
  const pods=[];
  for(let d=SHOULDER+170;d<length*.93;d+=58){
    if(fractions.some(f=>Math.abs(f*length-d)<60))continue;
    pods.push(station(phi,side,length,cant,curl,d));
  }
  return {id:(phi%180?(side>0?'starboard-':'port-'):'')+phi,phi,side,length:length*S,path,junctions,pods};
}));

// Four hooked claws curl forward off the mouth rim between the spines.
export const planetKillerClaws=[[24,1],[24,-1],[136,1],[136,-1]].map(([phi,side])=>{
  const a=phi*Math.PI/180,u=[side*Math.sin(a),Math.cos(a)];
  return [[190,60,58],[280,110,44],[350,190,28],[372,280,16],[340,350,7],[285,385,1.5]]
    .map(([d,z,r])=>scaled([u[0]*d,u[1]*d,z,r]));
});

// The control junction (canon: a lattice junction beside the main hub, set apart by its defensive beams).
// Five beam fingers curl forward from it like a hand; the emitters sit at their tips.
const control=spinePoint(0,1,1560,16,.1,600);
export const planetKillerControl={at:scaled(control),radius:86*S};
export const planetKillerFingers=[[-70,-10],[-36,26],[0,40],[36,26],[70,-10]].map(([x,y])=>[
  [control[0]+x*.3,control[1]+y*.3,control[2]+40,30],[control[0]+x*.85,control[1]+y*.85+30,control[2]+105,20],
  [control[0]+x*1.15,control[1]+y*1.1+22,control[2]+175,12],[control[0]+x*1.2,control[1]+y*1.12+8,control[2]+222,7],
].map(scaled));
export const planetKillerEmitters=planetKillerFingers.map(finger=>finger.at(-1).slice(0,3));
