import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {finishTexture} from './surface-finishes.js';
import {kiloGroundFrame,kiloLayout} from '../../packages/sim/kilo-site.mjs';

function apronPaint(scene,material){
  const ink=finishTexture(scene,'Kilo landing apron stencil',1024,1024);
  const paint=material('painted landing circle','#91938a','#11120e','#080909');
  paint.diffuseTexture=ink;
  const draw=(title,subtitle)=>{
  const c=ink.getContext();c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,1024,1024);c.translate(512,512);
  c.fillStyle='#323d43';c.fillRect(-512,-512,1024,1024);
  for(let row=0;row<16;row++)for(let col=0;col<8;col++){
    const x=col*148-565+(row%2)*53,y=row*64-512;
    const tint=52+(col*7+row*11)%14;c.fillStyle='rgb('+tint+','+(tint+10)+','+(tint+13)+')';
    c.fillRect(x+1,y+1,145,61);c.fillStyle='#737973';c.fillRect(x+2,y+2,141,1);
    c.fillStyle='#323a3c';for(const dx of [8,136])for(const dy of [7,55])c.fillRect(x+dx,y+dy,3,3);
  }
  c.strokeStyle='#b69a61';c.lineWidth=3;c.strokeRect(-160,-211,320,422);
  c.fillStyle='#293136';
  for(const side of [-1,1])for(let i=0;i<15;i++)c.fillRect(side*402-9,-111+i*14,18,7);
  c.strokeStyle='#edc575';c.lineWidth=7;
  c.setLineDash([37,12]);c.beginPath();c.arc(0,0,350,0,Math.PI*2);c.stroke();
  c.setLineDash([]);c.lineWidth=4;c.strokeStyle='#d6d7c8';
  for(let i=0;i<4;i++){
    c.save();c.rotate(i*Math.PI/2);
    c.beginPath();c.moveTo(-74,-286);c.lineTo(-130,-286);c.lineTo(-130,-241);c.stroke();
    c.beginPath();c.moveTo(74,-286);c.lineTo(130,-286);c.lineTo(130,-241);c.stroke();
    c.restore();
  }
  c.textAlign='center';c.fillStyle='#f3e6c9';
  let size=109;c.font='bold '+size+'px sans-serif';
  while(size>40 && c.measureText(title).width>300){size-=6;c.font='bold '+size+'px sans-serif';}
  c.fillText(title,0,30);
  c.font='bold 28px monospace';c.fillText(subtitle,0,82);
  c.fillStyle='#eab359';
  for(let i=0;i<3;i++)c.fillRect(-67+i*56,-151,25,31);
  // The upper face is a rotated disc; its vertical UV already faces the approach lane.
  ink.update(false);
  };
  draw('KILO','EPSILON III');
  let label='KILO|EPSILON III';
  paint.relabel=(title,subtitle)=>{
    if(label===title+'|'+subtitle)return;
    label=title+'|'+subtitle;draw(title,subtitle);
  };
  return paint;
}

function siteFootprint(scene,material) {
  const size=512,span=131,texture=finishTexture(scene,'Kilo ground disturbance',size,size);
  const c=texture.getContext(),unit=size/span;
  c.clearRect(0,0,size,size);c.translate(size/2,size/2);c.scale(unit,-unit);
  function dust(x,z,rx,rz,color){
    c.save();c.translate(x,z);c.scale(rx,rz);
    const fade=c.createRadialGradient(0,0,.15,0,0,1);
    fade.addColorStop(0,color);fade.addColorStop(1,'rgba(37,29,25,0)');
    c.fillStyle=fade;c.fillRect(-1,-1,2,2);c.restore();
  }
  const {pad,modules,tower,dish}=kiloLayout;
  dust(pad.x,pad.z,42,42,'rgba(32,28,25,.78)');
  for(const hab of modules)dust(hab.x,hab.z,13,16,'rgba(32,26,23,.90)');
  for(const site of [tower,dish])dust(site.x,site.z,16,14,'rgba(34,28,23,.87)');
  texture.hasAlpha=true;texture.update();
  const finish=material('compressed soil and contact shade','#ffffff','#000000','#000000');
  finish.diffuseTexture=texture;finish.useAlphaFromDiffuseTexture=true;finish.disableLighting=true;
  finish.emissiveColor.set(1,1,1);finish.emissiveTexture=texture;
  return finish;
}

// Each reflector sector follows the same parabola. Small gaps let the back truss show
// through the rim; the feed sits on three legs above the reflecting surface.
function reflector(scene,radius,finish){
  const positions=[],indices=[],normals=[],colors=[];
  const sectors=24,rings=4;
  for(let sector=0;sector<sectors;sector++)for(let ring=0;ring<rings;ring++){
    const index=positions.length/3,shade=.77+((sector*7+ring*3)%9)*.024;
    for(const [r,a] of [[ring,.012],[ring, .988],[ring+1,.988],[ring+1,.012]]){
      const distance=1.65+(radius-1.65)*(r/rings);
      const theta=(sector+a)*2*Math.PI/sectors;
      positions.push(distance*Math.cos(theta),4.3*(distance/radius)**2,distance*Math.sin(theta));
      colors.push(shade,shade*.995,shade*.975,1);
    }
    indices.push(index,index+2,index+1,index,index+3,index+2);
  }
  const data=new VertexData();
  VertexData.ComputeNormals(positions,indices,normals);
  Object.assign(data,{positions,indices,normals,colors});
  const mesh=new Mesh('segmented parabolic reflector',scene);data.applyToMesh(mesh);mesh.material=finish;
  return mesh;
}

export function createKiloStation(scene,material,stationFinish){
  const root=new TransformNode('Weather Station Kilo',scene);
  const azimuth=new TransformNode('Kilo antenna turntable',scene);
  const bowl=new TransformNode('Kilo receiver elevation yoke',scene);
  const wind=new TransformNode('Kilo wind vane',scene);
  const steel=stationFinish('Kilo pressure hull','#c7c2ac','alloy');
  const base=stationFinish('Kilo landing deck','#5c6670');
  const blue=stationFinish('Kilo survey blue','#326079','laminate');
  const stripe=material('Kilo safety orange','#af5831','#1b0b03','#171211');
  const glass=material('Kilo occupied windows','#829b9c','#9d8054');
  const truss=material('Kilo exposed truss','#68727b','#141a1c');
  const dark=material('Kilo recessed metal','#303c45','#12191b');
  const lamp=material('Kilo approach lamps','#a5e6ce','#6cf2d3');
  const beacon=material('Kilo aviation lamp','#ff6d44','#f65f37');
  const silver=material('Kilo reflector panels','#a4aaa6','#262a29','#171918');
  silver.backFaceCulling=false;silver.twoSidedLighting=true;
  const groups=new Map();
  function part(mesh,finish,parent=root){
    mesh.material=finish;mesh.isPickable=false;
    // Assemble at local identity; the merged batch is attached to its pivot below.
    if(!groups.has(parent))groups.set(parent,new Map());
    const batches=groups.get(parent);if(!batches.has(finish))batches.set(finish,[]);
    batches.get(finish).push(mesh);return mesh;
  }
  function block(name,x,y,z,w,h,d,finish,parent){
    const m=part(MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene),finish,parent);
    m.position.set(x,y,z);return m;
  }
  function drum(name,x,y,z,bottom,top,height,sides,finish,parent,cap=Mesh.CAP_ALL){
    const m=part(MeshBuilder.CreateCylinder(name,{diameterBottom:bottom,diameterTop:top,height,tessellation:sides,cap},scene),finish,parent);
    m.position.set(x,y,z);return m;
  }
  function strut(name,a,b,width,finish,parent){
    const from=Vector3.FromArray(a),to=Vector3.FromArray(b),line=to.subtract(from);
    const m=block(name,...from.add(to).scale(.5).asArray(),width,width,line.length(),finish,parent);
    m.rotationQuaternion=Quaternion.FromLookDirectionLH(line.normalize(),Math.abs(line.y)>.995?Vector3.Right():Vector3.Up());
  }

  const {pad,modules,dish,tower}=kiloLayout;
  const soil=part(MeshBuilder.CreateGround('site grading',{width:131,height:131},scene),siteFootprint(scene,material));
  soil.position.y=.25;
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,x=pad.x+25*Math.cos(a),z=pad.z+25*Math.sin(a);
    drum('pile foot',x,.1,z,6.7,5.5,2.5,8,dark);
    drum('landing deck support',x,3.1,z,4.4,3.3,6.5,8,steel);
  }
  // Joined bands share vertices at their edges. Only the painted deck has an
  // upward-facing cap, so it remains the visible surface at any distance.
  const baseDiameter=2*pad.radius-3,deckDiameter=2*pad.radius,stripeDepth=.84;
  const shoulderDiameter=deckDiameter-3*stripeDepth/2.7;
  drum('chamfered landing apron',pad.x,pad.deck-(2.7+stripeDepth)/2,pad.z,
    baseDiameter,shoulderDiameter,2.7-stripeDepth,8,base,root,Mesh.CAP_START);
  drum('apron edge stripe',pad.x,pad.deck-stripeDepth/2,pad.z,
    shoulderDiameter,deckDiameter,stripeDepth,8,stripe,root,Mesh.NO_CAP);
  const apronFinish=apronPaint(scene,material);
  const marks=part(MeshBuilder.CreateDisc('painted apron',{radius:pad.radius,tessellation:8},scene),apronFinish);
  marks.rotation.x=Math.PI/2;marks.position.set(pad.x,pad.deck,pad.z);
  for(let i=0;i<16;i++){
    const a=(i+.5)*Math.PI/8,r=29.7;
    const m=block('inset approach marker',pad.x+r*Math.cos(a),pad.deck+.17,pad.z+r*Math.sin(a),.5,.23,2.4,lamp);
    m.rotation.y=-a;
  }
  for(const [i,m] of modules.entries()){
    for(const x of [-4,4])for(const z of [-5.6,5.6])drum('habitat jack',m.x+x,3,m.z+z,2.3,1.7,7.5,8,dark);
    const shell=drum('pressurised crew section',m.x,9,m.z,14.6,14.6,16,8,i===1?stripe:blue);
    shell.rotationQuaternion=Quaternion.RotationAxis(Vector3.Right(),Math.PI/2)
      .multiply(Quaternion.RotationAxis(Vector3.Up(),Math.PI/8));
    for(const end of [-7.1,7.1]){
      const collar=drum('pressure module seam',m.x,9,m.z+end,15,15,.65,8,steel);
      collar.rotationQuaternion=shell.rotationQuaternion.clone();
    }
    for(const side of [-1,1])for(const offset of [-4.6,0,4.6]){
      block('porthole seal',m.x+side*6.77,9,m.z+offset,.34,2.6,3.4,dark);
      block('lit crew porthole',m.x+side*6.98,9.1,m.z+offset,.12,1.6,2.6,glass);
    }
    if(i<2)block('pressure trunk',m.x,8.7,m.z+9.5,7.1,6,4.4,steel);
    if(i!==1){
      block('roof heat exchanger',m.x,15.9,m.z,5.6,1,7.5,dark);
      for(let rib=-3;rib<=3;rib++)block('heat exchanger louvre',m.x,16.48,m.z+rib*.85,5,.22,.32,truss);
    } else {
      const radome=part(MeshBuilder.CreateIcoSphere('local telemetry radome',{radius:3.7,subdivisions:2,flat:true},scene),steel);
      radome.position.set(m.x,15.6,m.z);radome.scaling.y=.78;
    }
  }
  block('apron access gallery',-24,7,5,11,4.6,4.5,steel);
  block('elevated antenna service walk',-27,4.1,-27,4.4,1.1,24,base);
  block('receiver access walkway',-22.6,4.1,-38.5,10,1.1,4.5,base);
  for(const side of [-1,1]){
    block('walkway handrail',-27+side*2,5.9,-27,.17,.2,24,stripe);
    for(const z of [-36,-30,-24,-18])block('handrail post',-27+side*2,5.1,z,.18,1.7,.18,truss);
  }
  const mx=tower.x,mz=tower.z;
  for(const [sx,sz] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    const foot=[mx+sx*4.2,-1,mz+sz*4.2],top=[mx+sx,40,mz+sz];
    strut('tapered mast chord',foot,top,.66,steel);
    for(let i=0;i<4;i++){
      const half=4.1-.78*i,next=half-.78,y=i*9.5;
      strut('mast lattice',[mx+sx*half,y,mz+sz*half],[mx-sx*next,y+9.5,mz+sz*next],.37,truss);
      strut('mast lattice',[mx+sx*half,y,mz+sz*half],[mx+sx*next,y+9.5,mz-sz*next],.37,truss);
    }
  }
  for(const y of [11,27,39])drum('meteorological instrument ring',mx,y,mz,5,5,.7,8,stripe);
  drum('meteorological vane shaft',mx,41,mz,.7,.44,6,10,steel);
  drum('obstruction lamp',mx,44.3,mz,.82,.82,.8,10,beacon);
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3,x=2.8*Math.cos(a),z=2.8*Math.sin(a);
    strut('anemometer arm',[0,0,0],[x,0,z],.23,truss,wind);
    const cup=part(MeshBuilder.CreateSphere('wind cup',{diameter:1.45,segments:8,slice:.5},scene),stripe,wind);
    cup.position.set(x,0,z);cup.rotation.set(Math.PI/2,-a,0);
  }
  drum('radio foundation',dish.x,2,dish.z,15,12,5,10,base);
  drum('radio bearing pedestal',dish.x,7.8,dish.z,9,6.1,8,10,steel);
  drum('azimuth rail',dish.x,12.2,dish.z,10,10,1.3,20,stripe);
  for(const sign of [-1,1]){
    strut('antenna yoke',[sign*2,11.8,0],[sign*7,20,0],1.9,steel,azimuth);
    const bearing=drum('elevation bearing',sign*6.8,20,0,4,4,2,16,dark,azimuth);
    bearing.rotation.z=Math.PI/2;
  }
  part(reflector(scene,dish.radius,silver),silver,bowl);
  const rim=part(MeshBuilder.CreateTorus('reflector rim',{diameter:2*dish.radius,thickness:.4,tessellation:48},scene),steel,bowl);rim.position.y=4.28;
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,x=Math.cos(a),z=Math.sin(a);
    strut('reflector back rib',[2*x,-.8,2*z],[9*x,.9,9*z],.42,truss,bowl);
    strut('reflector back rib',[9*x,.9,9*z],[15*x,4.15,15*z],.38,truss,bowl);
    if(i%4===0)strut('receiver feed tripod',[13*x,3.5,13*z],[0,9.7,0],.5,dark,bowl);
  }
  drum('receiver feed horn',0,9.3,0,2.1,1,2.8,12,stripe,bowl);
  const probe=new TransformNode('Kilo tracked atmospheric sonde',scene);probe.parent=root;
  drum('sonde instrument capsule',0,0,0,2.4,2.4,3.2,10,steel,probe);
  block('sonde solar crossbar',0,0,0,9,.22,.28,truss,probe);
  for(const side of [-1,1]){
    block('sonde photovoltaic panel',side*3.2,0,0,3.6,.2,3.3,blue,probe);
    for(const z of [-1,0,1])block('sonde cell stripe',side*3.2,.12,z,3.5,.04,.06,steel,probe);
  }
  drum('sonde transmitter',0,-2.6,0,.18,.18,2.2,6,truss,probe);
  drum('sonde transmitter signal',0,-3.8,0,.55,.55,.55,8,lamp,probe);
  for(const [node,batches] of groups)for(const [finish,meshes] of batches){
    const merged=meshes.length===1?meshes[0]:Mesh.MergeMeshes(meshes,true,true);
    merged.name='Kilo '+finish.name;merged.parent=node;merged.isPickable=false;
  }
  azimuth.parent=root;azimuth.position.set(dish.x,0,dish.z);
  bowl.parent=azimuth;bowl.position.y=dish.pivot;bowl.rotation.x=.56;
  wind.parent=root;wind.position.set(mx,42.7,mz);
  root.setEnabled(false);
  return {
    root,
    place(site){
      root.setEnabled(!!site);
      if(site){
        // Epsilon III keeps its own stencil; every other landing site paints its own name.
        if(site.id==='surface')apronFinish.relabel('KILO','EPSILON III');
        else apronFinish.relabel(String(site.name||'').split(' · ')[0].toUpperCase(),'WEATHER STATION');
        const p=kiloGroundFrame(site);
        root.position.set(p.x,p.y,p.z);root.rotation.set(-p.pitch,p.yaw,0);
      }
    },
    frame(seconds){
      if(!root.isEnabled())return;
      // The receiver follows an identifiable instrument, rather than sweeping
      // an empty sky. All points share Kilo's ground frame.
      const phase=seconds*.065;
      probe.position.set(dish.x+66*Math.sin(phase),95+8*Math.sin(phase*.6),dish.z+68+27*Math.cos(phase));
      probe.rotation.y=-phase*.35;
      const dx=probe.position.x-dish.x,dy=probe.position.y-dish.pivot,dz=probe.position.z-dish.z;
      azimuth.rotation.y=Math.atan2(dx,dz);
      bowl.rotation.x=Math.atan2(Math.hypot(dx,dz),dy);
      wind.rotation.y=seconds*1.6;
    },
  };
}
