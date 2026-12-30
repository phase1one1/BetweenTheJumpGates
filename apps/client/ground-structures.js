import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {canvasTexture} from './hull-canvas.js';
import {IDENT,makeStationBuilder} from './station-kit.js';

// Buildings that a mission puts on a planet (packages/sim/ground-building.mjs), upright on +Y, their middle at the origin, in game metres.
const finishes=new WeakMap();
function finish(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const noise=(ctx,w,h,seed,n,tone)=>{const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);for(let i=0;i<n;i++){ctx.fillStyle='rgba('+tone+','+(.05+r()*.16)+')';ctx.fillRect(r()*w,r()*h,3+r()*26,2+r()*9);}};
  const steel=(ctx,w,h)=>{
    ctx.fillStyle='#8d8794';ctx.fillRect(0,0,w,h);ctx.fillStyle='rgba(30,24,38,.75)';
    for(let y=0;y<h;y+=h/12){ctx.fillRect(0,y,w,h/90);for(let x=0;x<w;x+=w/4){ctx.save();ctx.translate(x,y);ctx.rotate(.6);ctx.fillRect(0,0,w/3.4,h/110);ctx.restore();}}
    noise(ctx,w,h,91,60,'52,40,60');
  };
  const wall=(ctx,w,h)=>{
    ctx.fillStyle='#b98a68';ctx.fillRect(0,0,w,h);noise(ctx,w,h,17,170,'96,54,34');
    ctx.fillStyle='rgba(70,38,26,.5)';for(let y=0;y<h;y+=h/6)ctx.fillRect(0,y,w,h/80);
    for(let i=0;i<4;i++){const x=w*(.1+i*.23);if(i===2){ctx.fillStyle='#3a221a';ctx.fillRect(x,h*.34,w*.1,h*.66);continue;}ctx.fillStyle='#2c1a15';ctx.fillRect(x-3,h*.34-3,w*.09+6,h*.28+6);ctx.fillStyle='#e8b566';ctx.fillRect(x,h*.34,w*.09,h*.28);}
  };
  const lit=(ctx,w,h)=>{ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);for(const i of [0,1,3]){ctx.fillStyle='#ffb14e';ctx.fillRect(w*(.1+i*.23),h*.34,w*.09,h*.28);}};
  const mat=(label,{tex,color='#ffffff',spec=.08,glow,glowTex}={})=>{const m=new StandardMaterial('Ground structure '+label,scene);m.diffuseColor=Color3.FromHexString(color);m.specularColor=new Color3(spec,spec,spec);
    if(tex)m.diffuseTexture=tex;if(glowTex)m.emissiveTexture=glowTex;if(glow){m.diffuseColor=Color3.Black();m.emissiveColor=Color3.FromHexString(glow);m.disableLighting=true;}return m;};
  const F={steel:mat('steel',{tex:canvasTexture(scene,'Mast lattice',256,512,steel,false),spec:.25}),base:mat('base',{color:'#5d5866'}),dish:mat('dish',{color:'#a59fb0',spec:.3}),
    wall:mat('house wall',{tex:canvasTexture(scene,'House wall',512,128,wall,false),glowTex:canvasTexture(scene,'House windows',512,128,lit,false)}),roof:mat('house roof',{color:'#94664a'}),lamp:mat('lamp',{glow:'#ff3a26'}),white:mat('blanket',{color:'#f1f3f6'}),robe:mat('blue robe',{color:'#5d78a8'}),sand:mat('sand robe',{color:'#cbb48c'}),skin:mat('skin',{color:'#d9ab8c'}),gold:mat('rail',{color:'#d8b24a',spec:.4}),cable:mat('lift cable',{glow:'#bfe6ff'}),beacon:mat('roof lamp',{glow:'#fff0b0'}),halo:mat('lamp halo',{glow:'#ffc24a'})};
  for(const m of [F.white,F.robe,F.sand,F.skin,F.roof,F.gold])m.emissiveColor=m.diffuseColor.scale(.38);F.halo.alpha=.16;F.halo.alphaMode=1;finishes.set(scene,F);return F;
}
const built=(B,root,name)=>{for(const mesh of B.build())mesh.name=name+' '+mesh.material.name;return root;};
// A box with its walls textured once round each side: `foot` and `top` are half sizes [x, z].
function walls(B,root,material,foot,top,low,high){
  const corners=([x,z],y)=>[[x,y,z],[-x,y,z],[-x,y,-z],[x,y,-z]],a=corners(foot,low),b=corners(top,high),normals=[[0,0,1],[-1,0,0],[0,0,-1],[1,0,0]];
  for(let i=0;i<4;i++){const j=(i+1)%4;B.quad(root,material,[a[i],a[j],b[j],b[i]],normals[i],[[0,0],[1,0],[1,1],[0,1]]);}
  return b;
}
export function createSignalMast(scene,name){
  const F=finish(scene),root=new TransformNode(name,scene),B=makeStationBuilder(scene);
  B.box(root,F.base,[0,-21,0],[16,6,16]);B.box(root,F.base,[9,-20.5,-7],[7,5,6]);
  walls(B,root,F.steel,[3.6,3.6],[1.1,1.1],-18,20);
  for(const [x,y,z] of [[0,9,3.4],[0,13,-3.2],[3.2,16,0],[-3.4,11,0]]){const along=x?[1.2,5.6,5.6]:[5.6,5.6,1.2];B.box(root,F.dish,[x,y,z],along);}
  for(const y of [4,18])for(const turn of [0,1])B.box(root,F.steel,[0,y,0],turn?[.5,.5,11]:[11,.5,.5]);
  B.box(root,F.lamp,[0,21.4,0],[1.8,1.8,1.8]);for(const s of [-1,1])B.box(root,F.lamp,[s*5.6,18,0],[.8,.8,.8]);
  return built(B,root,name);
}
export function createGroundHouse(scene,name){
  const F=finish(scene),root=new TransformNode(name,scene),B=makeStationBuilder(scene);
  const top=walls(B,root,F.wall,[11.5,8.5],[10.4,7.4],-6,3.6);B.quad(root,F.roof,top,[0,1,0],[[0,0],[1,0],[1,1],[0,1]]);
  for(const s of [-1,1]){B.box(root,F.roof,[0,4,s*7],[21.6,1.4,1.2]);B.box(root,F.roof,[s*10,4,0],[1.2,1.4,14]);}
  B.box(root,F.roof,[5,5,-3],[5,2.6,4]);
  return built(B,root,name);
}
// The people on the roof of a building 30 m high whose middle is the origin: they stand between a water tank and the door of the stairs, nine lie on
// stretchers. The lift runs between the roof and a ship that holds over it, and shows only while somebody is near enough to use it.
const ROOF=15,LIFT_TOP=88,LIFT_NEAR=330;
export function createRescueRoof(scene,name){
  const F=finish(scene),root=new TransformNode(name,scene),B=makeStationBuilder(scene),cab=makeStationBuilder(scene),lift=new TransformNode(name+' lift',scene),floor=new TransformNode(name+' lift floor',scene);
  lift.parent=root;floor.parent=lift;let seed=733;const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296),robes=[F.white,F.dish,F.robe,F.sand];
  B.box(root,F.white,[-24,ROOF+4.4,0],[9,6,9]);for(const x of [-27,-21])for(const z of [-3,3])B.box(root,F.base,[x,ROOF+.8,z],[.8,1.8,.8]);// the tank
  B.box(root,F.dish,[24,ROOF+2,-4],[6,4.2,6]);B.box(root,F.base,[20.9,ROOF+1.4,-4],[.3,2.8,2.2]);// the stairs and their door
  const person=(x,z)=>{const h=1.7+r()*.4,robe=robes[Math.floor(r()*robes.length)];B.box(root,robe,[x,ROOF+h*.42,z],[.9,h*.84,.8]);B.box(root,F.skin,[x,ROOF+h*.93,z],[.45,.45,.45]);};
  for(let i=0;i<21;i++){const a=i*2.4,d=7+(i%4)*1.9;person(Math.sin(a)*d*.9+1,Math.cos(a)*d*.8);}
  for(let i=0;i<9;i++){const x=-14+(i%5)*3.3,z=(i<5?15:-15)+r();B.box(root,F.base,[x,ROOF+.45,z],[1.3,.3,3]);B.box(root,F.white,[x,ROOF+.75,z],[1.1,.4,2.1]);B.box(root,F.skin,[x,ROOF+.8,z-1.25],[.5,.45,.5]);}
  for(const s of [-1,1])for(const q of [-1,1]){B.box(root,F.lamp,[s*5,ROOF+.3,q*5],[.7,.6,.7]);B.box(lift,F.cable,[s*2.3,(ROOF+LIFT_TOP)/2,q*2.3],[.16,LIFT_TOP-ROOF,.16]);}
  cab.box(floor,F.dish,[0,0,0],[5.4,.5,5.4]);for(const s of [-1,1]){cab.box(floor,F.gold,[s*2.6,1,0],[.2,.2,5.2]);cab.box(floor,F.gold,[0,1,s*2.6],[5.2,.2,.2]);}
  for(const [x,z] of [[-1,-.8],[1.1,.5],[0,1.4]]){cab.box(floor,F.robe,[x,1,z],[.8,1.5,.7]);cab.box(floor,F.skin,[x,1.95,z],[.42,.42,.42]);}
  built(cab,root,name);let clock=0;
  const observer=scene.onBeforeRenderObservable.add(()=>{
    const at=root.getAbsolutePosition(),eye=scene.activeCamera?.globalPosition,near=!!eye&&Math.hypot(eye.x-at.x,eye.y-at.y,eye.z-at.z)<LIFT_NEAR;
    if(near!==lift.isEnabled(false))lift.setEnabled(near);if(!near)return;
    clock+=Math.min(100,scene.getEngine().getDeltaTime())/1000;const t=clock%14/14,up=t<.4?t/.4:t<.5?1:t<.9?1-(t-.5)/.4:0;// up, a moment in the hold, down, a moment on the roof
    floor.position.y=ROOF+.5+(LIFT_TOP-ROOF-1)*up*up*(3-2*up);
  });
  root.onDisposeObservable.addOnce(()=>scene.onBeforeRenderObservable.remove(observer));
  return built(B,root,name);
}
/** A lamp on a roof that can be seen from the air: a signal to a pilot. */
export function createRoofLamp(scene,name){
  const F=finish(scene),root=new TransformNode(name,scene),B=makeStationBuilder(scene);
  B.box(root,F.base,[0,-1.6,0],[1.6,2.4,1.6]);B.box(root,F.beacon,[0,1.4,0],[4.4,4.4,4.4]);
  const flame=new TransformNode(name+' flame',scene),H=makeStationBuilder(scene);flame.parent=root;for(const r of [7,4.8])H.at(IDENT,[0,1.4,0],1,()=>H.lathe(flame,F.halo,Array.from({length:9},(_,i)=>{const a=Math.PI*i/8;return [-r*Math.cos(a),r*Math.sin(a)];}),16));H.box(flame,F.halo,[0,16,0],[1.6,30,1.6]);
  built(H,root,name);return built(B,root,name);
}
/** Drawn by the landing site itself: nothing here. */
export const createGroundBuilding=(scene,name)=>new TransformNode(name,scene);
