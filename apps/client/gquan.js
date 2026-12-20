import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer.js';

// Paint lives in the ship's plan coordinates, giving port and starboard armor
// matching markings without stretching the design around the narrow prow.
const finishes=new WeakMap();
function gquanPaint(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const texture=new DynamicTexture('G’Quan chevrons and squadron band',{width:1024,height:1536},scene,true);
  const ctx=texture.getContext();
  ctx.fillStyle='#a72c26';ctx.fillRect(0,0,1024,1536);
  let seed=137;
  const draw=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  // Fractured, angular fields bordered in ivory. Vary the cut and angle
  // of each field so the wide stern wings never read as a tiled emblem.
  const fields=[
    [[-7,5],[93,-12],[80,16],[40,41],[31,70],[10,96],[13,46],[-12,56]],
    [[-14,0],[94,3],[88,25],[51,30],[72,63],[46,56],[28,80],[6,86],[24,38]],
    [[0,8],[84,-9],[82,13],[52,32],[63,61],[17,99],[27,53],[9,43]],
    [[-12,3],[85,-4],[72,25],[45,34],[63,44],[12,96],[17,59],[-13,77]],
  ];
  for(let r=-1;r<16;r++)for(let c=-1;c<11;c++){
    ctx.save();ctx.translate(c*110+(r%2)*45,r*109);
    ctx.rotate((c%2?-.31:.14)+(draw()-.5)*.45);
    ctx.scale(.81+draw()*.25,.72+draw()*.46);
    const corners=fields[Math.floor(draw()*fields.length)];
    ctx.beginPath();for(const [i,[x,y]] of corners.entries()){
      if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    }
    ctx.closePath();ctx.lineWidth=4.6;ctx.strokeStyle='#dac9a8';ctx.stroke();
    ctx.fillStyle=draw()>.45?'#211e21':'#393235';ctx.fill();ctx.restore();
  }
  // A unilateral green identification field with small Narn-style insignia.
  ctx.fillStyle='#275e3e';ctx.fillRect(567,888,298,131);
  for(let i=0;i<3;i++){
    const x=644+i*31,y=945+(i===1?-13:6);
    ctx.fillStyle='#d7baa0';ctx.beginPath();ctx.moveTo(x,y-10);ctx.lineTo(x+7,y);
    ctx.lineTo(x,y+11);ctx.lineTo(x-7,y);ctx.fill();ctx.fillStyle='#ab3027';ctx.fillRect(x-3,y-5,6,9);
  }
  for(let i=0;i<23000;i++){
    const x=draw()*1024,y=draw()*1536;
    ctx.fillStyle=draw()>.48?'rgba(210,201,187,.18)':'rgba(17,16,18,.20)';
    ctx.fillRect(x,y,1+draw()*6,1+draw()*3);
  }
  for(let i=0;i<=24;i++){
    const y=i*64;ctx.fillStyle='rgba(25,24,25,.55)';ctx.fillRect(0,y,1024,1.8);
    for(let j=-1;j<10;j++)ctx.fillRect(j*112+(i%2)*50,y,1.5,64);
  }
  texture.update(false);texture.anisotropicFilteringLevel=4;
  const mat=new StandardMaterial('G’Quan painted armor',scene);
  mat.diffuseTexture=texture;mat.diffuseColor=new Color3(.83,.81,.8);
  mat.specularColor=new Color3(.16,.14,.13);mat.backFaceCulling=false;
  finishes.set(scene,mat);return mat;
}

export function buildGquan(scene,{skin,block,drive,portBanks}){
  const painted=gquanPaint(scene);
  function armor(label,stations,axis='z',side=1){
    const mesh=skin(label,stations,'structure',axis,side,8);
    const points=mesh.getVerticesData(VertexBuffer.PositionKind),uv=[];
    for(let i=0;i<points.length;i+=3)uv.push(.5+points[i]/145,.5+points[i+2]/233);
    mesh.setVerticesData(VertexBuffer.UVKind,uv);mesh.material=painted;return mesh;
  }
  // A pair of broad planar blades encloses the narrow, open-ended gun trench.
  for(const s of [-1,1]){
    const blade=[[-112.5,.45,.38,0,15],[-58,8,2.3,0,22],[-19,11,3.4,0,25],
      [20,13,4.9,0,25],[44,11,3.8,0,23],[78,5.7,2.2,0,17],[112.5,.35,.25,0,10]];
    armor('painted prow blade',blade.map(([z,w,h,y,x])=>[z,w,h,y,s*x]));
    armor('swept stern plane',[[12,20,2,0,-91],[22,27,2.1,0,-76],[41,23,1.8,0,-63],[59,13,1.4,0,-54],[65,3,1,0,-49]],'x',s);
    // Two thin arches pass above and below the central machinery. From ahead
    // their open oval frames the ship; in plan both sweep back to the tip pods.
    for(const half of [-1,1]){
      const arch=[[0,8,1.3,17.4,12],[14,8,1.45,16.9,4],[30,7.7,1.35,15,-10],
        [48,6.5,1.25,11.6,-29],[60,5,1.15,7,-44],[66,3,.9,1.4,-51]];
      armor('arched transverse armor',arch.map(([x,w,h,y,z])=>[x,w,h,half*y,z]),'x',s);
    }
    armor('transverse wingtip blister',[[-68,1.1,1,0,s*65],[-61,3.9,4.3,0,s*65],[-48,4.1,4.6,0,s*65],[-40,2.8,3.2,0,s*65],[-36,.6,.55,0,s*65]]);
    // Exposed parallel barrels and open transverse braces inside the bow.
    for(const [x,y,z] of [[5,1.8,94],[9,-1.8,87]]){
      skin('black accelerator barrel',[[30,1.65,1.65,y,s*x],[47,1.65,1.65,y,s*x],[z-3,1.1,1.1,y,s*x],[z,.95,.95,y,s*x]],'structure','z',1,12);
      for(const ring of [49,54,z-13,z-8])skin('heat collar',[[ring,1.8,1.8,y,s*x],[ring+1.15,1.8,1.8,y,s*x]],'structure','z',1,10);
    }
    for(let z=45;z<86;z+=8)block('accelerator support',s*7,0,z,9,.9,1.2,'machined');
    block('inner bulkhead',s*8,0,34,7.5,11,9,'machined');
    for(let z=-42;z<22;z+=6){
      block('keel shear frame',s*9,0,z,5,12,1.5,'machined');
      block('vent lip',s*6.6,6.2,z,7.6,.7,1.7,'structure');
    }
    for(const y of [-3,3])block('feed rail',s*9,y,-5,1.7,1.4,83,'machined');
  }
  block('central service keel',0,0,-17,15,8,103,'structure');
  for(const side of [-1,1]){
    block('upper machinery rail',side*3.7,4.6,-14,1,1.3,55,'machined');
    for(let i=0;i<5;i++){
      const z=-30+i*10;
      block('armored bus housing',side*3.7,5.7,z,4.9,2.4,7.8,'structure');
      block('bus coupling',side*3.7,7,z+2.6,4.1,.42,.88,'coupling');
      block('vent grating',side*3.8,7,z-.5,2.8,.42,1.6,'machined');
    }
  }
  const bay=block('recessed forward bay',0,.3,35.4,8.3,4.2,.4,'structure');
  const red=scene.getMaterialByName('G’Quan bay reflector') ?? new StandardMaterial('G’Quan bay reflector',scene);
  red.diffuseColor=new Color3(.26,.025,.018);red.emissiveColor=new Color3(.21,.012,.006);
  bay.material=red;
  block('bay lintel',0,3,35.9,10,1.5,2.1,'structure');
  block('bay sill',0,-2.4,35.9,10,1.3,2.1,'structure');
  for(const side of [-1,1])block('bay jamb',side*4.8,0,35.9,1.3,5.6,2.1,'structure');
  block('shadow between hangar decks',0,.65,35.8,8,.57,.3,'structure');
  armor('raised command cap',[[-5,4,2,10,0],[8,8,3.3,11,0],[24,6,2.5,10,0],[34,3,1,8,0]]);
  block('bridge vision strip',0,9,27,9,1.1,1.5,'light');
  for(const [x,y] of [[0,6.1],[-7,-5.2],[7,-5.2]]){
    skin('main engine casing',[[-94,5.6,5.6,y,x],[-69,6.6,6.6,y,x],[-36,5.2,5.2,y,x]],'structure','z',1,20);
    for(const z of [-89,-85,-72,-69,-65,-54,-50,-46]){
      skin('reactor cooling disks',[[z,6.7,6.7,y,x],[z+1.1,6.7,6.7,y,x]],z< -80?'structure':'coupling','z',1,20);
    }
    skin('ribbed stern nozzle',[[-96,6.4,6.4,y,x],[-90,6.6,6.6,y,x]],'structure','z',1,24);
    drive(x,y,-96.5,5.2);
  }
  portBanks(59,0,-50);portBanks(27,0,25);
}
