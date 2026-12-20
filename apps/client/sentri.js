import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';

const sceneFinishes=new WeakMap();
function finishes(scene){
  if(sceneFinishes.has(scene))return sceneFinishes.get(scene);
  const materials={};
  for(const [name,hex] of Object.entries({enamel:'#ffffff',rim:'#724b30',frame:'#352a34',glass:'#130f18',aft:'#795548',cowl:'#31232f'})){
    const material=new StandardMaterial('Sentri '+name,scene);
    material.diffuseColor=Color3.FromHexString(hex);
    material.specularColor=new Color3(.14,.12,.14);
    materials[name]=material;
  }
  materials.glass.specularColor=new Color3(.34,.29,.35);
  // The emblem is drawn in wing coordinates so it follows the crescent and mirrors across the spine.
  const tex=new DynamicTexture('Sentri enamel and house crest',{width:1024,height:512},scene,true);
  const c=tex.getContext();
  c.fillStyle='#59344e';c.fillRect(0,0,1024,512);
  for(let i=0;i<14;i++)for(let j=0;j<6;j++){
    const x=i*80+(j%2)*18,y=j*92,tone=(i*13+j*11)%9;
    c.fillStyle='rgb('+(74+tone)+','+(44+tone)+','+(65+tone)+')';
    c.fillRect(x+1,y+1,78,90);
    c.fillStyle='#674158';c.fillRect(x+3,y+3,28,1);
    c.fillStyle='#a27b74';c.fillRect(x+5,y+6,2,2);
  }
  c.fillStyle='#ad7c45';c.fillRect(0,495,1024,4);
  c.save();c.translate(510,265);c.rotate(-.18);c.scale(1.36,1.6);
  c.beginPath();c.moveTo(-112,8);c.bezierCurveTo(-64,-68,31,-95,130,-32);
  c.bezierCurveTo(90,-46,64,-42,38,-33);c.bezierCurveTo(-3,-45,-55,-23,-112,8);c.fill();
  c.beginPath();c.ellipse(-7,0,39,30,-.18,.35,Math.PI*1.88);c.lineWidth=10;c.strokeStyle='#ad7c45';c.stroke();
  c.beginPath();c.ellipse(-6,0,15,14,0,0,Math.PI*2);c.fill();
  c.beginPath();c.moveTo(30,15);c.quadraticCurveTo(72,-4,119,-11);c.quadraticCurveTo(66,15,14,56);c.closePath();c.fill();c.restore();
  c.fillStyle='#9b7143';c.beginPath();c.moveTo(55,45);c.bezierCurveTo(112,85,168,210,240,246);c.bezierCurveTo(167,234,135,190,110,158);c.lineTo(134,212);c.quadraticCurveTo(71,160,55,45);c.fill();
  tex.update(false);materials.enamel.diffuseTexture=tex;materials.enamel.backFaceCulling=false;materials.enamel.twoSidedLighting=true;
  sceneFinishes.set(scene,materials);return materials;
}

// Span stations run along two shells of a single bowed airframe, leaving the forward arc open.
export function createSentri(scene,name){
  const root=new TransformNode(name,scene),m=finishes(scene);
  function fit(mesh,finish){
    mesh.material=finish;mesh.parent=root;mesh.isPickable=false;return mesh;
  }
  function ellipsoid(label,p,d,material,segments=16){
    const mesh=fit(MeshBuilder.CreateSphere(label,{segments,diameter:1},scene),material);
    mesh.position.set(...p);mesh.scaling.set(...d);return mesh;
  }
  function tube(label,a,b,r1,r2,material){
    const v=Vector3.FromArray(b).subtract(Vector3.FromArray(a));
    const mesh=fit(MeshBuilder.CreateCylinder(label,{height:v.length(),diameterTop:r2*2,diameterBottom:r1*2,tessellation:10},scene),material);
    mesh.position=Vector3.FromArray(a).add(v.scale(.5));
    mesh.rotationQuaternion=Quaternion.FromUnitVectorsToRef(Vector3.Up(),v.normalize(),new Quaternion());return mesh;
  }
  function skinPoint(side,t,v,upper=true){
    const theta=t*1.53;
    const x=side*Math.sin(theta)*(10.5-v*.56*Math.cos(theta));
    const z=5.4-Math.cos(theta)*(10.8-v*4.35+(1-v)*1.65*Math.sin(Math.PI*t));
    const y=-.36*t*t+(upper?1:-1)*Math.cos(theta)*(.10+.48*Math.sin(Math.PI*v));
    return [x,y,z];
  }
  for(const side of [-1,1]){
    const p=[],uv=[],ix=[],steps=32,across=8,n=(steps+1)*(across+1);
    for(const upper of [true,false])for(let i=0;i<=steps;i++)for(let j=0;j<=across;j++){
      p.push(...skinPoint(side,i/steps,j/across,upper));uv.push(i/steps,j/across);
    }
    function quad(a,b,c,d,flip){ix.push(...(flip?[a,c,b,a,d,c]:[a,b,c,a,c,d]));}
    for(let i=0;i<steps;i++)for(let j=0;j<across;j++){
      const a=i*(across+1)+j,b=a+across+1;
      quad(a,b,b+1,a+1,side<0);quad(a+n,b+n,b+1+n,a+1+n,side>0);
    }
    for(let i=0;i<steps;i++)for(const j of [0,across]){
      const a=i*(across+1)+j,b=a+across+1;quad(a,a+n,b+n,b,(side>0)===(j===0));
    }
    const data=new VertexData();data.positions=p;data.indices=ix;data.uvs=uv;data.normals=[];
    VertexData.ComputeNormals(p,ix,data.normals);const mesh=fit(new Mesh('crescent wing',scene),m.enamel);data.applyToMesh(mesh);
    const spar=(t)=>{const [x,y,z]=skinPoint(side,t,1);return [x*.99,y-.44*Math.cos(t*1.53),z+.50*Math.cos(t*1.53)];};
    for(let i=1;i<15;i++){
      const a=i/16,b=(i+1)/16;
      tube('inner spar',spar(a),spar(b),.055,.045,m.frame);
      tube('diagonal web',spar(a),skinPoint(side,b,1),.065,.05,i%4===0?m.rim:m.frame);
      tube('vertical web',spar(a),skinPoint(side,a,1),.045,.04,m.frame);
    }
    ellipsoid('recessed drive',[side*.82,-.16,-4.48],[1,.70,2.48],m.frame);
    tube('aft nozzle',[side*.82,-.16,-5.50],[side*.82,-.16,-5.77],.35,.43,m.aft);
    tube('aft aperture',[side*.82,-.16,-5.76],[side*.82,-.16,-5.81],.31,.30,m.frame);
    ellipsoid('brake nozzle',[side*1.15,-.26,-.72],[.50,.44,.50],m.aft);
    const x=side*3.6;
    tube('particle gun housing',[x,-.13,-1.54],[x,-.13,.14],.24,.29,m.frame);
    tube('emitter sleeve',[x,-.13,.14],[x,-.13,.72],.30,.19,m.rim);
    tube('particle bore',[x,-.13,.72],[x,-.13,1.52],.14,.10,m.frame);
  }
  ellipsoid('cabin armored belly',[0,.05,-1.94],[3.7,1.30,6.05],m.frame);
  // Angular glazing rises from a narrow brow into the protective rear hood.
  const cabinSections=[[-4.72,.52,.66],[-4.00,1.39,1.02],[-2.74,1.67,1.22],
    [-1.42,1.62,1.17],[-.59,1.45,1.00],[.26,1.08,.74],[.90,.54,.53],[1.04,.22,.39]];
  for(let i=0;i<cabinSections.length-1;i++){
    const ring=([z,w,h])=>[[-w,.16,z],[-w*.87,h*.67,z],[-w*.48,h,z],[w*.48,h,z],[w*.87,h*.67,z],[w,.16,z]];
    const a=ring(cabinSections[i]),b=ring(cabinSections[i+1]);
    const data=new VertexData();
    data.positions=[];data.indices=[];data.normals=[];
    for(let j=0;j<5;j++){
      const start=data.positions.length/3;
      data.positions.push(...a[j],...b[j],...b[j+1],...a[j+1]);data.indices.push(start,start+2,start+1,start,start+3,start+2);
    }
    VertexData.ComputeNormals(data.positions,data.indices,data.normals);const material=i<3?m.cowl:m.glass;
    material.backFaceCulling=false;material.twoSidedLighting=true;
    data.applyToMesh(fit(new Mesh('cabin segment',scene),material));
    for(const side of [-1,1])tube('gold sill',[side*cabinSections[i][1],.16,cabinSections[i][0]],[side*cabinSections[i+1][1],.16,cabinSections[i+1][0]],.041,.040,m.rim);
  }
  tube('keel socket',[0,-.48,-.85],[0,-.48,1.36],.22,.13,m.frame);
  for(const material of Object.values(m)){
    const group=root.getChildMeshes().filter(mesh=>mesh.material===material);
    if(group.length<2)continue;
    const batch=Mesh.MergeMeshes(group,true,true);batch.name='Sentri '+material.name;fit(batch,material);
  }
  return root;
}
