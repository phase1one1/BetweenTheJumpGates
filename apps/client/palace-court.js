import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {UPRIGHT,basis,makeStationBuilder,rotY,vunit} from './station-kit.js';
import {ground,groundSheet,siteLevel,uvOf} from './site-kit.js';
import {palaceLayout,palaceTargets,groundDrop} from '../../packages/sim/palace-site.mjs';
import {planetBody} from '../../packages/sim/planet-flight.mjs';
import {palaceHouses,palaceTrees,piers} from './palace-city.mjs';
import {BEYOND,CITY,PRECINCT,SHEET,paintArcade,paintBeyond,paintEmbers,paintGilding,paintHouses,paintLand,paintLights,paintPrecinct,paintPrecinctLights,paintScorched,paintTiles} from './palace-paint.js';
import {createPalaceSmoke} from './palace-smoke.js';
import {stepped} from './build-queue.js';

// The Imperial palace and its capital on the bay of Centauri Prime (layout and collision: packages/sim/palace-site.mjs, the city:
// palace-city.mjs, painted surfaces: palace-paint.js). Everything follows the planet's curve and is merged into one mesh a material.
// `burning` (a ground look, packages/sim/ground-look.mjs) puts out the lamps, breaks the great dome and sets whole quarters alight; `ruined` is the same place with the fires out.
const R=planetBody.radius;
// Where the city burns: the two quarters the bombardment aims at, and the ones the fire has reached.
export const palaceFires=[...palaceTargets.filter(p=>p.id!=='dome').map(({x,z})=>({x,z,radius:120})),{x:-560,z:-100,radius:95},{x:-300,z:-330,radius:105},{x:340,z:-310,radius:115},{x:450,z:-30,radius:80}];
// And where the palace itself burns: the dome, a wing of the hall, the east cloister, the forecourt by its gatehouse, a garden gallery.
const mid=palaceLayout.pad.x,palaceBurns=[{x:palaceLayout.dome.x,z:palaceLayout.dome.z,radius:27},{x:mid+52,z:-112,radius:28},{x:mid+172,z:6,radius:58},{x:mid-68,z:46,radius:30},{x:mid-116,z:-190,radius:42}];
const heatAt=(x,z)=>Math.max(0,...palaceBurns.map(b=>1-Math.hypot(x-b.x,z-b.z)/(b.radius*1.35)));

// All houses and trees in one mesh, each vertex tinted. Returns the mesh with its two sets of colours.
// `far`: the same city from orbit (city-level.mjs), a house as a block with a plain roof, a tree as three faces, a lamp as a spot of light.
function* buildCity(scene,root,finish,lamps,far=false){
  yield* palaceHouses.steps();yield* palaceTrees.steps();
  const B=makeStationBuilder(scene),lit=[],burnt=[];
  let tint,char;const shade=(count,k=1)=>{for(let i=0;i<count;i++){lit.push(tint[0]*k,tint[1]*k,tint[2]*k,1);burnt.push(char[0]*k,char[1]*k,char[2]*k,1);}};
  const at=([u0,v0,u1,v1],u,v)=>[u0+(u1-u0)*u,v0+(v1-v0)*v];
  const quad=(q,out,cell,k)=>{B.quad(root,finish,q,out,[at(cell,0,0),at(cell,1,0),at(cell,1,1),at(cell,0,1)]);shade(4,k);};
  const walls=(w,d,y0,y1,cell)=>{for(const [x,z,nx,nz] of [[w/2,d/2,0,1],[-w/2,-d/2,0,-1]])quad([[-x,y0,z],[x,y0,z],[x,y1,z],[-x,y1,z]],[nx,0,nz],cell);
    for(const [x,z,nx] of [[w/2,d/2,1],[-w/2,-d/2,-1]])quad([[x,y0,-z],[x,y0,z],[x,y1,z],[x,y1,-z]],[nx,0,0],cell);};
  const flat=(w,d,y,cell)=>quad([[-w/2,y,d/2],[w/2,y,d/2],[w/2,y,-d/2],[-w/2,y,-d/2]],[0,1,0],cell);
  const hip=(w,d,y,rise)=>{const a=w/2+.5,b=d/2+.5,r=Math.max(.2,a-b*.9),t=SHEET.tile;
    quad([[-a,y,b],[a,y,b],[r,y+rise,0],[-r,y+rise,0]],[0,1,1],t);quad([[-a,y,-b],[a,y,-b],[r,y+rise,0],[-r,y+rise,0]],[0,1,-1],t,.9);
    quad([[a,y,-b],[a,y,b],[r,y+rise,.05],[r,y+rise,-.05]],[1,1,0],t,.95);quad([[-a,y,-b],[-a,y,b],[-r,y+rise,.05],[-r,y+rise,-.05]],[-1,1,0],t,.95);};
  const dome=(radius,y,rise)=>{const P=[],N=[],UV=[],rings=[[1,0],[1.04,.2],[.9,.55],[.52,.86],[0,1.06]];
    for(const [r,h] of rings){P.push([]);N.push([]);UV.push([]);for(let i=0;i<=8;i++){const a=i*Math.PI/4,c=Math.cos(a),s=Math.sin(a);P.at(-1).push([r*radius*c,y+h*rise,r*radius*s]);N.at(-1).push(vunit([c*(1.05-h),h+.05,s*(1.05-h)]));UV.at(-1).push(at(SHEET.gold,i/8,h/1.06));}}
    B.grid(root,finish,P,N,UV);shade(45);};
  let count=0;
  for(const h of palaceHouses()){
    if(++count%120===0)yield;
    const g=ground(h.x,h.z,-1),{width:w,depth:d}=h,top=h.height+1,near=Math.min(...palaceFires.map(f=>Math.hypot(h.x-f.x,h.z-f.z)/f.radius));
    // Darker far out, where a house stands in the bright haze of the horizon.
    const t=(.82+.3*h.tone)*(1-.45*Math.min(1,Math.max(0,(Math.hypot(h.x,h.z+100)-420)/450))),warm=(h.tone*7)%1;tint=[t*(1+.06*warm),t,t*(1-.1*warm)];
    const k=near<1.1?.2+.12*h.tone:.62;char=[t*k*1.05,t*k*.95,t*k*.92];
    B.at(g.turn,g.at,1,()=>B.at(rotY(h.turn),[0,0,0],1,()=>{
      const wall=SHEET.walls[Math.floor(h.tone*3)];
      if(far){
        if(h.kind==='tower'){walls(w*.55,w*.55,0,top,SHEET.tower);flat(w*.6,w*.6,top+w*.2,SHEET.gold);flat(w,d,6,SHEET.flat);}
        else if(h.kind==='hip'){walls(w,d,0,top*.8,wall);const a=w/2+.5,b=d/2+.5,y=top*.8,t=SHEET.tile;for(const s of [1,-1])quad([[-a,y,s*b],[a,y,s*b],[a,y+Math.min(3.4,d*.3),0],[-a,y+Math.min(3.4,d*.3),0]],[0,1,s],t,s>0?1:.9);}
        else{walls(w,d,0,top,wall);flat(w,d,top,SHEET.flat);if(h.kind==='temple')flat(w*.7,w*.7,top+w*.25,SHEET.gold);else if(h.kind==='court')flat(w*.48,d*.44,top+.5,SHEET.court);}
      }
      else if(h.kind==='tower'){walls(w*.55,w*.55,0,top,SHEET.tower);walls(w,d,0,6,wall);flat(w,d,6,SHEET.flat);dome(w*.24,top,w*.34);}
      else if(h.kind==='temple'){walls(w,d,0,top,wall);flat(w,d,top,SHEET.flat);dome(w*.38,top,w*.4);}
      else if(h.kind==='court'){walls(w,d,0,top,wall);flat(w,d,top,SHEET.flat);quad([[-w*.24,top+.06,d*.22],[w*.24,top+.06,d*.22],[w*.24,top+.06,-d*.22],[-w*.24,top+.06,-d*.22]],[0,1,0],SHEET.court,.7);}
      else if(h.kind==='hip'){walls(w,d,0,top*.8,wall);hip(w,d,top*.8,Math.min(3.4,d*.3));}
      else{walls(w,d,0,top,wall);flat(w,d,top,SHEET.flat);if(h.tone>.5)B.at(rotY(0),[w*.18,0,-d*.15],1,()=>{walls(w*.36,d*.36,top,top+2.2,SHEET.walls[2]);flat(w*.36,d*.36,top+2.2,SHEET.flat);});}
    }));
  }
  for(const {x,z,height,y} of palaceTrees()){
    if(++count%120===0)yield;
    const g=y===undefined?ground(x,z,-.3):{at:[x,y-.3,z],turn:basis([1,0,0],[0,1,0],[0,0,1])},round=(x*7.3+z*3.1)%1>.45,near=Math.min(...palaceFires.map(f=>Math.hypot(x-f.x,z-f.z)/f.radius));
    const t=.8+.4*Math.abs((x*1.7+z)%1);tint=[t,t,t];char=near<1.1?[.22,.18,.16]:[t*.6,t*.55,t*.55];
    const n=far?3:5;B.at(g.turn,g.at,1,()=>{const r=round?height*.42:height*.2,mid=round?height*.55:height*.25,ring=Array.from({length:n},(_,i)=>[r*Math.cos(i*6.2832/n),mid,r*Math.sin(i*6.2832/n)]),c=[at(SHEET.leaf,.1,.1),at(SHEET.leaf,.9,.1),at(SHEET.leaf,.9,.9),at(SHEET.leaf,.1,.9)];
      for(let i=0;i<n;i++){const a=ring[i],b=ring[(i+1)%n],out=[a[0]+b[0],.6,a[2]+b[2]];
        B.quad(root,finish,[a,b,[.02,round?height*.95:height,0],[-.02,round?height*.95:height,0]],out,c);shade(4,1.1);if(!far)B.quad(root,finish,[a,b,[b[0]*.4,0,b[2]*.4],[a[0]*.4,0,a[2]*.4]],[out[0],-.4,out[2]],c),shade(4,.6);}});
  }
  // Piers: stone over the water, with lamps down both sides.
  for(const {from,to,half} of piers){
    const [x,z]=[(from[0]+to[0])/2,(from[1]+to[1])/2],long=Math.hypot(to[0]-from[0],to[1]-from[1]),turn=Math.atan2(to[0]-from[0],to[1]-from[1]),g=ground(x,z,-3);tint=[.8,.78,.76];char=[.4,.38,.38];
    B.at(g.turn,g.at,1,()=>B.at(rotY(turn),[0,0,0],1,()=>{walls(half*2,long,0,5,SHEET.flat);flat(half*2,long,5,SHEET.flat);B.at(rotY(0),[0,0,long/2],1,()=>{walls(half*3.4,half*3,0,5.2,SHEET.flat);flat(half*3.4,half*3,5.2,SHEET.flat);});
      tint=[1,1,1];char=[.3,.3,.3];for(let k=-long/2+6;k<long/2+half;k+=12)for(const s of [-1,1])B.at(rotY(0),[s*(half-.6),6.2,k],1,()=>{if(!far)walls(.7,.7,-1.2,.4,SHEET.lamp);flat(.7,.7,.4,SHEET.lamp);});}));
  }
  tint=[1,1,1];char=[.3,.3,.3];
  for(const {at:[x,y,z],size:[w,h,d],turn} of lamps)B.at(rotY(turn),[x,y,z],1,()=>{const c=SHEET.lamp;if(!far)walls(w,d,-h/2,h/2,c);flat(w,d,h/2,c);});
  yield;
  const mesh=B.build()[0];mesh.setEnabled(false);mesh.name=far?'Palace city from afar':'Palace city';
  yield;
  mesh.setVerticesData('color',lit,true);
  return {mesh,lit,burnt};
}

// It takes some 400 ms in all, so it is made in steps (build-queue.js), and so is the ruin of it.
export const createPalaceCourt=stepped(function*(scene,material){
  const root=new TransformNode('Palace landing court',scene);root.setEnabled(false);
  const whole=new TransformNode('Palace whole',scene),burnt=new TransformNode('Palace burning',scene);
  whole.parent=root;burnt.parent=root;burnt.setEnabled(false);
  const stone=material('Palace stone','#332c23','#0a0705','#080706'),gold=material('Palace gold','#72521f','#1e1203','#94702f');
  gold.specularPower=20;gold.diffuseTexture=paintGilding(scene);
  // The site lies in dusk: everything is painted a shade under daylight, so that windows and lamps carry the picture.
  const textured=(name,wall,light,shade='#a6a6b0')=>{const m=material(name,shade,'#000000','#050505');m.diffuseTexture=wall;if(light)m.emissiveTexture=light;return m;};
  yield;
  const arcade=paintArcade(scene),arches=textured('Palace arcade',arcade.wall,arcade.light),roof=textured('Palace roofs',paintTiles(scene));
  yield;
  const floor=yield* paintPrecinct(scene);
  yield;
  const paving=textured('Palace precinct',floor,paintPrecinctLights(scene));
  yield;
  const sheet=paintHouses(scene),houses=textured('Palace houses',sheet.wall,sheet.light);
  // Light on the ground is added to what is there; the land itself fades into the painted globe.
  yield;
  const land=textured('Palace city ground',yield* paintLand(scene),null,'#c6c6cc');land.useAlphaFromDiffuseTexture=true;land.zOffset=-1;land.disableDepthWrite=true;
  const light=(name,texture)=>{const m=material(name,'#000000','#000000','#000000');m.emissiveTexture=texture;m.disableLighting=true;m.alphaMode=Constants.ALPHA_ADD;m.alpha=.999;m.disableDepthWrite=true;m.zOffset=-2;return m;};
  yield;
  const street=light('Palace city lights',yield* paintLights(scene)),beyond=light('Palace country lights',yield* paintBeyond(scene));
  yield;

  const B=makeStationBuilder(scene),{pad,terraces,stairs,hall,drum,dome,minorDomes,spires,galleries}=palaceLayout;
  groundSheet(B,root,land,CITY,1.2,56);groundSheet(B,whole,street,CITY,1.6,56);groundSheet(B,root,beyond,BEYOND,2,72);
  yield;
  const lamps=[],lampAt=(at,size,turn=0)=>lamps.push({at,size,turn});
  const upright=(x,y,z,draw)=>B.at(UPRIGHT,[x,y,z],1,draw);
  // Paving in cells of some 24 m, so that no renderer has to stretch the map over one huge triangle.
  const top=(x,z,w,d,y)=>{const n=Math.ceil(w/24),m=Math.ceil(d/24),P=[],N=[],UV=[];
    for(let j=0;j<=m;j++){P.push([]);N.push([]);UV.push([]);for(let i=0;i<=n;i++){const px=x+(i/n-.5)*w,pz=z+(j/m-.5)*d;P[j].push([px,y,pz]);N[j].push([0,1,0]);UV[j].push(uvOf(PRECINCT,px,pz));}}
    B.grid(root,paving,P,N,UV);};
  const wall=(at,n,out,low,high)=>{const P=[[],[]],N=[[],[]],UV=[[],[]];
    for(let i=0;i<=n;i++)for(const k of [0,1]){const [x,z]=at(i/n-.5);P[k].push([x,k?high:low,z]);N[k].push(out);UV[k].push([i,k]);}B.grid(root,arches,P,N,UV);};
  const walls=(x,z,w,d,low,high,bay)=>{for(const s of [-1,1]){wall(t=>[x+t*w,z+s*d/2],Math.max(1,Math.round(w/bay)),[0,0,s],low,high);wall(t=>[x+s*w/2,z+t*d],Math.max(1,Math.round(d/bay)),[s,0,0],low,high);}};
  // A hipped roof in short lengths, so that a fire can bring part of its ridge down.
  const ridges=[];
  const hip=(x,z,w,d,y,rise)=>{
    const a=w/2+1,b=d/2+1,long=a>=b,L=Math.max(a,b),S=Math.min(a,b),r=L-S,u=5,n=Math.max(1,Math.round(2*L/8)),put=(along,across,h)=>long?[x+along,h,z+across]:[x+across,h,z+along];
    B.box(root,gold,[x,y+.2,z],[2*a,.5,2*b]);ridges.push({x,z,a,b,eaves:y+.4});
    for(const s of [-1,1]){
      const P=[[],[]],N=[[],[]],UV=[[],[]],out=long?[0,.8,.6*s]:[.6*s,.8,0];
      for(let i=0;i<=n;i++){const t=2*i/n-1;P[0].push(put(t*L,s*S,y+.4));P[1].push(put(t*r,0,y+rise));N[0].push(out);N[1].push(out);UV[0].push([t*L/u,0]);UV[1].push([t*r/u,S/u]);}
      B.grid(root,roof,P,N,UV);
      B.quad(root,roof,[put(s*L,-S,y+.4),put(s*L,S,y+.4),put(s*r,.01,y+rise),put(s*r,-.01,y+rise)],long?[s,1,0]:[0,1,s],[[0,0],[2*S/u,0],[S/u,S/u],[S/u,S/u]]);}};
  // Centauri domes swell slightly before they close.
  const onion=[[0,1],[.14,1.05],[.3,1.03],[.5,.92],[.7,.72],[.86,.44],[.95,.17],[1,.05]];
  const cupola=(frame,x,y,z,radius,rise,needle,seg=20)=>upright(x,y,z,()=>{B.lathe(frame,gold,onion.map(([h,r])=>[h*rise,r*radius]),seg);B.lathe(frame,gold,[[rise*.97,.26],[rise+needle*.25,.7],[rise+needle*.4,.24],[rise+needle,.04]],6);});
  for(const t of terraces){
    B.hexa(root,stone,(sx,sy,sz)=>[t.x+sx*(t.width/2+(sy<0?1.5:0)),sy<0?-18:t.top-.05,t.z+sz*(t.depth/2+(sy<0?1.5:0))],6,true);top(t.x,t.z,t.width,t.depth,t.top);
    walls(t.x,t.z,t.width+1.2,t.depth+1.2,t.top-7.2,t.top-.7,6);// an arcade under the edge
    // A balustrade round every terrace, open where a stair arrives.
    const {x,z,width:w,depth:d}=t;
    for(const s of [-1,1]){const edge=z+s*d/2,gap=stairs.find(row=>Math.abs(row.z-edge)<3&&Math.abs(row.x-x)<1);
      for(const [cx,len] of gap?[-1,1].map(k=>[x+k*(w/2+gap.width/2)/2,(w-gap.width)/2]):[[x,w]])B.box(root,stone,[cx,t.top+.5,edge-s*.5],[len,1,.8]);
      B.box(root,stone,[x+s*(w/2-.5),t.top+.5,z],[.8,1,d]);
      for(let k=0;k<=w/13;k++)if(!gap||Math.abs(k*13-w/2)>gap.width/2)lampAt([x-w/2+k*13,t.top+1.4,edge-s*.5],[.8,.8,.8]);}
  }
  for(const s of stairs){const steps=Math.max(3,Math.round((s.to-s.from)/.7));for(let i=0;i<steps;i++){const y=s.from+(s.to-s.from)*(i+1)/steps,far=s.run*(1-i/steps);B.box(root,stone,[s.x,y-1.5,s.z+far/2],[s.width,3,Math.abs(far)]);}
    for(const side of [-1,1])for(const k of [0,1]){const x=s.x+side*(s.width/2+1.4),z=s.z+s.run*(k?.95:.05),y=k?s.from:s.to;B.box(root,stone,[x,y+.8,z],[2,3.2,2]);lampAt([x,y+3,z],[1.1,1.2,1.1]);}}
  top(pad.x,pad.z,pad.radius*2,pad.radius*2,pad.deck-.36);
  upright(pad.x,pad.deck-.4,pad.z,()=>B.lathe(root,gold,[[0,pad.radius+1.4],[.4,pad.radius+1],[.4,pad.radius],[0,pad.radius-.3]],40));
  for(let i=0;i<20;i++){const a=(i+.5)*Math.PI/10;lampAt([pad.x+(pad.radius+.5)*Math.cos(a),pad.deck+.2,pad.z+(pad.radius+.5)*Math.sin(a)],[.9,.5,.9]);}

  yield;
  for(const g of galleries){walls(g.x,g.z,g.width,g.depth,g.base,g.base+g.height,5);hip(g.x,g.z,g.width,g.depth,g.base+g.height,Math.min(4,Math.min(g.width,g.depth)*.28));}
  // The great hall: a flat gold-edged roof under the dome, and a portico with banners on the forecourt side.
  const front=hall.z+hall.depth/2,crown=hall.base+hall.height;
  walls(hall.x,hall.z,hall.width,hall.depth,hall.base,crown,7);B.box(root,gold,[hall.x,crown+.4,hall.z],[hall.width+3,1.2,hall.depth+3]);
  hip(hall.x-hall.width/2+20,hall.z,40,hall.depth-4,crown+.8,5);hip(hall.x+hall.width/2-20,hall.z,40,hall.depth-4,crown+.8,5);B.box(root,stone,[hall.x,crown+1.6,hall.z],[52,2,hall.depth-1]);
  B.box(root,stone,[hall.x,hall.base+.4,front+4],[92,.8,9]);B.box(root,stone,[hall.x,crown-1.4,front+4],[92,2.4,9]);B.box(root,gold,[hall.x,crown+.2,front+4],[94,.9,10.5]);
  for(let i=0;i<13;i++){const x=hall.x-44+i*88/12;upright(x,hall.base+.8,front+7,()=>B.lathe(root,stone,[[0,1.3],[.6,1.05],[hall.height-3.6,.85],[hall.height-2.8,1.3]],8));
    if(i<12&&![5,6].includes(i)&&i%2===1)B.box(root,roof,[x+88/24,hall.base+6.6,front+7.4],[2.6,8,.3]);}
  yield;
  upright(drum.x,drum.base,drum.z,()=>{B.lathe(root,stone,[[0,drum.radius+1],[1.5,drum.radius+1],[1.5,drum.radius],[drum.height,drum.radius]],32);B.lathe(root,gold,[[drum.height-.6,drum.radius-.2],[drum.height-.6,drum.radius+.9],[drum.height+.4,drum.radius+.9],[drum.height+.4,drum.radius-1.5]],32);});
  for(let i=0;i<20;i++){const a=i*Math.PI/10;lampAt([drum.x+(drum.radius+.05)*Math.sin(a),drum.base+3.4,drum.z+(drum.radius+.05)*Math.cos(a)],[1.7,2.6,.4],a);}
  cupola(whole,dome.x,dome.base,dome.z,dome.radius,dome.rise,7,32);
  for(const d of minorDomes)cupola(root,d.x,d.base,d.z,d.radius,d.rise,d.radius*.6,18);
  for(const s of spires){
    const h=s.height;upright(s.x,0,s.z,()=>{B.lathe(root,stone,[[0,3.6],[13,3.2],[h*.66,2.1]],10);B.lathe(root,gold,[[h*.66,2],[h*.67,2.8],[h*.69,2.8],[h*.7,1.7]],10);B.lathe(root,stone,[[h*.7,1.6],[h*.79,1.4]],10);});
    cupola(root,s.x,h*.79,s.z,1.9,h*.09,h*.12,10);
    for(let i=0;i<3;i++)lampAt([s.x,h*(.36+.12*i),s.z+2.9-i*.25],[.7,2,.3]);
  }
  // Burning: the dome is an open shell with fire behind it, ribs standing.
  upright(dome.x,dome.base,dome.z,()=>{B.lathe(burnt,stone,onion.slice(0,4).map(([h,r])=>[h*dome.rise,r*dome.radius]),22,{arc:[.5,5.1]});B.lathe(burnt,stone,onion.slice(0,5).map(([h,r])=>[h*dome.rise,r*dome.radius*.985]),9,{arc:[2.2,3.9]});});
  for(let i=0;i<9;i++){const a=i*.698,r=dome.radius;B.beam(burnt,stone,[dome.x+r*Math.cos(a),dome.base,dome.z+r*Math.sin(a)],[dome.x+r*.86*Math.cos(a),dome.base+dome.rise*(.45+.13*(i%3)),dome.z+r*.86*Math.sin(a)],.8);}
  const parts=yield* B.buildSteps();
  for(const mesh of parts){mesh.name='Palace '+mesh.material.name;if([land,street,beyond].includes(mesh.material)){mesh.alphaIndex=mesh.material===land?1:2;}}
  stone.backFaceCulling=false;
  // What the fire does to the palace: soot by how near it is, and roofs fallen in between their walls. Both states are kept.
  const states=[];
  for(const mesh of parts.filter(mesh=>[stone,gold,arches,roof,paving].includes(mesh.material)&&mesh.parent!==whole)){
    yield;
    const place=mesh.getVerticesData('position'),fallen=Float32Array.from(place),count=place.length/3,white=new Float32Array(count*4).fill(1),sooty=new Float32Array(count*4).fill(1),open=mesh.parent===burnt;
    for(let i=0;i<count;i++){
      const x=place[3*i],y=place[3*i+1],z=place[3*i+2],heat=heatAt(x,z),k=open?.4:mesh.material===paving?1:.66*(1-.86*Math.min(1,heat*2.4));
      sooty.set([k,k*.95,k*.93],4*i);
      const under=mesh.material===roof&&heat>.2&&ridges.find(r=>Math.abs(x-r.x)<=r.a&&Math.abs(z-r.z)<=r.b&&y>r.eaves+.5);
      if(under)fallen[3*i+1]=under.eaves-1.5-2*Math.abs(Math.sin(x*1.7+z*2.3));
    }
    mesh.setVerticesData('color',white,true);if(mesh.material===roof)mesh.setVerticesData('position',place,true);
    states.push({mesh,burn(fire){mesh.updateVerticesData('color',fire?sooty:white);if(mesh.material===roof)mesh.updateVerticesData('position',fire?fallen:place);}});
  }
  const precinct=paving.diffuseTexture;let scorched;

  const cities=[yield* buildCity(scene,root,houses,lamps),yield* buildCity(scene,root,houses,lamps,true)];cities[0].mesh.setEnabled(true);
  let smoke,embers;// built the first time the palace burns
  function* burn(){
    embers=light('Palace city embers',yield* paintEmbers(scene,palaceFires,palaceBurns));
    yield;
    const E=makeStationBuilder(scene);groundSheet(E,burnt,embers,CITY,1.8,56);
    // The same firelight on the terraces, in the fallen roofs and inside the broken dome.
    const glow=(x,z,w,d,y)=>{const q=[[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],[x-w/2,y,z-d/2]];E.quad(burnt,embers,q,[0,1,0],q.map(p=>uvOf(CITY,p[0],p[2])));};
    for(const t of terraces)glow(t.x,t.z,t.width,t.depth,t.top+.3);
    for(const r of ridges)if(heatAt(r.x,r.z)>0||heatAt(r.x,r.z+r.b*.7)>0||heatAt(r.x,r.z-r.b*.7)>0)glow(r.x,r.z,2*r.a-2.6,2*r.b-2.6,r.eaves-.2);
    glow(dome.x,dome.z,dome.radius*1.9,dome.radius*1.9,dome.base+1);
    E.at(UPRIGHT,[dome.x,dome.base,dome.z],1,()=>{const seg=22,P=[],N=[],UV=[];for(const [h,r] of onion.slice(0,4)){P.push([]);N.push([]);UV.push([]);for(let i=0;i<=seg;i++){const a=.5+4.6*i/seg,c=Math.cos(a),s=Math.sin(a);P.at(-1).push([r*dome.radius*.96*c,r*dome.radius*.96*s,h*dome.rise]);N.at(-1).push([-c,-s,0]);UV.at(-1).push(uvOf(CITY,dome.x+(12+22*h)*c,dome.z+(12+22*h)*s));}}E.grid(burnt,embers,P,N,UV);});
    embers.backFaceCulling=false;E.build()[0].alphaIndex=2;
    yield;
    scorched=yield* paintScorched(scene,precinct,palaceBurns);
    yield;
    smoke=createPalaceSmoke(scene,burnt,[{x:dome.x,y:dome.base+3,z:dome.z,size:36},...palaceBurns.slice(1).map((b,i)=>({x:b.x,y:[26,8,8,14][i],z:b.z,size:b.radius*[.72,.5,.6,.5][i]})),...palaceFires.map(f=>({x:f.x,y:3-groundDrop(f.x,f.z,R),z:f.z,size:f.radius*.42}))]);
  }
  let look,here=false,hidden=false;
  const follow=siteLevel(scene,root,CITY.span*.42,level=>{hidden=level==='hidden';root.setEnabled(!hidden);cities.forEach(({mesh},i)=>mesh.setEnabled((level==='far')===!!i));});
  let ready=false;
  return {
    root,label:'palace',
    dressed:next=>ready&&look===next,
    /** Build what this look needs, then show it in the last step. */
    *dress(next){
      const alight=next==='burning',fire=alight||next==='ruined';// `ruined`: as broken and black, with the fires out and some lamps lit again
      if(fire&&!smoke){yield* burn();yield;}
      const change=look!==next||burnt.isEnabled(false)!==fire;
      look=next;ready=true;
      if(!change)return;
      whole.setEnabled(!fire);burnt.setEnabled(fire);
      for(const mesh of burnt.getChildMeshes())if(mesh.material===embers||mesh.name==='Palace smoke')mesh.setEnabled(alight);
      for(const city of cities)city.mesh.updateVerticesData('color',fire?city.burnt:city.lit);
      for(const state of states)state.burn(fire);
      paving.diffuseTexture=fire?scorched:precinct;
      for(const m of [arches,paving,houses])m.emissiveTexture.level=alight?.12:fire?.5:1.35;
    },
    place(pose){
      here=!!pose;root.setEnabled(here&&!hidden);if(!pose)return;
      root.position.set(pose.x,pose.y,pose.z);root.rotation.set(-pose.pitch,pose.yaw,0);
    },
    frame(seconds){
      if(!here||follow()==='hidden'||look!=='burning')return;
      const flicker=.86+.08*Math.sin(seconds*3.1)+.06*Math.sin(seconds*7.7+1);
      embers.emissiveTexture.level=flicker;smoke.frame(seconds,scene.activeCamera);
    },
  };
});
