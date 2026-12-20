import {hullKit,unit} from './civil-kit.js';

// The game's own civilian hulls (original designs, polish 2026-12-04): Swift dispatch courier, Gantry salvage tender
// and Lantern packet liner, built with civil-kit.js in game metres, bow toward +Z. Each keeps its old envelope, the
// sim boxes (packages/sim/ship-boxes.mjs), muzzles (packages/sim/civil-ships.mjs), hardpoints
// (packages/sim/hull-hardpoints.mjs), retrofit frames (packages/sim/flight-content.mjs) and the engine and
// maneuver sockets in ship-effects.js, so the root carries no socket metadata.
//
//  hull     job                                   envelope (L x W x H, m)   anchors the geometry carries
//  swift    lean courier: framed cab, locker,     15.1 x 7.0 x 2.4          chin gun z 7.7; nacelle guns z .4;
//           truss pylons, twin drive nacelles                               bells z -7.5; banks x 1.2 / 3.35
//  gantry   tender: crosswise drive deck, lattice 16.1 x 11.9 x 5.5         boom-end muzzles and brakes z 9.5;
//           crane booms, traveller with hoist,                              dorsal gun pad (0, 1.8, 5);
//           grapple claws, salvage cages                                    bells z -6; deck sides x 5.94
//  lantern  liner: passenger cars with two window 19.0 x 6.1 x 5.3          nose muzzle z 9.6; bells z -9.5;
//           decks, collars, pilothouse, nacelles                            nacelle frame x 3.08

function buildSwift(k){
  const S=[-1,1];
  // Fuselage: chamfered spine, mid-grey drive end, grey-white body, faded blue nose cone.
  const fus=[[-5.55,.7,-.6,.62,'dark'],[-5.2,.92,-.82,.9,'hull'],[-3.2,1.22,-.98,1.0],[.4,1.32,-1.0,1.02],[3.6,1.18,-.9,.88],
    [5.6,.8,-.7,.55],[7.0,.36,-.5,.18,'blue'],[7.45,.16,-.42,.02,'blue']];
  k.loft('plate',fus);
  for(const s of S)k.sideStrip('blue',fus,-4.8,5.4,.2,.14,s);
  // Framed pilot cab with a three-pane windscreen and small side ports.
  k.loft('hull',[[.6,.42,.7,.92],[1.2,.8,.7,1.24],[3.0,.82,.7,1.3],[4.3,.5,.6,.96],[4.9,.26,.55,.62]],{ch:.3});
  const slope=unit([0,-.34,1.3]),normal=unit([0,1.3,.34]);
  for(const x of [-.34,0,.34])k.quad('window',[x,1.13+normal[1]*.012,3.65+normal[2]*.012],[.14,0,0],slope.map(v=>v*.2),normal);
  for(const s of S)for(const z of [1.5,1.95,2.4])k.quad('window',[s*.832,1.06,z],[0,0,.13],[0,.07,0],[s,0,0]);
  // Dispatch locker on the back, hazard-striped lid edges and latches.
  k.box('hull',[-.55,.55],[.88,1.18],[-4.4,-1.3]);
  for(const s of S){
    k.strip('hazard',[s*.45,1.185,-4.3],[s*.45,1.185,-1.4],[1,0,0],.14,[0,1,0]);
    k.box('machine',[s*.58-.04,s*.58+.04],[.98,1.1],[-3.2,-2.6]);
  }
  // Aft service hatch on the bulkhead.
  k.box('machine',[-.36,.36],[-.32,.36],[-5.7,-5.5]);
  // Belly conduits and the chin gun.
  for(const s of S)k.rod('machine',[s*.4,-1.0,-4.6],[s*.4,-1.0,3.4],.1);
  k.box('dark',[-.15,.15],[-.62,-.4],[5.9,7.1]);
  k.lathe('machine',[0,-.48,6.9],[0,0,1],[[0,.075],[.8,.05],[.8,0]],8);
  for(const s of S){
    const x=s*2.8;
    // Drive nacelle: open shroud round two stacked bells, cooling slats, faded blue intake, nose gun.
    const outer=k.loft('hull',[[-7.35,.62,-.72,.72],[-7.0,.66,-.78,.78],[-6.6,.68,-.8,.8],[-3.6,.68,-.8,.8],
      [-1.6,.56,-.66,.66,'blue'],[-.55,.34,-.42,.42,'blue']],{at:x,caps:[false,true]});
    const inner=k.loft('dark',[[-6.95,.54,-.62,.62],[-7.35,.54,-.62,.62]],{at:x,inward:true,caps:[true,false]});
    k.rim('dark',outer[0],inner.at(-1),[0,0,-1]);
    k.bells(-6.95,[[x,.3,.24],[x,-.3,.24]],.47);
    for(const z of [-6.2,-5.6,-5.0])k.box('dark',[x-.42,x+.42],[.78,.9],[z-.09,z+.09]);
    k.lathe('machine',[x,-.3,-.9],[0,0,1],[[0,.09],[.45,.09],[.45,.05],[1.3,.05],[1.3,0]],8);
    k.plate('swift',[s*3.493,0,-5.1],[0,0,s*.62],[0,.12,0],[s,0,0]);
    k.light(s<0?'navRed':'navGreen',[s*3.4,.42,-2.2],.07);
    // Swept truss pylon from the hull's aft flank to the nacelle's front: two chords and a zigzag web.
    const A=[s*1.0,0,-3.5],B=[s*2.3,0,-1.0],at=(t,y)=>[A[0]+(B[0]-A[0])*t,y,A[2]+(B[2]-A[2])*t];
    for(const y of [-.17,.17])k.beam('dark',at(0,y),at(1,y),.18,.12);
    for(let i=0;i<4;i++)k.rod('machine',at(i/4,i%2?.17:-.17),at((i+1)/4,i%2?-.17:.17),.07);
  }
}

function buildGantry(k){
  const S=[-1,1];
  // Crosswise drive and habitat deck; recessed bell clusters at the back, a window row at the front.
  k.loft('deck',[[-5.94,1.5,-1.25,1.2],[-5.4,2.0,-1.55,1.55],[5.4,2.0,-1.55,1.55],[5.94,1.5,-1.25,1.2]],{axis:'x',at:-4});
  k.strip('hazard',[-5.2,1.555,-2.75],[5.2,1.555,-2.75],[0,0,1],.18,[0,1,0]);
  k.box('machine',[1.0,3.3],[1.5,1.72],[-5.2,-3.2]);
  for(const x of [1.4,1.9,2.4,2.9])k.box('dark',[x-.07,x+.07],[1.72,1.8],[-5.1,-3.3]);
  for(const s of S){
    const x=s*4.2;
    k.box('dark',[x-1.0,x+1.0],[-1.3,.6],[-6.15,-5.9]);
    k.bells(-6.15,[[x-.45,-.75,.31],[x+.45,-.75,.31],[x,.05,.31]],.4);
    for(let i=0;i<5;i++)k.quad('window',[s*(1.3+i*.5),.55,-1.988],[.12,0,0],[0,.09,0],[0,0,1]);
    k.light(s<0?'navRed':'navGreen',[s*5.95,-.75,-3.2],.08);
  }
  k.plate('gantry',[5.945,.78,-4],[0,0,.7],[0,.13,0],[1,0,0]);
  // Lattice crane booms (muted ochre): four chords, uprights, cross bars and zigzag webs; clamp collars at the deck,
  // end caps carrying the muzzles and brakes, hazard-striped.
  const stations=[-2,.24,2.48,4.72,6.96,9.2];
  for(const s of S){
    const X=s*5;
    for(const dx of [-.42,.42])for(const y of [-.72,.72])k.beam('ochre',[X+dx,y,-5.5],[X+dx,y,9.2],.2,.2);
    stations.forEach((z,i)=>{
      for(const dx of [-.42,.42])k.rod('ochre',[X+dx,-.72,z],[X+dx,.72,z],.14);
      for(const y of [-.72,.72])k.rod('ochre',[X-.42,y,z],[X+.42,y,z],.12);
      const z1=stations[i+1];if(z1===undefined)return;
      for(const dx of [-.42,.42])k.rod('machine',[X+dx,i%2?.72:-.72,z],[X+dx,i%2?-.72:.72,z1],.09);
      k.rod('machine',[X-.42,.72,z],[X+.42,.72,z1],.08);
    });
    k.box('dark',[X-.62,X+.62],[-.95,.95],[-2.3,-1.7]);
    k.box('dark',[X-.62,X+.62],[-.92,.92],[9.2,9.5]);
    for(const dx of [-.5,.5])k.strip('hazard',[X+dx,-.85,9.505],[X+dx,.85,9.505],[1,0,0],.14,[0,0,1]);
    // Grapple arm under the boom's front: shoulder hub, arm, claw head and two hooked fingers.
    k.lathe('machine',[X-s*.42,-.85,8],[-s,0,0],[[0,.28],[.3,.28],[.3,0]],12);
    k.beam('machine',[X-s*.6,-.85,8],[s*3.25,-.95,8],.32,.36);
    k.box('dark',[s*3.2-.25,s*3.2+.25],[-1.25,-.62],[7.55,8.45]);
    for(const e of [-1,1]){
      k.beam('ochre',[s*3.05,-.95,8+e*.3],[s*2.75,-.95,8+e*.75],.16,.18);
      k.beam('ochre',[s*2.75,-.95,8+e*.75],[s*2.55,-.95,8+e*.35],.14,.16);
    }
  }
  // Traveller bridge across the booms: end trucks, hoist trolley with the dorsal gun pad, cable and hook grapple.
  k.box('ochre',[-5.5,5.5],[.95,1.4],[4.7,5.4]);
  k.strip('hazard',[-4.2,1.17,5.405],[4.2,1.17,5.405],[0,1,0],.2,[0,0,1]);
  for(const s of S)k.box('dark',[s*5-.5,s*5+.5],[.88,1.5],[4.4,5.7]);
  k.box('machine',[-.7,.7],[1.4,1.68],[4.5,5.6]);
  k.lathe('dark',[0,1.68,5],[0,1,0],[[0,.34],[.13,.3],[.13,0]],12);
  for(const s of S)k.rod('dark',[s*.3,.95,5],[s*.3,-1.3,5],.05);
  k.box('machine',[-.4,.4],[-1.6,-1.3],[4.75,5.25]);
  for(const [a,b] of [[1,1],[1,-1],[-1,1],[-1,-1]])k.rod('dark',[a*.2,-1.6,5+b*.2],[a*.45,-2.1,5+b*.45],.08);
  // Keel spine from the deck to the traveller, with conduits; the salvage cages hang from it.
  k.box('deck',[-.6,.6],[.25,.95],[-2.1,5.6]);
  for(const s of S)k.rod('machine',[s*.35,.98,-2],[s*.35,.98,4.6],.09);
  const scrap=[[.6,-1.9,-.3,.8,.6,.7],[-1.1,-2.0,.2,.9,.5,.6],[.2,-1.95,.1,1.2,.45,.5]];
  for(const z0 of [-2,.4,2.8]){
    const x0=-2.45,x1=2.45,y0=-2.45,y1=.3,za=z0-.92,zb=z0+.92;
    for(const x of [x0,x1])for(const z of [za,zb])k.rod('dark',[x,y0,z],[x,y1,z],.12);
    for(const y of [y0,y1]){
      for(const z of [za,zb])k.rod('dark',[x0,y,z],[x1,y,z],.12);
      for(const x of [x0,x1])k.rod('dark',[x,y,za],[x,y,zb],.12);
    }
    k.box('deck',[x0,x1],[y0,y0+.08],[za,zb]);
    for(const x of [x0,x1])for(const y of [-2.0,-1.3,-.6])k.box('hull',[x-.04,x+.04],[y,y+.3],[za,zb]);
    for(const z of [za,zb])for(const y of [-1.65,-.95])k.box('hull',[x0,x1],[y,y+.22],[z-.04,z+.04]);
    for(const x of [-1.8,1.8])k.box('ochre',[x-.14,x+.14],[.3,.45],[za-.06,zb+.06]);
    for(const [x,y,z,w,h,d] of scrap)k.box('rust',[x-w/2,x+w/2],[y,y+h],[z0+z-d/2,z0+z+d/2]);
  }
  // Offset crane operator's cab on the port side of the deck: front and side window rows, struts to the keel.
  k.loft('plate',[[-4.45,1.0,1.05,2.55],[-4.05,1.22,.95,2.9],[-.7,1.22,.95,2.98],[.35,.9,1.15,2.7],[.5,.75,1.3,2.55]],{at:-3,ch:.3});
  for(const x of [-.54,-.18,.18,.54])k.quad('window',[-3+x,2.2,.505],[.13,0,0],[0,.12,0],[0,0,1]);
  for(const s of S)for(let i=0;i<5;i++)k.quad('window',[-3+s*1.232,2.35,-3.6+i*.6],[0,0,.14],[0,.1,0],[s,0,0]);
  k.plate('gantry',[-4.236,1.5,-2.2],[0,0,-.7],[0,.13,0],[-1,0,0]);
  for(const z of [-1.4,-.3])k.beam('dark',[-2.4,1.0,z],[-.55,.6,z],.28,.28);
  k.beam('dark',[-4.1,1.5,-1],[-4.7,.8,-1],.25,.25);
}

function buildLantern(k){
  const S=[-1,1];
  // Pressure hull: mid-grey engineering section, two grey-white passenger cars, a tapered bow.
  const hull=[[-9.45,.95,-1.0,1.05,'dark'],[-8.9,1.9,-1.85,1.9,'hull'],[-7.6,2.45,-2.25,2.25,'hull'],[-5.0,2.6,-2.3,2.3,'hull'],
    [-4.7,2.68,-2.34,2.34,'hull'],[4.0,2.68,-2.34,2.34],[5.2,2.5,-2.2,2.15],[7.2,1.95,-1.75,1.6],[8.7,1.2,-1.25,.95],[9.48,.45,-.7,.35]];
  k.loft('plate',hull);
  for(const z of [-4.85,-.4,4.1])k.loft('machine',[[z-.22,2.8,-2.46,2.46],[z+.22,2.8,-2.46,2.46]]);
  for(const s of S){
    // Two decks of small pale windows, the line's faded blue stripe and a dull red pinstripe below them.
    for(const y of [.95,.3])for(let z=-4.3;z<3.8;z+=.5)if(Math.abs(z+.4)>.45)
      k.quad('window',[s*2.692,y,z],[0,0,.12],[0,.09,0],[s,0,0]);
    k.strip('blue',[s*2.692,-.22,-4.6],[s*2.692,-.22,3.85],[0,1,0],.2,[s,0,0]);
    k.strip('red',[s*2.692,-.48,-4.6],[s*2.692,-.48,3.85],[0,1,0],.07,[s,0,0]);
    // Side airlock with a hazard frame, escape pod hatches on the roof.
    k.box('machine',[Math.min(s*2.62,s*2.86),Math.max(s*2.62,s*2.86)],[-1.3,-.2],[-2.75,-1.65]);
    for(const z of [-2.66,-1.74])k.strip('hazard',[s*2.865,-1.22,z],[s*2.865,-.28,z],[0,0,1],.12,[s,0,0]);
    for(const z of [-3.2,1.8]){
      const hx=s*1.2;
      k.box('machine',[hx-.5,hx+.5],[2.3,2.42],[z-.75,z+.75]);
      for(const dx of [-.42,.42])k.strip('hazard',[hx+dx,2.425,z-.7],[hx+dx,2.425,z+.7],[1,0,0],.12,[0,1,0]);
    }
    // Registry plate on the bow flank, on the plane between the 5.2 and 7.2 m stations.
    const slope=(1.95-2.5)/2,d=unit([s*slope,0,1]),cz=6.1,cx=s*(2.5+slope*(cz-5.2));
    const n=unit([s,0,-slope]);
    k.plate('lantern',[cx+n[0]*.012,.45,cz+n[2]*.012],d.map(v=>v*s*.8),[0,.15,0],n);
    // Drive nacelle (faded blue): open shroud round a three-bell cluster.
    const x=s*2.1;
    const outer=k.loft('blue',[[-9.3,.82,-1.72,-.08],[-8.67,.98,-1.98,.18],[-6.0,.94,-1.9,.1],[-4.52,.45,-1.4,-.4]],{at:x,caps:[false,true]});
    const inner=k.loft('dark',[[-8.9,.7,-1.6,-.2],[-9.3,.7,-1.6,-.2]],{at:x,inward:true,caps:[true,false]});
    k.rim('dark',outer[0],inner.at(-1),[0,0,-1]);
    k.bells(-8.9,[[x-.36,-1.12,.27],[x+.36,-1.12,.27],[x,-.56,.27]],.55);
    k.light(s<0?'navRed':'navGreen',[s*3.06,-.5,-6.6],.08);
  }
  // Pilothouse with a five-pane forward window band and side ports; dorsal conduit and a short aft mast.
  k.loft('hull',[[2.0,1.15,1.9,2.5],[2.9,1.5,1.9,2.85],[4.9,1.5,1.9,2.85],[6.1,.9,1.6,2.4]],{ch:.3});
  const slope=unit([0,-.45,1.2]),normal=unit([0,1.2,.45]);
  for(const x of [-.8,-.4,0,.4,.8])k.quad('window',[x,2.62+normal[1]*.012,5.5+normal[2]*.012],[.15,0,0],slope.map(v=>v*.17),normal);
  for(const s of S)for(const z of [3.3,3.8,4.3])k.quad('window',[s*1.512,2.45,z],[0,0,.14],[0,.09,0],[s,0,0]);
  k.box('machine',[-.25,.25],[2.3,2.52],[-8.2,1.9]);
  k.box('machine',[-.55,.55],[-.45,.55],[-9.6,-9.4]);
  k.lathe('machine',[0,2.5,-7.8],[0,1,0],[[0,.08],[.32,.05],[.32,0]],8);
}

export function civilExterior(scene,id,name){
  const k=hullKit(scene,name,{tile:4});
  if(id==='swift')buildSwift(k);
  else if(id==='gantry')buildGantry(k);
  else buildLantern(k);
  return k.build();
}
