import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture} from './hull-canvas.js';
import {fleetPaint} from './fleet-paint.js';

const stations=[
  [-48,16,16.5,.35],[-37,13.7,19.8,1.9],[-22,11.4,23,3.8],[-8,11,24,4.1],
  [8,11.6,23.4,3.8],[25,13,20.8,2.4],[48,15.2,15.8,.5],
];
const materialCache=new WeakMap();

// One plate atlas for each side keeps the unit band on the port
// sponson and lets the camouflage maintain its scale through the taper.
function bladePaint(scene,banded){
  const texture=canvasTexture(scene,'Dag’Kar '+(banded?'port':'starboard')+' armor',320,1024,(ctx)=>{
  ctx.fillStyle='#a12b23';ctx.fillRect(0,0,320,1024);
  let seed=banded?6281:7259;
  const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  // Angular charcoal islands leave a red ribbon and pale painted keyline.
  for(let row=-1;row<9;row++)for(let col=-1;col<3;col++){
    const x=col*151+(row%2)*51,y=row*140;
    const dx=next()*29,dy=next()*19;
    ctx.save();ctx.translate(x+72,y+59);ctx.rotate((next()-.5)*.85);
    ctx.scale(next()>.48?-1:1,next()>.52?-1:1);
    ctx.beginPath();ctx.moveTo(-65+dx,-58+dy);
    ctx.lineTo(63,-31+dy);ctx.lineTo(22+dx,6);
    if(next()>.35){ctx.lineTo(56,61);ctx.lineTo(-16+dx,25);}
    ctx.lineTo(-46,56-dy);ctx.closePath();
    ctx.fillStyle=['#372f2c','#4d443a','#342f2f'][Math.floor(next()*3)];
    ctx.strokeStyle='#c8c1ab';ctx.lineWidth=4.4;ctx.lineJoin='miter';
    ctx.fill();ctx.stroke();ctx.restore();
  }
  if(banded){
    ctx.fillStyle='#1d6142';ctx.fillRect(0,576,320,98);
    ctx.strokeStyle='#b5aa83';ctx.lineWidth=3.5;
    ctx.beginPath();ctx.moveTo(55,629);ctx.lineTo(79,609);ctx.lineTo(105,626);ctx.lineTo(84,641);ctx.lineTo(65,627);ctx.stroke();
    for(const x of [137,157,177]){ctx.beginPath();ctx.arc(x,628,4.4,0,Math.PI*2);ctx.fillStyle='#933c30';ctx.fill();ctx.stroke();}
  }
  for(let row=0;row<18;row++){
    const y=row*61;ctx.fillStyle='rgba(35,26,23,.43)';ctx.fillRect(0,y,320,1.8);
    const x=(row%3)*71+36;ctx.fillRect(x,y,1,60);
    ctx.fillStyle='rgba(220,203,169,.49)';ctx.fillRect(x+2,y+2,1,22);
    for(let i=8;i<320;i+=38){ctx.fillStyle='#473c34';ctx.fillRect(i,y+3,2,2);}
  }
  for(let i=0;i<18000;i++){
    ctx.fillStyle=next()>.4?'rgba(255,238,202,.13)':'rgba(15,13,13,.19)';
    ctx.fillRect(next()*320,next()*1024,next()*3+.5,next()*2+.4);
  }
  },false,false);
  texture.anisotropicFilteringLevel=Math.min(8,scene.getEngine().getCaps().maxAnisotropy||1);
  return texture;
}

function finishes(scene){
  if(materialCache.has(scene))return materialCache.get(scene);
  function finish(label,color,texture){
    const m=new StandardMaterial('Dag’Kar '+label,scene);m.diffuseColor=Color3.FromHexString(color);
    if(texture)m.diffuseTexture=texture;
    m.specularColor=Color3.FromHexString('#383634');m.specularPower=37;m.backFaceCulling=false;
    return m;
  }
  const steel=fleetPaint(scene,'ceramic');
  const materials={
    port:finish('port armor','#eeeeeb',bladePaint(scene,true)),red:finish('armor','#eeeeeb',bladePaint(scene,false)),
    lip:finish('edge plating','#77756f',steel),gunmetal:finish('machinery','#554f4c',steel),
    dark:finish('recess','#272627'),brass:finish('conduit','#9a795b'),
    glass:finish('control windows','#b49d56'),drive:finish('drive glow','#e5b994'),
  };
  materials.glass.emissiveColor=Color3.FromHexString('#54491b');
  materials.drive.emissiveColor=Color3.FromHexString('#c17550');
  materialCache.set(scene,materials);return materials;
}

export function createDagKar(scene,name){
  const root=new TransformNode(name,scene),m=finishes(scene),parts=[];
  function assign(mesh,material){
    mesh.material=material;parts.push(mesh);return mesh;
  }
  function block(label,x,y,z,w,h,d,material){
    const b=MeshBuilder.CreateBox(label,{width:w,height:h,depth:d},scene);
    b.position.set(x,y,z);return assign(b,material);
  }
  function barrel(label,x,y,z,fore,aft,length,material,count=12){
    const c=MeshBuilder.CreateCylinder(label,{height:length,diameterTop:fore,diameterBottom:aft,tessellation:count},scene);
    c.rotation.x=Math.PI/2;c.position.set(x,y,z);return assign(c,material);
  }
  // Every loft has beveled side walls, a painted crown and a separate gray
  // rubbing strake. This keeps the red top and the armored inboard wall distinct.
  function platedLoft(label,side,rows,paint){
    const rings=rows.map(([z,inside,outside,h,y=0])=>{
      const w=outside-inside;
      return [[inside+.10*w,y+h],[outside-.12*w,y+h*.89],[outside,y+h*.43],
        [outside,y-h*.36],[outside-.12*w,y-h*.72],[inside+.10*w,y-h*.82],
        [inside,y-h*.42],[inside,y+h*.52]].map(([x,Y])=>[side*x,Y,z]);
    });
    for(const [material,edges] of [[paint,[0,4]],[m.lip,[1,2,3,5,6,7]]]){
      const p=[],indices=[],uv=[];
      for(const edge of edges)for(let i=0;i+1<rows.length;i++){
        const n=(edge+1)%8,base=p.length/3;
        for(const [r,e,u] of [[i,edge,0],[i,n,1],[i+1,n,1],[i+1,edge,0]]){
          const point=rings[r][e];p.push(...point);
          uv.push(u,material===paint? .5-point[2]/96:point[2]/15);
        }
        if(side>0)indices.push(base,base+1,base+2,base,base+2,base+3);
        else indices.push(base,base+2,base+1,base,base+3,base+2);
      }
      const data=new VertexData();data.positions=p;data.indices=indices;data.uvs=uv;
      data.normals=[];VertexData.ComputeNormals(p,indices,data.normals);
      const mesh=new Mesh(label,scene);data.applyToMesh(mesh);assign(mesh,material);
    }
  }
  for(const s of [-1,1])platedLoft('long outrigger',s,stations,s<0?m.port:m.red);
  // The command blister and nozzle sit aft of center. Two transverse frames
  // leave the full bow channel open around the paired missile canisters.
  block('load-bearing spine',0,-.75,-13,7.6,4,49,m.dark);
  for(const z of [-25,-7]){
    block('bridge girder',0,-.65,z,32,2.1,3.7,m.gunmetal);
    for(const s of [-1,1]){
      block('upper flange',s*9.4,.55,z,8.7,.38,1.7,m.lip);
      const b=block('gusset',s*8.5,-.9,z+1.1,6.7,1.5,1.25,m.gunmetal);b.rotation.y=s*.28;
      for(const offset of [-2.2,0,2.2])block('bridge flange clamp',s*(9.4+offset),.65,z,.52,.43,2.2,m.dark);
    }
  }
  barrel('reactor housing',0,0,-25,8.8,7.2,22,m.gunmetal);
  for(const z of [-35,-32,-28,-25,-22,-19]){
    barrel('reactor cooling band',0,0,z,8.5,8.5,.62,m.lip);
  }
  barrel('drive shroud',0,-.1,-37.6,7.2,5.2,8.8,m.lip);
  barrel('drive throat',0,-.1,-42.08,4.4,4.4,.28,m.dark);
  barrel('drive aperture',0,-.1,-42.24,3.3,3.3,.16,m.drive);
  block('missile breech casing',0,-.3,-4.6,11,5.4,12.2,m.gunmetal);
  block('breech upper service armor',0,2.53,-2.7,9.6,.8,7.4,m.lip);
  for(const z of [-5.1,-3.3,-1.5])block('segmented breech hatch',0,3.05,z,7,.38,1.4,m.gunmetal);
  for(const s of [-1,1]){
    barrel('missile canister',s*2.2,0,1,3.75,3.75,21,m.gunmetal,12);
    barrel('launch collar',s*2.2,0,10.6,4.15,3.85,1.65,m.gunmetal,12);
    barrel('outer bore ring',s*2.2,0,11.44,3.95,4.15,.24,m.lip,16);
    barrel('recessed barrel',s*2.2,0,11.57,3.3,3.3,.08,m.dark,16);
    barrel('inner bore ring',s*2.2,0,11.63,2.85,2.85,.08,m.gunmetal,16);
    barrel('launcher well',s*2.2,0,11.72,2.35,2.35,.16,m.dark,16);
    for(const z of [-9,-5,-1,3,7])barrel('canister hoop',s*2.2,0,z,3.85,3.85,.36,m.dark,8);
    barrel('exposed feed pipe',s*4.6,-.1,-13,.65,.65,23,m.brass);
    block('launcher feed rail',s*3.7,1.9,-3.1,.72,.85,18.5,m.gunmetal);
    for(const z of [-4,1.8,6.5])block('launcher service panel',s*2.2,1.89,z,2.35,.34,2.3,m.lip);
    for(let i=0;i<11;i++)block('heat exchanger fin',s*5,1.1,-27+i*1.55,1.7,2.7,.63,m.gunmetal);
    block('armored breech shoulder',s*5.35,.25,-3.9,1.7,4.0,9.4,m.dark);
    for(let i=0;i<5;i++)block('ribbed ram housing',s*6.23,.25,-7.7+i*1.8,.48,3.4,.62,m.lip);
    for(const z of [-30,-17,-4])block('outboard pad',s*12.75,-1,z,2.5,2.7,3.5,m.dark);
  }
  platedLoft('armored command blister',1,[[-32,-1.1,1.1,1.1,3.5],[-24,-5.3,5.3,2.1,3.5],
    [-14,-6,6,2.6,3.5],[-5,-4.8,4.8,2.1,3.5],[1,-2,2,1.05,3.5]],m.red);
  block('amber command glazing',0,3.9,1.04,3.7,.54,.34,m.glass);
  for(const material of Object.values(m)){
    const bucket=parts.filter(p=>p.material===material);if(!bucket.length)continue;
    const mesh=Mesh.MergeMeshes(bucket,true,true);mesh.name=name+' '+material.name;mesh.parent=root;
  }
  root.metadata={driveSockets:[[0,-.1,-42.34,2.6]],maneuverBanks:[],brakeSockets:[]};
  return root;
}
