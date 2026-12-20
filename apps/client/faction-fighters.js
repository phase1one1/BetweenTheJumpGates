import {createNial} from './nial.js';
import {createMinbariFlyer} from './minbari-flyer.js';
import {createSentri} from './sentri.js';
import {createFrazi} from './frazi.js';
import {fleetPaint} from './fleet-paint.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';

// Original simplified silhouettes for neutral traffic; local forward is +Z.
export function createFactionFighter(scene,id,name=id) {
  if(id==='flyer')return createMinbariFlyer(scene,name);
  if(id==='nial')return createNial(scene,name);
  if(id==='sentri')return createSentri(scene,name);
  if(id==='frazi')return createFrazi(scene,name);
  const root=new TransformNode(name,scene); root.metadata={ownedMaterials:true};
  function mat(label,hex) {const m=new StandardMaterial(name+' '+label,scene);m.diffuseColor=Color3.FromHexString(hex).scale(.52);m.backFaceCulling=false;m.specularColor=new Color3(.05,.05,.06);return m;}
  const finishes={flyer:['#779894','#365361','#b9ded5'],sky_serpent:['#807c49','#443e36','#dbb564'],nial:['#536880','#263d52','#a0b8b9']}[id];
  if (!finishes) throw new Error('Unknown fighter '+id);
  const armor=mat('armor',finishes[0]), dark=mat('dark',finishes[1]), trim=mat('trim',finishes[2]);
  // Thin two-sided fins need a controlled matte finish under the bright space key.
  const wing=armor.clone(name+' matte wing');wing.disableLighting=true;wing.emissiveColor=Color3.FromHexString(finishes[0]).scale(.65);
  const wingTrim=trim.clone(name+' matte wing trim');wingTrim.disableLighting=true;wingTrim.emissiveColor=Color3.FromHexString(finishes[2]).scale(.65);
  const group={nial:'minbari',flyer:'minbari',sky_serpent:'drazi'}[id];
  if(group){
    armor.diffuseTexture=fleetPaint(scene,group);
    armor.diffuseColor=Color3.White();
    wing.disableLighting=false;wing.twoSidedLighting=true;
    wing.emissiveColor=Color3.Black();
    wing.diffuseColor=Color3.White();
    wing.diffuseTexture=armor.diffuseTexture;
  }

  function sphere(label,pos,scale,material) {const m=MeshBuilder.CreateSphere(name+' '+label,{diameter:1,segments:10},scene);m.position.set(...pos);m.scaling.set(...scale);m.parent=root;m.material=material;m.isPickable=false;return m;}
  function box(label,pos,scale,material) {const m=MeshBuilder.CreateBox(name+' '+label,{width:scale[0],height:scale[1],depth:scale[2]},scene);m.position.set(...pos);m.parent=root;m.material=material;m.isPickable=false;return m;}
  // Give even a thin vane a leading edge and camber so it catches a grazing key light.
  function fin(label,points,angle,material) {
    const mesh=new Mesh(name+' '+label,scene), data=new VertexData();
    const inset=material===trim, base=inset ? .14 : 0, crown=inset ? .12 : .23;
    const n=points.length;
    const center=points.reduce(([a,b],[x,z])=>[a+x/n,b+z/n],[0,0]);
    data.positions=points.flatMap(([x,z])=>[x,base,z]);
    data.positions.push(center[0],base+crown,center[1],center[0],base-crown*.75,center[1]);
    data.uvs=[...points,center,center].flatMap(([x,z])=>[(x+10)/18,(z+8)/16]);
    data.indices=[];
    for(let i=0;i<n;i++){
      const next=(i+1)%n;
      data.indices.push(i,n,next,next,n+1,i);
    }
    data.normals=[];VertexData.ComputeNormals(data.positions,data.indices,data.normals);data.applyToMesh(mesh);
    mesh.rotation.z=angle;mesh.parent=root;mesh.material=material===trim ? wingTrim : wing;mesh.isPickable=false;return mesh;
  }
  if(id==='sky_serpent') {
    // The fighter is an open frame: do not fill the spaces ahead of and behind
    // the transverse pilot cell with a generic delta wing. Meshweaver's plan
    // study is the secondary shape reference (fleet-canon.md).
    box('transverse pilot cell',[0,0,0],[9.5,1.8,3.4],armor);
    sphere('canopy sill',[0,.58,.2],[3.8,1.2,3],trim);
    sphere('smoked fighter canopy',[0,.91,.3],[3.3,.95,2.7],dark);
    for(const z of [-4.1,4.3])box('open frame cross member',[0,0,z],[10.8,.7,.65],dark);
    for(const side of [-1,1]) {
      fin('double pointed side rail',[[side*4,-8],[side*5.8,-4.5],[side*5.8,3.6],[side*4.3,8.4],[side*4.8,3.2],[side*4.8,-3.8]],0,armor);
      fin('outer rail metal edge',[[side*5.8,-4.5],[side*5.8,3.6],[side*5.55,3.5],[side*5.55,-4.3]],0,trim);
      box('rail pulse aperture',[side*4.75,0,5.9],[.42,.5,1.4],dark);
      sphere('aft motor',[side*2.6,0,-3.2],[1.35,1.35,3.8],dark);
      box('forward frame brace',[side*1.85,0,3.1],[.55,.65,2.2],armor);
    }
  }
  return root;
}
