import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';

export function createMinbariFlyer(scene,name='flyer'){
  const root=new TransformNode(name,scene),batches=new Map();
  const stripe=new DynamicTexture(name+' organic stripes',512,scene,true),ctx=stripe.getContext();
  ctx.fillStyle='#8485b5';ctx.fillRect(0,0,512,512);
  for(let i=0,y=-60;y<560;i++,y+=27+(i*17)%29){
    ctx.beginPath();ctx.moveTo(0,y);ctx.bezierCurveTo(150,y+50,330,y-30,512,y+25);
    ctx.lineTo(512,y+36);ctx.bezierCurveTo(330,y-15,150,y+65,0,y+16);ctx.fillStyle='#6c6b9b';ctx.fill();
  }
  stripe.update(false);stripe.wrapU=stripe.wrapV=Texture.WRAP_ADDRESSMODE;
  const materials={};
  for(const [id,hex] of Object.entries({hull:'#d3c2eb',fin:'#779cd0',rib:'#605d91',dark:'#151b39',glass:'#282340',glow:'#b6cdef'})){
    const m=new StandardMaterial(name+' '+id,scene);m.diffuseColor=Color3.FromHexString(hex);m.specularColor=new Color3(.055,.055,.085);
    if(['hull','fin','rib'].includes(id))m.diffuseTexture=stripe;
    if(id==='glow')m.emissiveColor=m.diffuseColor.scale(.5);
    materials[id]=m;
  }
  function part(mesh,role){
    const m=materials[role];mesh.material=m;mesh.isPickable=false;
    if(!batches.has(m))batches.set(m,[]);batches.get(m).push(mesh);return mesh;
  }
  function loft(label,rows,role){
    const pos=[],uv=[],ix=[],faces=24;
    rows.forEach(([z,w,h,x=0,y=0],i)=>{
      for(let k=0;k<=faces;k++){
        const a=k/faces*Math.PI*2;pos.push(x+w*Math.cos(a),y+h*Math.sin(a),z);
        uv.push(k/faces,(z+8)/7);
        if(i&&k){const j=i*(faces+1)+k;ix.push(j-faces-2,j-1,j,j-faces-2,j,j-faces-1);}
      }
    });
    const d=new VertexData();d.positions=pos;d.uvs=uv;d.indices=ix;d.normals=[];VertexData.ComputeNormals(pos,ix,d.normals);
    const m=new Mesh(label,scene);d.applyToMesh(m);return part(m,role);
  }
  function tube(label,points,r,role){
    return part(MeshBuilder.CreateTube(label,{path:points.map(p=>Vector3.FromArray(p)),radius:r,tessellation:10},scene),role);
  }
  function fin(label,side,z){
    // Transverse section shape gives each detached stabilizer a raised sail.
    const rows=[[-2.8,.02,.02],[-2.1,.26,.4],[-1.1,.52,1.1],[0,.58,1.5],[.9,.42,.65],[1.9,.14,.12],[3,.02,.02]]
      .map(([d,w,h])=>[z+d,w,h,side*5.6,.25+h*.38]);
    loft(label,rows,'fin');
    tube('leading vane ridge',[[side*5.6,.3,z+2.5],[side*5.6,.9,z+.8],[side*5.6,2.3,z],[side*5.6,.8,z-1.5]],.1,'rib');
  }
  loft('broad passenger hull',[[-6,.2,.2],[-5,1.8,.8],[-3,2.5,1.1],[0,2.55,1.13],[2,2.1,.8],[4,1.1,.44],[6,.18,.12]],'hull');
  for(const side of [-1,1]){
    tube('outer curved hull rim',[[side*.9,.3,6],[side*1.5,.65,3.2],[side*2,.75,0],[side*2.3,.5,-2.4],[side*1.8,.25,-4.7],[side*.8,.12,-5.5]],.16,'rib');
    loft('extended dorsal prong',[[-5,.3,.25],[-3,.62,.42],[-1,.65,.52],[2,.48,.36],[4,.31,.25],[6.8,.06,.06]].map(([z,w,h])=>[z,w,h,side*.7,.7]),'rib');
    for(const z of [-3.3,3]){
      tube('open outrigger',[ [side*1.8,-.1,z-.7],[side*3.6,-.1,z-.5],[side*5.6,.1,z]],.17,'rib');
      tube('upper outrigger',[ [side*1.6,.55,z-1],[side*3.2,.4,z-.9],[side*5.6,.15,z-.6]],.12,'dark');
      fin('curved stabilizer',side,z);
    }
    for(let i=0;i<7;i++)tube('flank rib',[[side*1,.85,-4+i*.75],[side*1.8,.55,-3.9+i*.75],[side*2.35,.05,-3.5+i*.75]],.13,'rib');
    loft('aft field outlet',[[-5.7,.45,.3],[-5.4,.5,.37],[-4.5,.5,.4]].map(([z,w,h])=>[z,w,h,side*.9,-.12]),'dark');
    loft('field glow',[[-5.72,.32,.2],[-5.7,.32,.2]].map(([z,w,h])=>[z,w,h,side*.9,-.12]),'glow');
  }
  loft('keel emitter',[[5.2,.21,.21],[5.5,.18,.18]].map(([z,w,h])=>[z,w,h,0,-.65]),'dark');
  loft('starboard emitter',[[1.1,.2,.2],[1.7,.18,.18]].map(([z,w,h])=>[z,w,h,1.8,-.6]),'dark');
  loft('smoked flight deck',[[1.4,.65,.14],[2,.72,.17],[2.8,.5,.1],[3.5,.05,.02]].map(([z,w,h])=>[z,w,h,0,.9]),'glass');
  for(const [mat,meshes] of batches){const m=Mesh.MergeMeshes(meshes,true,true);m.material=mat;m.parent=root;}
  root.metadata={driveSockets:[[-.9,-.12,-5.75,.55],[.9,-.12,-5.75,.55]],maneuverBanks:[],brakeSockets:[]};
  return root;
}
