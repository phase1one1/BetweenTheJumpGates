import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';

const finishes=new WeakMap();

// Each plane has its own flight-line coordinates. The insignia reads upright
// on either side of a sail and stays clear of its thin cutting edge.
function imperialLacquer(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const paint=new DynamicTexture('Vorchan plum hull plating',512,scene,true);
  const ctx=paint.getContext();
  ctx.fillStyle='#70315f';ctx.fillRect(0,0,512,512);
  for(let row=0;row<12;row++)for(let col=-1;col<12;col++){
    const x=col*48+row%2*24,y=row*46;
    ctx.fillStyle='rgba(38,11,43,'+((row*11+col*7+20)%8*.018+.04)+')';
    ctx.fillRect(x+1,y+1,46,44);
    ctx.fillStyle='rgba(44,24,41,.56)';ctx.fillRect(x,y,48,1);ctx.fillRect(x,y,1,46);
    ctx.fillStyle='rgba(230,177,164,.36)';ctx.fillRect(x+4,y+3,8,1);
  }
  ctx.save();ctx.translate(291,239);ctx.rotate(-.25);
  ctx.fillStyle=ctx.strokeStyle='#cd9b57';ctx.lineWidth=5;
  ctx.beginPath();ctx.ellipse(0,0,13,17,0,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.arc(0,0,6,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.moveTo(-18,-3);ctx.quadraticCurveTo(-18,18,0,24);
  ctx.lineTo(6,40);ctx.quadraticCurveTo(-24,22,-18,-3);ctx.fill();
  ctx.beginPath();ctx.moveTo(18,4);ctx.quadraticCurveTo(20,-15,0,-23);
  ctx.lineTo(-8,-38);ctx.quadraticCurveTo(28,-22,18,4);ctx.fill();
  ctx.restore();
  paint.update(false);paint.anisotropicFilteringLevel=4;
  const material=new StandardMaterial('Vorchan imperial lacquer',scene);
  material.diffuseTexture=paint;material.specularColor=new Color3(.12,.08,.11);
  material.backFaceCulling=false;finishes.set(scene,material);return material;
}

export function buildVorchan(scene,{skin,pod,block,drive,portBanks}){
  const lacquer=imperialLacquer(scene);
  // Distances and the fore/aft edges are authored together to preserve the
  // crescent's negative space, even where the tip curves back over its root.
  function blade(label,axis,sign,sections){
    const stations=sections.map(([distance,aft,fore,h,offset])=>
      [distance,(fore-aft)/2,h,offset,(aft+fore)/2]);
    const foil=skin(label,stations,'structure',axis,sign,16);
    const p=foil.getVerticesData('position'),uv=[];
    for(let i=0;i<p.length;i+=3){
      const span=Math.abs(p[i+(axis==='y'?1:0)]);
      uv.push(span/sections.at(-1)[0],(p[i+2]+43)/60);
    }
    foil.setVerticesData('uv',uv);foil.material=lacquer;
    skin(label+' gold leading edge',sections.map(([d,aft,fore,h,offset])=>
      [d,Math.min(1.05,(fore-aft)*.48),Math.max(.1,h*.35),offset,fore-.43]),'trim',axis,sign,10);
  }
  const metal=skin('recessed engine room',[[-41,4.4,2.5],[-38,7,3.9],[-31,8,4.2],[-20,6,3.6],[-9,3.5,2.6],[-6,3.4,2.2]],'machined','z',1,10).material;
  // Use a separate dark alloy to preserve the highlights on unpainted gun
  // barrels. The panel map is already shared with the fleet machinery.
  let alloy=scene.getMaterialByName('Vorchan exposed graphite');
  if(!alloy){
    alloy=metal.clone('Vorchan exposed graphite');
    alloy.diffuseColor=new Color3(.30,.27,.28);
    alloy.specularColor=new Color3(.1,.09,.1);
  }
  function frame(label,x,y,z,w,h,d){
    const mesh=block(label,x,y,z,w,h,d,'machined');
    mesh.material=alloy;return mesh;
  }
  frame('neck umbilical',0,0,7.5,2.8,2.3,34);
  for(const sign of [-1,1]){
    blade('swept sail','y',sign,[
      [1,-41,-10,2.5,0],[7,-40,-9,2,0],[14,-37,-7,1.6,0],
      [21,-31,-4,1.3,0],[26,-24,0,1,0],[30,-15,5,.66,0],[32,-6,9,.38,0],[32.5,7.4,10,.16,0],
    ]);
    const foil=[[4,-39,-12,1.85,0],[10,-40,-11,1.55,0],[18,-40,-11,1.23,-.3],
      [25,-39,-12,1,-.65],[31,-37,-15,.8,-1],[36,-34,-18,.6,-1.4],[39,-30,-21,.4,-1.7],[40,-25.7,-24,.17,-1.8]];
    blade('lateral wing','x',sign,foil);
    pod('aft drive fairing',sign*4.5,0,-34,7,7,18,'armor');
    drive(sign*4.5,0,-43.5,2.5);
    for(const y of [-1.5,1.5])frame('neck longeron',sign*3.05,y,7,.65,.72,33);
    for(const z of [-6,-.5,5,10.5,16]){
      frame('neck frame',sign*3.05,0,z,.7,3.6,.7);
      frame('diagonal neck truss',sign*3.05,0,z+2.65,.54,.59,6).rotation.x=-.49;
      frame('exposed top plate',sign*1.85,1.8,z+1.2,3.1,.57,3.4);
      block('service hatch latch',sign*2.3,2.14,z+.4,.4,.18,1,'trim');
    }
    skin('fixed plasma gun',[[26,1.3,1,-1.05,sign*3.1],[34,1.35,1.1,-1.05,sign*3.1],
      [39,.8,.72,-1.05,sign*3.1],[43,.63,.6,-1.05,sign*3.1]],'machined');
    block('plasma port',sign*3.1,-1.05,43.4,.89,.8,.7,'structure');
  }
  const prow=skin('beaked command gondola',[[17,2.8,2.4],[22,4.8,3.1],[28,5.5,3.6],[34,5,3.3],[40,3,2],[44,1,.68,-.8]],'armor','z',1,8);
  prow.material=lacquer;
  skin('command gondola gold belt',[[28,5.5,.38],[34,5.05,.44],[40,3.15,.35],[43,1.6,.27,-.6]],'trim');
  const roof=pod('bridge armored roof',0,3,28,6.2,2.6,13,'structure');
  roof.material=alloy;
  for(const s of [-1,1])for(const z of [24,26.5,29,31.5]){
    const window=block('command window',s*2.7,3.62,z,.56,.52,1.45,'light');
    window.rotation.z=-s*.32;
  }
  portBanks(5,0,28);portBanks(21,-.4,-15);
}
