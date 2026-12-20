import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';

// The ring and the dodecahedral chassis keep the same measured collision profile.
export function createRangeDrone(scene,alloy,signal){
  const root=new TransformNode('training target',scene);
  const shell=MeshBuilder.CreatePolyhedron('jammer chassis',{type:2,size:3},scene);
  shell.material=alloy;shell.parent=root;
  const rim=MeshBuilder.CreateTorus('transponder ring',{diameter:10,thickness:.6,tessellation:48},scene);
  rim.rotation.x=Math.PI/2;rim.material=signal;rim.parent=root;
  const trim=[];
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    const block=MeshBuilder.CreateBox('telemetry coupler',{width:.6,height:.76,depth:.7},scene);
    block.position.set(5*Math.cos(a),5*Math.sin(a),0);block.rotation.z=a;block.material=alloy;trim.push(block);
  }
  const couplers=Mesh.MergeMeshes(trim,true);couplers.name='transponder couplers';couplers.parent=root;
  const eye=MeshBuilder.CreateSphere('telemetry lens',{diameter:1,segments:10},scene);
  eye.position.set(-.4,0,2.8);eye.scaling.z=.5;eye.material=signal;eye.parent=root;
  for(const mesh of root.getChildMeshes())mesh.isPickable=false;
  return root;
}
