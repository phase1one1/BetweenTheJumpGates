import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {canvasTexture} from './hull-canvas.js';
import {makeStationBuilder} from './station-kit.js';

// A free-floating freight crate, 18 m long, in game metres: ribbed steel walls in a heavy frame, a customs stencil on each long side, doors
// at the stern. The open hatch on top shows what it really carries: a transmitter with a mast and red lamps.
const W=5.2,H=5.2,L=9;
const finishes=new WeakMap();
function finish(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const wall=stencil=>(ctx,w,h)=>{
    let seed=stencil?419:77;const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    ctx.fillStyle='#74777a';ctx.fillRect(0,0,w,h);
    for(let x=0;x<w;x+=w/18){ctx.fillStyle='rgba(30,32,36,.55)';ctx.fillRect(x,0,w/52,h);ctx.fillStyle='rgba(190,194,198,.35)';ctx.fillRect(x+w/52,0,w/90,h);}
    for(let i=0;i<90;i++){ctx.fillStyle='rgba(70,48,34,'+(.06+r()*.2)+')';ctx.fillRect(r()*w,r()*h,2+r()*7,6+r()*40);}
    if(!stencil)return;
    ctx.fillStyle='rgba(226,221,205,.92)';ctx.fillRect(w*.09,h*.2,w*.4,h*.42);
    ctx.fillStyle='#8d2f22';ctx.fillRect(w*.09,h*.2,w*.4,h*.07);
    ctx.fillStyle='#25282c';ctx.font='bold '+Math.round(h*.101)+'px sans-serif';ctx.textBaseline='top';
    ctx.fillText('MEDICAL',w*.115,h*.29);ctx.fillText('SUPPLIES',w*.115,h*.39);
    ctx.fillStyle='#8d2f22';ctx.font='bold '+Math.round(h*.055)+'px sans-serif';ctx.fillText('TAU CETI',w*.115,h*.505);ctx.fillText('CUSTOMS',w*.115,h*.56);
    ctx.save();ctx.translate(w*.41,h*.525);ctx.rotate(-.18);ctx.strokeStyle='#8d2f22';ctx.lineWidth=h*.018;ctx.beginPath();ctx.arc(0,0,h*.075,0,2*Math.PI);ctx.stroke();ctx.beginPath();ctx.arc(0,0,h*.045,0,2*Math.PI);ctx.stroke();ctx.restore();
    ctx.fillStyle='rgba(226,221,205,.8)';ctx.font='bold '+Math.round(h*.12)+'px sans-serif';ctx.fillText('TO IO',w*.66,h*.3);
  };
  const mat=(label,{tex,color='#ffffff',spec=.1,glow}={})=>{const m=new StandardMaterial('Cargo crate '+label,scene);m.diffuseColor=Color3.FromHexString(color);
    if(tex)m.diffuseTexture=tex;m.specularColor=new Color3(spec,spec,spec);if(glow){m.diffuseColor=Color3.Black();m.emissiveColor=Color3.FromHexString(glow);m.disableLighting=true;}return m;};
  const F={side:mat('stencilled wall',{tex:canvasTexture(scene,'Cargo crate stencil',512,256,wall(true),false)}),wall:mat('wall',{tex:canvasTexture(scene,'Cargo crate ribs',512,256,wall(false),false)}),
    frame:mat('frame',{color:'#4b4e52',spec:.2}),kit:mat('transmitter',{color:'#2b2e33',spec:.3}),lamp:mat('lamps',{glow:'#ff3a26'})};
  finishes.set(scene,F);return F;
}
export function createCargoCrate(scene,name){
  const F=finish(scene),root=new TransformNode(name,scene),B=makeStationBuilder(scene),uv=[[0,1],[1,1],[1,0],[0,0]].map(([u,v])=>[u,1-v]);
  for(const s of [-1,1]){
    B.quad(root,F.side,[[s*W,-H,-s*L],[s*W,-H,s*L],[s*W,H,s*L],[s*W,H,-s*L]],[s,0,0],uv);
    B.quad(root,F.wall,[[-s*W,-H,s*L],[s*W,-H,s*L],[s*W,H,s*L],[-s*W,H,s*L]],[0,0,s],uv);
    B.quad(root,F.wall,[[-W,s*H,-L],[W,s*H,-L],[W,s*H,L],[-W,s*H,L]],[0,s,0],uv);
  }
  for(const x of [-1,1])for(const y of [-1,1]){B.box(root,F.frame,[x*W,y*H,0],[.9,.9,2*L+.9]);
    for(const z of [-1,1])B.box(root,F.frame,[x*W,y*H,z*L],[1.7,1.7,1.7]);}
  for(const z of [-1,1])for(const k of [-1,1]){B.box(root,F.frame,[k*W,0,z*L],[.9,2*H,.9]);B.box(root,F.frame,[0,k*H,z*L],[2*W,.9,.9]);}
  for(const x of [-2.4,2.4])B.box(root,F.frame,[x,0,-L-.3],[.35,2*H-1.4,.35]);
  // The transmitter standing out of its open hatch.
  B.box(root,F.frame,[0,H+.4,1],[6.4,.8,9]);B.box(root,F.kit,[0,H+1.5,1],[4.6,1.8,7]);
  B.beam(root,F.kit,[0,H+2,2.6],[0,H+9.4,2.6],.4);
  for(let k=0;k<4;k++){const y=H+4+k*1.6,q=2.6-k*.5;B.beam(root,F.kit,[-q,y,2.6],[q,y,2.6],.2);B.beam(root,F.kit,[0,y,2.6-q],[0,y,2.6+q],.2);}
  for(const [x,y,z] of [[0,H+9.6,2.6],[-1.6,H+2.6,-1.6],[1.6,H+2.6,-1.6]])B.box(root,F.lamp,[x,y,z],[.8,.8,.8]);
  for(const mesh of B.build())mesh.name=name+' '+mesh.material.name;
  return root;
}
