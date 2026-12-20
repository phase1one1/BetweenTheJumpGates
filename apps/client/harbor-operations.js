import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';

// Original, cosmetic port machinery. Kept outside the landing route and the
// broad white berth rings so the moving load reads from an ordinary approach.
export function createHarborOperations(scene,parent,{steel,dark,orange,cyan}){
  const root=new TransformNode('New Harbor active cargo transfer',scene);root.parent=parent;
  root.position.z=-23;
  function box(name,size,position,finish,owner=root){
    const m=MeshBuilder.CreateBox(name,{width:size[0],height:size[1],depth:size[2]},scene);
    m.position.set(...position);m.material=finish;m.parent=owner;m.isPickable=false;return m;
  }
  box('outboard cargo crane rail',[34,1.4,2],[64,21,-25],steel);
  box('cargo crane upper chord',[34,.55,1.4],[64,24,-25],steel);
  for(const x of [48,79])box('crane rail transverse support',[1.2,1.2,23],[x,21,-13.5],steel);
  for(let i=0;i<8;i++){
    const brace=box('triangulated crane web',[Math.hypot(4.25,3),.38,.6],[49.125+i*4.25,22.5,-25],dark);
    brace.rotation.z=(i%2?1:-1)*Math.atan2(3,4.25);
  }
  for(const x of [48,79]){
    box('cargo crane tower',[1.5,24,1.8],[x,9,-25],dark);
    box('crane tower marker',[.6,1.2,.3],[x,21,-26],cyan);
  }
  const trolley=new TransformNode('cargo crane traveling trolley',scene);trolley.parent=root;
  box('hoist trolley',[4,1.5,3],[0,0,0],orange,trolley);
  for(const x of [-1.5,-.75,0,.75,1.5]){
    const stripe=box('winch hazard stripe',[.28,1.5,.08],[x,0,-1.55],dark,trolley);stripe.rotation.z=-.3;
  }
  const load=new TransformNode('suspended bonded freight',scene);load.parent=trolley;
  box('sealed cargo module',[5.5,4.5,7],[0,0,0],orange,load);
  for(const z of [-3.55,3.55])for(let i=0;i<10;i++)box('freight corrugation',[.12,4.2,.14],[-2.45+i*.54,0,z],steel,load);
  for(const x of [-2,2])box('cargo retaining bands',[.35,4.7,7.2],[x,0,0],dark,load);
  box('freight module label',[2,1.4,.1],[0,.4,-3.56],steel,load);
  box('cargo spreader',[5.3,.45,5],[0,2.6,0],dark,load);
  for(const x of [-2.1,2.1])for(const z of [-2.2,2.2])box('load lifting clamp',[.28,1,.28],[x,2.25,z],steel,load);
  const cables=[-1.8,1.8].map(x=>box('cargo hoist cable',[.16,1,.16],[x,0,0],dark,trolley));
  return {frame(system,seconds){
    root.setEnabled(system==='new_harbor');
    if(system!=='new_harbor')return;
    const travel=.5-.5*Math.cos(seconds*.11),drop=9+3*Math.sin(seconds*.11+.8);
    trolley.position.set(52+23*travel,20,-25);
    load.position.y=-drop;
    for(const cable of cables){cable.scaling.y=drop-2.25;cable.position.y=-(drop-2.25)/2;}
  }};
}
