import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {canvasTexture} from './hull-canvas.js';
import {stepped} from './build-queue.js';

const cached=new WeakMap();
// Written as pixel data: a fillRect per pixel took a quarter of a second.
export function tigerBanding(ctx,w,h){
  const img=ctx.createImageData(w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const wave=Math.sin(y*.091+1.2*Math.sin(x*.022)+.5*Math.sin(x*.061));
    const stripe=Math.pow(Math.max(0,wave),5),grain=((x*13+y*37)%19)/19;
    const tone=151-31*stripe+grain*7,i=(y*w+x)*4;
    img.data[i]=tone*.88;img.data[i+1]=tone*.83;img.data[i+2]=tone+29;img.data[i+3]=255;
  }
  ctx.putImageData(img,0,0);
}
function finishes(scene){
  if(cached.has(scene))return cached.get(scene);
  const armor=new StandardMaterial('Nial living ceramic',scene);
  armor.diffuseTexture=canvasTexture(scene,'Nial tiger banding',512,512,tigerBanding,false,false);
  armor.specularColor=new Color3(.28,.29,.36);armor.specularPower=45;
  const glass=new StandardMaterial('Nial obsidian canopy',scene);
  glass.diffuseColor=Color3.FromHexString('#080b16');glass.specularColor=Color3.FromHexString('#555c78');glass.specularPower=85;
  const dark=new StandardMaterial('Nial recessed nozzles',scene);dark.diffuseColor=Color3.FromHexString('#101526');
  const core=new StandardMaterial('Nial fusion throats',scene);core.diffuseColor=Color3.FromHexString('#224539');core.emissiveColor=Color3.FromHexString('#173c29');
  const result={armor,glass,dark,core};cached.set(scene,result);return result;
}

// The three scimitar fins meet at a black pilot sphere. +Z follows the twin
// forward whiskers, while the paired nozzle lobes sit at each aft wingtip.
export const createNial=stepped(function*(scene,name){
  const root=new TransformNode(name,scene),mats=finishes(scene),batches=new Map();
  function add(mesh,material){
    mesh.material=mats[material];mesh.isPickable=false;
    if(!batches.has(material))batches.set(material,[]);
    batches.get(material).push(mesh);return mesh;
  }
  function pod(label,x,y,z,w,h,d,material){
    const mesh=MeshBuilder.CreateSphere(label,{diameter:1,segments:24},scene);
    mesh.position.set(x,y,z);mesh.scaling.set(w,h,d);
    mesh.bakeCurrentTransformIntoVertices();
    if(material==='armor'){const p=mesh.getVerticesData('position'),uv=[];for(let i=0;i<p.length;i+=3)uv.push((p[i]+9)/18,(p[i+2]+8)/18);mesh.setVerticesData('uv',uv);}
    return add(mesh,material);
  }
  function tube(label,path,radius,material){
    return add(MeshBuilder.CreateTube(label,{path:path.map(p=>Vector3.FromArray(p)),radius,tessellation:12},scene),material);
  }
  pod('central pear-shaped keel',0,0,-.3,3.2,3.2,5.1,'armor');
  pod('black spherical pilot cell',0,.15,1.1,2.35,2.35,2.5,'glass');
  for(let i=0;i<12;i++){const a=i*Math.PI/6;pod('scalloped cockpit rim',Math.cos(a)*1.3,Math.sin(a)*1.3+.15,.95,.48,.48,1.25,'armor');}
  yield;
  const angles=[Math.PI/2,Math.PI*7/6,Math.PI*11/6];
  for(const a of angles){
    const radial=(r,t,z)=>[Math.cos(a)*r-Math.sin(a)*t,Math.sin(a)*r+Math.cos(a)*t,z];
    const frames=[[.95,2.3,-3.4],[1.6,1.9,-4.05],[2.4,1.4,-4.65],[3.25,.8,-5],[4.1,-.05,-5.2],[4.8,-.9,-5.25],[5.5,-1.75,-5.5],[6.2,-2.4,-6],[6.8,-2.8,-6.5],[7.35,-3.05,-6.8]];
    const pos=[],uv=[],indices=[];
    for(const [i,[r,front,back]] of frames.entries())for(let j=0;j<=16;j++){
      const t=j*Math.PI*2/16,mid=(front+back)/2,chord=(front-back)/2;
      const z=mid+chord*Math.cos(t),thick=.10+.29*Math.sin(Math.PI*r/9);
      pos.push(...radial(r,thick*Math.sin(t),z));uv.push(r/8,(z+7)/10);
      if(i&&j){const k=i*17+j;indices.push(k-18,k-1,k,k-18,k,k-17);}
    }
    const data=new VertexData();data.positions=pos;data.indices=indices;data.uvs=uv;data.normals=[];
    VertexData.ComputeNormals(pos,indices,data.normals);const fin=new Mesh('cambered radial scimitar',scene);data.applyToMesh(fin);add(fin,'armor');
    yield;
    for(const edge of [1,2]){
      const line=frames.map(([r,f,b])=>radial(r,0,edge===1?f:b));tube('raised organic wing edge',line,.13,'armor');
    }
    yield;
    const rib=pod('long root muscle',...radial(1.65,0,-.5),.85,.85,6,'armor');
    rib.rotation.z=a;
    for(const t of [-.40,.4]){
      const p=radial(7.1,t,-5.05);
      pod('bifurcated wingtip engine',...p,.92,.92,3.2,'armor');
      const q=radial(7.1,t,-6.57);
      pod('deep outlet',...q,.65,.65,.15,'dark');
      pod('fusion throat',...radial(7.1,t,-6.65),.38,.38,.13,'core');
    }
    yield;
    const p=radial(2.25,0,1.5);
    pod('wing root weapon lip',...p,.92,.92,1.55,'armor');
    pod('dark gun well',...radial(2.25,0,2.18),.72,.72,.15,'dark');
    pod('green gun throat',...radial(2.25,0,2.24),.25,.25,.12,'core');
  }
  yield;
  for(const side of [-1,1]){
    tube('long paired nose',[[side*.48,-.28,1.1],[side*.54,-.36,3],[side*.45,-.22,5.5],[side*.32,-.05,8.1]],.19,'armor');
    pod('nose terminus',side*.32,-.05,8.1,.32,.32,.45,'dark');
  }
  for(const [material,parts] of batches){
    yield;
    const mesh=Mesh.MergeMeshes(parts,true,true);mesh.name=name+' '+material;mesh.parent=root;mesh.isPickable=false;
  }
  return root;
});
