import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';

const finishes=new WeakMap();
function materials(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const metals={};
  for(const [id,color] of Object.entries({green:'#123a1c',silver:'#c6c8b8',gun:'#262824',glass:'#09130f',tail:'#5c1e15',bell:'#3a3d3a'})){
    const mat=new StandardMaterial('Frazi '+id,scene);
    mat.diffuseColor=Color3.FromHexString(color);
    mat.specularColor=new Color3(.17,.17,.15);
    metals[id]=mat;
  }
  // Dark field paint has access-panel seams, occasional fasteners and worn edges.
  const field=new DynamicTexture('Frazi field paint',256,scene,true);
  const f=field.getContext();
  for(let row=0;row<8;row++)for(let col=-1;col<7;col++){
    const x=48*col+((row%2)*21),y=row*32,shade=106+(col*31+row*19+37)%32;
    f.fillStyle='rgb('+shade+','+(shade+8)+','+shade+')';f.fillRect(x,y,48,32);
    f.fillStyle='#414a40';f.fillRect(x,y,1.4,32);f.fillRect(x,y,48,1);
    f.fillStyle='#a1a897';f.fillRect(x+3,y+2,18,1);f.fillRect(x+4,y+6,2,1);
  }
  field.update(false);metals.green.diffuseTexture=field;metals.tail.diffuseTexture=field;
  const texture=new DynamicTexture('Frazi saddle plating',512,scene,true);
  const ctx=texture.getContext();
  ctx.fillStyle='#c5c6bb';ctx.fillRect(0,0,512,512);
  // Riveted transverse saddle with a central cable run and ochre unit insignia.
  for(let row=0;row<8;row++)for(let col=0;col<12;col++){
    const x=col*52+(row%2?0:-24),y=row*64;
    const tone=167+((row*17+col*29)%39);
    ctx.fillStyle='rgb('+tone+','+(tone+1)+','+(tone-3)+')';ctx.fillRect(x+1,y+1,50,62);
    ctx.strokeStyle='#737970';ctx.lineWidth=1;ctx.strokeRect(x+1,y+1,50,62);
    ctx.fillStyle='#535852';for(const dx of [4,46])ctx.fillRect(x+dx,y+5,1,2);
  }
  for(let i=0;i<24;i++){
    const x=235+(i%4)*10,y=8+Math.floor(i/4)*83;
    ctx.fillStyle=i%3?'#55594e':'#343d36';ctx.fillRect(x,y,7,74);
    for(let j=2;j<70;j+=9){ctx.fillStyle='#bcbfb2';ctx.fillRect(x+1,y+j,5,2);}
  }
  for(const side of [-1,1]){
    ctx.save();ctx.translate(side<0?100:412,225);ctx.scale(side,1);
    ctx.strokeStyle='#a56416';ctx.lineWidth=10;ctx.beginPath();
    ctx.moveTo(-39,-44);ctx.lineTo(-3,-44);ctx.lineTo(35,3);ctx.lineTo(7,64);ctx.lineTo(-36,37);ctx.stroke();
    ctx.restore();
  }
  texture.update(false);metals.silver.diffuseTexture=texture;
  finishes.set(scene,metals);return metals;
}

// Hull-local +Z points toward the paired gun muzzles. Each molded piece
// is lofted between transverse frames [z, x, y, half width, half height].
export function createFrazi(scene,name){
  const root=new TransformNode(name,scene),paint=materials(scene),parts=[];
  function add(mesh,finish){
    mesh.material=paint[finish];mesh.isPickable=false;parts.push(mesh);return mesh;
  }
  function loft(label,frames,finish){
    const contour=[[-1,0],[-.93,.47],[-.68,.86],[-.32,.985],[0,1],[.32,.985],[.68,.86],[.93,.47],[1,0],[.89,-.70],[.51,-.96],[-.51,-.96],[-.89,-.70]];
    const positions=[],uv=[],indices=[],n=contour.length;
    for(const [i,[z,x,y,w,h]] of frames.entries())for(const [j,[u,v]] of contour.entries()){
      positions.push(x+u*w,y+v*h,z);uv.push(.5+u*.49,(z-frames[0][0])/(frames.at(-1)[0]-frames[0][0]));
      if(!i)continue;
      const a=(i-1)*n+j,b=(i-1)*n+(j+1)%n;
      indices.push(a,b,a+n,b,b+n,a+n);
    }
    for(let j=1;j<n-1;j++){indices.push(0,j+1,j);const a=(frames.length-1)*n;indices.push(a,a+j,a+j+1);}
    const data=new VertexData();data.positions=positions;data.indices=indices;data.uvs=uv;data.normals=[];
    VertexData.ComputeNormals(positions,indices,data.normals);
    const mesh=new Mesh(label,scene);data.applyToMesh(mesh);add(mesh,finish);
  }
  function tube(label,x,y,z0,z1,r0,r1,finish){
    const mesh=MeshBuilder.CreateCylinder(label,{height:z1-z0,diameterTop:r1*2,diameterBottom:r0*2,tessellation:12},scene);
    mesh.rotation.x=Math.PI/2;mesh.position.set(x,y,(z0+z1)/2);add(mesh,finish);
  }
  function rudder(side){
    const outline=[[-7.35,.4],[-7.26,3.32],[-6.45,3.66],[-4.82,1.35],[-4.53,.45]];
    const pos=[],uv=[],ind=[];
    for(const face of [-1,1])for(const [z,y] of outline){
      pos.push(side*(3.55+y*.054)+face*(.28-.047*y),y,z);
      uv.push((z+7.35)/2.82,y/3.66);
    }
    for(let i=1;i<4;i++){ind.push(0,i,i+1,5,6+i,5+i);}
    for(let i=0;i<5;i++){const j=(i+1)%5;ind.push(i,5+i,j,j,5+i,5+j);}
    const data=new VertexData();data.positions=pos;data.uvs=uv;data.indices=ind;data.normals=[];
    VertexData.ComputeNormals(pos,ind,data.normals);const mesh=new Mesh('armored tail rudder',scene);
    data.applyToMesh(mesh);add(mesh,'tail');
  }
  loft('ventral pilot cell',[[-7,0,-.27,2.3,.8],[-4.9,0,-.17,3.9,1.23],[-.2,0,-.18,3.4,1.12],[1.7,0,-.45,2.5,.75]],'glass');
  // Flat facets expose the recessed black keel under the transverse mantle.
  {
    const frame=[[-.96,-.48],[-.83,.57],[-.44,.92],[.44,.92],[.83,.57],[.96,-.48],[.60,-.85],[-.60,-.85]];
    const positions=[],indices=[],uv=[];
    for(const [i,[z,w,h,y]] of [[.65,1.33,1.08,-.38],[2.35,1.09,1.02,-.44],[4.2,.69,.67,-.59]].entries()){
      for(const [j,[x,dy]] of frame.entries()){
        positions.push(x*w,y+dy*h,z+(i===2?dy*.56:0));uv.push((x+1)/2,i/2);
        if(i){const a=(i-1)*8+j,b=(i-1)*8+(j+1)%8;indices.push(a,b,a+8,b,b+8,a+8);}
      }
    }
    for(let j=1;j<7;j++)indices.push(16,16+j,17+j);
    const data=new VertexData();data.positions=positions;data.uvs=uv;data.indices=indices;data.normals=[];
    VertexData.ComputeNormals(positions,indices,data.normals);const keel=new Mesh('chisel prow',scene);
    data.applyToMesh(keel);keel.convertToFlatShadedMesh();add(keel,'glass');
  }
  loft('upper fighting compartment',[[-7.2,0,-.02,3.4,1.02],[-5.1,0,.14,4.65,1.45],[-2.4,0,.18,4.95,1.59],[.25,0,.14,4.78,1.55],[2.6,0,.28,4.25,.65]],'green');
  loft('armored silver saddle',[[-3.65,0,.26,4.83,1.62],[-2.25,0,.27,5.02,1.64],[.3,0,.22,4.91,1.57],[1.35,0,.14,4.71,1.4]],'silver');
  for(const s of [-1,1]){
    loft('outer green lance',[[-6.8,s*3.89,-.13,.54,.79],[-3.5,s*4.31,.04,.8,1.02],[1.45,s*4.25,-.12,.72,.77],[4.4,s*4.12,-.22,.53,.57],[8.85,s*4.02,-.24,.18,.18],[9.5,s*3.98,-.19,.11,.1]],'green');
    loft('exposed breech channel',[[.2,s*3.18,-.18,.75,.55],[1.93,s*3.18,-.17,.59,.58],[3.45,s*3.2,-.14,.47,.51],[4.08,s*3.2,-.15,.32,.31]],'glass');
    tube('particle cannon receiver',s*3.2,.1,1.15,3.7,.48,.36,'gun');
    tube('particle cannon bore',s*3.2,.1,3.63,8,.245,.16,'gun');
    for(const z of [2.1,2.6,3.15,5.7,7.65])tube('gun jacket collar',s*3.2,.1,z,z+.17,.27,.28,'bell');
    tube('gun mouth',s*3.2,.1,7.98,8.03,.123,.123,'glass');
    rudder(s);
    loft('gun cradle cheek',[[.58,s*3.2,.12,.56,.4],[2.8,s*3.2,.1,.49,.4],[3.44,s*3.2,.08,.38,.32]],'glass');
    loft('ventral field rail',[[-3.6,s*2.13,-.96,.42,.28],[1.3,s*2.15,-.9,.42,.27],[2.5,s*1.91,-.64,.30,.23]],'gun');
    loft('tail rudder heel',[[-7.11,s*3.62,.58,.49,.33],[-5.95,s*3.6,.86,.53,.42],[-4.31,s*3.49,.8,.46,.31]],'gun');
    tube('drive housing',s*2.7,0,-7.86,-5.9,.62,.77,'bell');
    tube('exhaust throat',s*2.7,0,-7.89,-7.84,.42,.42,'glass');
    for(const z of [-5.95,-5.5,-5.05])
      loft('aft heat louvre',[[z,s*1.75,1.51,.54,.12],[z+.25,s*1.75,1.54,.54,.15]],'gun');
  }
  for(const material of Object.values(paint)){
    const group=parts.filter(p=>p.material===material);
    const mesh=Mesh.MergeMeshes(group,true,true);
    mesh.parent=root;mesh.name=name+' '+material.name;mesh.isPickable=false;
  }
  return root;
}
