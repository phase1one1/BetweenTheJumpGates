import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Curve3} from '@babylonjs/core/Maths/math.path.js';
import {diplomaticBlades,hasPromenade,promenade} from '../../packages/sim/station-structures.mjs';

export function createRegionalArchitecture(scene,parent,materials) {
  const {steel,dark,pale,orange,cyan,blue,stationFinish}=materials;
  const brass=stationFinish('reception brass','#a47c48','alloy');
  const clay=stationFinish('red ceramic armor','#844d3d','ceramic');
  const jade=stationFinish('freehold green','#63714a','ceramic');
  const ice=stationFinish('carved blue laminate','#7fafd0','laminate');
  const groups=new Map();let last;
  function build(culture) {
    const root=new TransformNode(culture+' civil anchorage',scene);
    const components=[];
    function add(mesh,material,x,y,z) {
      mesh.material=material;mesh.position.set(x,y,z);components.push(mesh);return mesh;
    }
    function pillar(x,y,z,r,h,material,sections=12,tip=r) {
      return add(MeshBuilder.CreateCylinder('column',{diameterTop:tip,diameterBottom:r,height:h,tessellation:sections},scene),material,x,y,z);
    }
    function deck(x,y,z,w,h,d,material) {
      return add(MeshBuilder.CreateBox('deck',{width:w,height:h,depth:d},scene),material,x,y,z);
    }
    // Recessed service galleries give the housing a deck scale at berthing range.
    if(culture!=='minbari')for(const side of [-1,1]) for(const y of [-7,0,7]){
      deck(side*17.5,y,0,.65,2.4,63,dark);
      for(let z=-29;z<=29;z+=4)deck(side*17.9,y,z,.18,.72,2.1,pale);
    }
    if(culture==='minbari') {
      pillar(0,-8,0,7,98,ice,6,31);
      pillar(0,45,0,30,32,ice,6,2);
      for(let y=-31;y<=32;y+=7){
        const span=18+(y+31)*.19;
        pillar(0,y,0,span,1.4,pale,6);
        for(let i=0;i<6;i++){
          const a=(i+.5)*Math.PI/3,r=span*.43;
          deck(r*Math.sin(a),y+.45,r*Math.cos(a),span*.28,.55,.6,cyan).rotation.y=a;
        }
      }
      for(const blade of diplomaticBlades()){
        // A swept diamond cross-section catches a different light on each face.
        const rails=[[1,0],[0,1],[-1,0],[0,-1]].map(([radial,tangent])=>blade.map(p=>{
          const c=Math.cos(p.angle),s=Math.sin(p.angle);
          return new Vector3(p.x+c*p.depth*radial-s*p.width*tangent,p.y,p.z+s*p.depth*radial+c*p.width*tangent);
        }));
        const curves=rails.map(rail=>Curve3.CreateCatmullRomSpline(rail,5).getPoints());
        for(let side=0;side<4;side++){
          const rim=[curves[side],curves[(side+1)%4]];
          add(MeshBuilder.CreateRibbon('folded diplomatic gallery',{pathArray:rim,sideOrientation:Mesh.DOUBLESIDE},scene),
            side===1?steel:ice,0,0,0);
          if(side===1 || side===3){
            const seam=MeshBuilder.CreateTube('crystalline edge',{path:curves[side],radius:.45,tessellation:5},scene);
            add(seam,side===1?cyan:pale,0,0,0);
          }
          if(side===0 || side===2){
            const ridge=rim[0].map((p,i)=>Vector3.Lerp(p,rim[1][i],.58));
            add(MeshBuilder.CreateTube('gallery mullion',{path:ridge,radius:.4,tessellation:5},scene),pale,0,0,0);
            for(let j=5;j<rim[0].length-4;j++){
              for(const [start,end] of [[.12,.42],[.69,.88]]){
                const a=Vector3.Lerp(rim[0][j],rim[1][j],start),b=Vector3.Lerp(rim[0][j],rim[1][j],end);
                add(MeshBuilder.CreateTube('gallery windows',{path:[a,b],radius:.3,tessellation:4},scene),cyan,0,0,0);
              }
            }
          }
        }
        const atrium=blade[2];
        const bridgePath=[new Vector3(0,-8,0),new Vector3(atrium.x*.52,-7,atrium.z*.52),new Vector3(atrium.x,atrium.y,atrium.z)];
        add(MeshBuilder.CreateTube('enclosed arrival bridge',{path:bridgePath,radius:2.1,tessellation:6},scene),ice,0,0,0);
        for(const offset of [-.9,.9])add(MeshBuilder.CreateTube('bridge light rail',{
          path:bridgePath.map(p=>p.add(new Vector3(-Math.sin(atrium.angle)*offset,1.8,Math.cos(atrium.angle)*offset))),
          radius:.18,tessellation:4},scene),cyan,0,0,0);
      }
    } else if(culture==='centauri') {
      for(const x of [-35,0,35]){
        pillar(x,26,0,x===0?23:16,x===0?69:52,brass,8,9);
        pillar(x,54,0,17,25,pale,8,2);
        for(let i=0;i<4;i++)deck(x,i*9+8,0,23,1,22,orange);
      }
      deck(0,-8,5,110,14,31,brass);
    } else if(culture==='narn' || culture==='drazi') {
      const finish=culture==='narn'?clay:jade;
      for(const x of [-1,1])for(let i=0;i<4;i++){
        const plate=deck(x*(21+i*7),-i*2,22-i*13,26,9,38,finish);
        plate.rotation.y=x*(culture==='narn'?.34:.75);
        deck(x*(32+i*6),5-i*2,24-i*13,4,2,16,orange);
      }
      pillar(0,20,3,12,45,dark,4,8);
    } else if(culture==='league' || culture==='frontier') {
      for(const x of [-39,0,39]) {
        const dome=add(MeshBuilder.CreateSphere('transit dome',{diameter:42,segments:12},scene),steel,x,6,0);
        dome.scaling.y=.48;deck(x,-4,0,44,3,44,cyan);
      }
    } else {
      for(const x of [-32,32])for(const z of [-28,0,28]){
        deck(x,10,z,22,18,22,steel);
        for(const end of [-1,1]){
          deck(x,10,z+11.1*end,19,8,.5,dark);
          for(const row of [-1,1])for(let bay=-2;bay<=2;bay++)
            deck(x+bay*3.35,10+row*1.8,z+11.45*end,2.2,.7,.2,pale);
        }
        for(let bay=-2;bay<=2;bay++)deck(x+bay*4,19.25,z,2.6,.6,16,dark);
      }
    }
    let rotor;
    if(hasPromenade(culture)){
      const {radius,thickness,depth,z,segments}=promenade;
      deck(0,0,z/2,12,12,z,dark);
      deck(0,0,z,2*radius,3,4,steel);deck(0,0,z,3,2*radius,4,steel);
      const start=components.length;
      const sectorLength=2*radius*Math.tan(Math.PI/segments);
      for(let i=0;i<segments;i++){
        const a=i*2*Math.PI/segments,c=Math.cos(a),s=Math.sin(a),x=radius*c,y=radius*s;
        const shell=deck(x,y,z,thickness,sectorLength+.2,depth,i%8<2?steel:pale);shell.rotation.z=a;
        const glass=deck(x,y,z+depth/2+.12,thickness*.45,sectorLength*.86,.3,dark);glass.rotation.z=a;
        for(let n=-1;n<=1;n++){
          const t=n*sectorLength*.24;
          const lamp=deck(x-t*s,y+t*c,z+depth/2+.34,.8,sectorLength*.17,.18,i%8<2?orange:cyan);
          lamp.rotation.z=a;
        }
      }
      rotor=new TransformNode(culture+' rotating promenade',scene);
      batchByMaterial(components.splice(start),rotor);
      rotor.parent=root;
    }
    batchByMaterial(components,root);
    root.parent=parent;return {root,rotor};
  }
  function show(culture,visible){
    const key=visible?culture:null;
    if(key===last)return;
    if(last)groups.get(last)?.root.setEnabled(false);
    if(key){if(!groups.has(key))groups.set(key,build(key));groups.get(key).root.setEnabled(true);}
    last=key;
  }
  return {show,animate(seconds){
    const rotor=groups.get(last)?.rotor;
    if(rotor)rotor.rotation.z=seconds*.075;
  }};
}

function batchByMaterial(meshes,parent){
  const byMaterial=new Map();
  for(const mesh of meshes){
    if(!byMaterial.has(mesh.material))byMaterial.set(mesh.material,[]);
    byMaterial.get(mesh.material).push(mesh);
  }
  for(const [material,parts] of byMaterial){
    const batch=Mesh.MergeMeshes(parts,true,true);
    batch.name=material.name;batch.parent=parent;batch.isPickable=false;
  }
}
