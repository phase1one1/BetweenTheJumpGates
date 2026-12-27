import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {fleetMaterial} from './fleet-paint.js';
import {octurionWingSections,octurionRailSections,octurionTurrets} from '../../packages/sim/octurion.mjs';

const finishes=new WeakMap();
function imperialFinishes(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const paint=new DynamicTexture('Octurion imperial armor panels',512,scene,true),ctx=paint.getContext();
  ctx.fillStyle='#492b4a';ctx.fillRect(0,0,512,512);
  for(let row=0;row<8;row++)for(let col=-1;col<4;col++){
    const x=128*col+64*(row%2),y=row*64,tone=(row*37+col*13+32)%17;
    ctx.fillStyle='rgb('+(90+tone)+','+(48+tone)+','+(90+tone)+')';
    ctx.fillRect(x+1,y+1,125,61);
    ctx.fillStyle='rgba(220,158,191,.18)';ctx.fillRect(x+3,y+2,120,1);
    if((row+col)%3===0){
      ctx.fillStyle='#553354';ctx.fillRect(x+10,y+41,29,11);
      for(let i=0;i<5;i++){ctx.fillStyle='#9a7085';ctx.fillRect(x+13+i*5,y+44,1,5);}
    }
  }
  paint.wrapU=paint.wrapV=Texture.WRAP_ADDRESSMODE;
  paint.update(false);
  const armor=new StandardMaterial('Octurion plum plating',scene);
  armor.diffuseTexture=paint;armor.specularColor=Color3.FromHexString('#3b2936');
  const trim=new StandardMaterial('Octurion brushed bronze',scene);
  trim.diffuseColor=Color3.FromHexString('#81512b');trim.specularColor=Color3.FromHexString('#32241a');
  const materials={armor,trim};finishes.set(scene,materials);return materials;
}

// The original geometry is modeled in tactical metres, bow toward +Z.
export function createOcturion(scene,name){
  const root=new TransformNode(name,scene), batches=new Map();
  function finish(mesh,role){
    const material=imperialFinishes(scene)[role]??fleetMaterial(scene,'centauri',role);
    mesh.material=material;
    if(!batches.has(material))batches.set(material,[]);
    batches.get(material).push(mesh);
    return mesh;
  }
  // Faceted deck, bevel, side and ventral panels share longitudinal UV coordinates.
  // Rows specify station, left/right edge, deck elevation and keel elevation.
  function shell(label,rows,role,side=1,crosswise=false){
    const pos=[],ix=[],uv=[],normals=[];
    const ring=rows.map(([at,left,right,deck,keel])=>{
      const inset=(right-left)*.12, bevel=(deck-keel)*.28;
      return [[left+inset,deck],[right-inset,deck],[right,deck-bevel],[right,keel+bevel],
        [right-inset,keel],[left+inset,keel],[left,keel+bevel],[left,deck-bevel]]
        .map(([w,y])=>crosswise?[side*at,y,w]:[side*w,y,at]);
    });
    function face(points){
      const start=pos.length/3;
      for(const [x,y,z] of points){pos.push(x,y,z);uv.push((x+y*.4)/40,z/40);}
      for(let i=1;i<points.length-1;i++)ix.push(start,start+i,start+i+1);
    }
    face(ring[0]);face([...ring.at(-1)].reverse());
    for(let i=1;i<ring.length;i++)for(let k=0;k<8;k++){
      const j=(k+1)%8;face([ring[i-1][k],ring[i][k],ring[i][j],ring[i-1][j]]);
    }
    if((side<0)===crosswise)ix.reverse();
    const data=new VertexData(); data.positions=pos;data.indices=ix;data.uvs=uv;
    VertexData.ComputeNormals(pos,ix,normals);data.normals=normals;
    const mesh=new Mesh(label,scene);data.applyToMesh(mesh);return finish(mesh,role);
  }
  function box(label,x,y,z,w,h,d,role){
    const mesh=MeshBuilder.CreateBox(label,{width:w,height:h,depth:d},scene);
    mesh.position.set(x,y,z);return finish(mesh,role);
  }
  function cylinder(label,x,y,z,front,back,length,role,longitudinal=false){
    const mesh=MeshBuilder.CreateCylinder(label,{height:length,diameterTop:front,diameterBottom:back,tessellation:12},scene);
    mesh.position.set(x,y,z);if(longitudinal)mesh.rotation.x=Math.PI/2;return finish(mesh,role);
  }
  function stripe(label,points,radius,role){
    return finish(MeshBuilder.CreateTube(label,{path:points.map(p=>Vector3.FromArray(p)),radius,tessellation:6},scene),role);
  }
  const keelSections=[[-124,-16,16,6,-9],[-97,-32,32,8,-15],[-45,-35,35,9,-16],[12,-26,26,7,-12],[68,-14,14,5,-7],[86,-10,10,2,-3]];
  shell('armored central keel',keelSections,'structure');
  shell('imperial dorsal spine',[[-118,-14,14,12,-6],[-87,-19,19,16,-5],[-52,-17,17,15,-4],
    [16,-13,13,12,-3],[62,-10,10,9,-3],[79,-8,8,6,-2]],'armor');
  shell('raised silver command crest',[[-120,-8,8,21,11],[-92,-10,10,24,13],
    [-76,-8,8,25,14],[-52,-5,5,17,13],[-42,-2,2,15.7,14]],'machined');
  shell('forward crest brow',[[60,-10,10,8,-4],[72,-9,9,7,-4],[82,-9,9,4,-3]],'trim');
  for(const side of [-1,1]){
    const s=side;
    shell('gunwale keel',octurionRailSections,'structure',s);
    shell('paneled silver lance',octurionRailSections.map(([z,a,b,h,k])=>[z,a+.2,b-.2,h+.75,(h+k)*.5]),'machined',s);
    // Curved wing panels surround the gun deck at the stern. Fit gold rims to
    // both the leading edge and the cut-back trailing edge, leaving a plum center.
    shell('swept wing surround',octurionWingSections,'trim',s,true);
    shell('imperial wing armor',octurionWingSections.map(([x,a,b,h,k])=>[x,a+Math.min(1.75,(b-a)*.12),
      b-Math.min(1.75,(b-a)*.12),h+.48,k-.35]),'armor',s,true);// proud of the rim below as well
    for(const edge of [1,2]){
      stripe('perimeter inlay',octurionWingSections.map(row=>[s*row[0],row[3]-.2,row[edge]]),.28,'trim');
    }
    const crest=Array.from({length:33},(_,i)=>{
      const a=i*2*Math.PI/32;return [s*(63+4.2*Math.cos(a)),4.55,-52+7*Math.sin(a)];
    });
    stripe('gilded wing roundel',crest,.74,'trim');
    cylinder('imperial roundel center',s*63,4.64,-52,3.9,3.9,.32,'trim');
    stripe('crown flourish',[[s*59,4.7,-40],[s*62,4.7,-37],[s*67,4.7,-39]],.8,'trim');
    // Terraced plating and recessed lanes read at broadside and in close pursuit.
    for(let i=0;i<13;i++){
      const z=-102+i*11;
      box('inboard service seam',s*17,8.2,z,.7,.8,6,'structure');
      box('keel windows',s*30,-5,z,1,.55,2.6,'light');
    }
    for(const z of [-106,-59,-11,42,69]){
      const y=z<0?9.9:z<60?8:6.4;
      for(let i=0;i<3;i++)box('battery maintenance hatch',s*(21+i*2),y,z,1.65,.5,5,'structure');
    }
    for(const z of [-90,-82,-74]){
      box('flag bridge armor step',s*12.7,16.05,z,3.6,1,4.8,'structure');
      box('flag bridge viewport',s*12.7,16.62,z,2.6,.15,1,'light');
    }
    for(const [x,y,z] of octurionTurrets){
      cylinder('turret mounting race',s*x,y-2.2,z,9,10.6,2.3,'structure');
      cylinder('gold battery cupola',s*x,y-.1,z,5.8,9.2,3.6,'trim');
      cylinder('gun mantlet',s*x,y,z+3.4,2.9,3.8,3.2,'structure',true);
      cylinder('battle laser tube',s*x,y,z+6.5,1.6,2.4,4.8,'machined',true);
      cylinder('hot bore',s*x,y,z+9,1.12,1.6,.36,'glow',true);
    }
    shell('stern pennon',[[-135,29,32,21,17],[-129,29,33,19,12],
      [-115,29,33,9,2],[-106,30,32,6,2]],'trim',s);
    for(const x of [11,25]){
      cylinder('drive collar',s*x,-2,-117,10,12,12,'structure',true);
      cylinder('drive bore bezel',s*x,-2,-123,9.8,10.8,1.8,'machined',true);
      cylinder('drive glow',s*x,-2,-124,8,8,.5,'glow',true);
    }
    for(const z of [-93,-81,-69,-57])
      box('ventral heat grille',s*12,-16.1,z,8,.9,7,'structure');
  }
  // The belly, which a pilot who sails under her sees: plates in courses with the dark keel in the seams, a gilded line along each edge, hatches
  // and rows of windows. The windows are the lit material of the hull, so they go dead when she sails dark.
  const along=(sections,z,k)=>{let i=1;while(i<sections.length-1&&sections[i][0]<z)i++;const a=sections[i-1],b=sections[i];return a[k]+(b[k]-a[k])*Math.max(0,Math.min(1,(z-a[0])/(b[0]-a[0])));};
  const belly=z=>along(keelSections,z,4),flat=z=>along(keelSections,z,2)*.76,rail=(z,k)=>along(octurionRailSections,z,k);
  const courses=[-119,-104,-96.5,-52,-45.5,-31,-17,-2,11.5,27,42,56,67.5];
  for(let i=1;i<courses.length;i++)for(const s of [-1,1]){
    const z0=courses[i-1]+.45,z1=courses[i]-.45,split=i%2?.5:.62;
    if(z0<-96&&z1>-97||z1-z0>40)continue;// the grilles stand here
    for(const [from,to] of [[.035,split-.02],[split+.02,.97]])
      shell('ventral plate',[z0,z1].map(z=>[z,flat(z)*from,flat(z)*to,belly(z)+.4,belly(z)-.55]),'armor',s);
  }
  for(const s of [-1,1]){
    stripe('ventral gilding',keelSections.slice(0,-1).map(([z])=>[s*flat(z)*1.01,belly(z)-.1,z]),.55,'trim');
    for(const z of [-94,-85,-76,-67,-58])box('ventral rib',s*21.5,belly(z)-.3,z,7,1.1,1.4,'trim');
    for(let i=0;i<17;i++){const z=-41+i*5.8;if(i%6!==5)box('ventral windows',s*flat(z)*.8,belly(z)-.65,z,.7,.35,2.4,'light');}
    // The gun rails: plates, hatches and a line of windows along their undersides.
    for(let i=0;i<11;i++){
      const z=-104+i*21;
      shell('rail plate',[z,z+19.6].map(at=>[at,rail(at,1)+2.6,rail(at,2)-2.6,rail(at,4)+.4,rail(at,4)-.4]),'armor',s);
      if(i%3===1)box('rail hatch',s*(rail(z+8,1)+rail(z+8,2))/2,rail(z+8,4)-.6,z+8,5,.7,6,'structure');
      else for(let k=0;k<3;k++)box('rail windows',s*(rail(z+5,2)-4.6),rail(z+5+k*4,4)-.5,z+5+k*4,.6,.3,2,'light');
    }
    // Ribs and hatches under the wings.
    for(const [x,z0,z1] of [[42,-93,9],[56,-86,2],[70,-84,-10],[82,-90,-26]])box('wing rib',s*x,along(octurionWingSections,x,4)-.55,(z0+z1)/2,1,.7,z1-z0,'structure');
    for(const [x,z] of [[49,-72],[49,-20],[63,-60],[63,-24]])box('wing hatch',s*x,along(octurionWingSections,x,4)-.6,z,6,.6,8,'structure');
  }
  // On the centreline: the boat bay with its doors shut, and a round lock ahead of it.
  box('boat bay frame',0,belly(-24)-.5,-24,15,1.3,24,'trim');
  for(const s of [-1,1])box('boat bay door',s*3.35,belly(-24)-.9,-24,6.3,1.1,21.5,'structure');
  cylinder('ventral lock rim',0,belly(18)-.5,18,8.5,8.5,1.3,'trim');cylinder('ventral lock',0,belly(18)-.8,18,6.4,6.4,1.3,'machined');
  for(const [mat,meshes] of batches){
    const mesh=Mesh.MergeMeshes(meshes,true,true);mesh.name=name+' '+mat.name;mesh.parent=root;mesh.isPickable=false;
  }
  root.metadata={driveSockets:[-25,-11,11,25].map(x=>[x,-2,-124.5,4]),maneuverBanks:[],brakeSockets:[]};
  return root;
}
