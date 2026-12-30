import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {finishTexture} from './surface-finishes.js';
import {seeded} from './body-strike-layout.js';

// Smoke columns over burning places: soft puffs that climb, spread and lean with the wind, lit red from below. One mesh of camera-facing
// cards for all of them. `sources` are {x, y, z, size} in the parent's frame; a column rises about nine times its size.
const PUFFS=26,CLIMB=.015;
export function puffTexture(scene){
  const texture=finishTexture(scene,'Palace smoke puff',256,256),c=texture.getContext(),random=seeded(12);
  c.clearRect(0,0,256,256);
  for(let i=0;i<46;i++){
    const a=random()*6.283,r=78*Math.sqrt(random()),x=128+r*Math.cos(a),y=128+r*Math.sin(a),wide=14+30*random(),v=Math.round(Math.min(255,70+185*random()*(1.35-y/256)));
    const g=c.createRadialGradient(x,y,0,x,y,wide);g.addColorStop(0,`rgba(${v},${v},${v},.42)`);g.addColorStop(1,`rgba(${v},${v},${v},0)`);c.fillStyle=g;c.fillRect(0,0,256,256);
  }
  texture.hasAlpha=true;texture.update();return texture;
}
export function createPalaceSmoke(scene,parent,sources){
  const mesh=MeshBuilder.CreatePlane('Palace smoke',{size:1},scene),count=sources.length*PUFFS,matrices=new Float32Array(count*16),colors=new Float32Array(count*4);
  const finish=new StandardMaterial('Palace smoke',scene);finish.specularColor.set(0,0,0);
  finish.emissiveColor.set(1,1,1);finish.diffuseColor.set(0,0,0);finish.diffuseTexture=puffTexture(scene);finish.useAlphaFromDiffuseTexture=true;finish.disableLighting=true;finish.disableDepthWrite=true;finish.backFaceCulling=false;
  mesh.material=finish;mesh.parent=parent;mesh.isPickable=false;mesh.hasVertexAlpha=true;mesh.alwaysSelectAsActiveMesh=true;mesh.alphaIndex=5;
  mesh.thinInstanceSetBuffer('matrix',matrices,16,false);mesh.thinInstanceSetBuffer('color',colors,4,false);
  const random=seeded(90),puffs=sources.flatMap(source=>Array.from({length:PUFFS},(_,k)=>({source,start:k/PUFFS,turn:random()*6.283,sway:random()*6.283,x:0,y:0,z:0,size:1,age:0,far:0})));
  const eye=new Vector3(),inverse=new Matrix(),spin=new Quaternion(),face=new Quaternion(),view=new Quaternion(),at=new Vector3(),scale=new Vector3(),matrix=new Matrix(),drop=new Vector3(),unit=new Vector3(1,1,1);
  return {
    dispose(){mesh.dispose(false,true);},
    frame(seconds,camera){
      if(!camera)return;
      parent.getWorldMatrix().invertToRef(inverse);Vector3.TransformCoordinatesToRef(camera.globalPosition,inverse,eye);
      camera.getWorldMatrix().multiplyToRef(inverse,matrix);matrix.decompose(unit,view,drop);
      for(const p of puffs){
        const {source,sway}=p,size=source.size,age=(p.start+seconds*CLIMB)%1;
        p.age=age;p.y=source.y+size*(.2+8.6*age**.85);p.x=source.x+size*(3.4*age**1.5+.35*Math.sin(sway+age*5));p.z=source.z-size*(2.2*age**1.4)+size*.35*Math.cos(sway*2+age*4);
        p.size=size*(1.1+3.4*age);p.far=(p.x-eye.x)**2+(p.y-eye.y)**2+(p.z-eye.z)**2;
      }
      puffs.sort((a,b)=>b.far-a.far);
      puffs.forEach((p,i)=>{
        Quaternion.RotationAxisToRef(Vector3.Forward(),p.turn+p.age*1.2,spin);view.multiplyToRef(spin,face);
        Matrix.ComposeToRef(scale.set(p.size,p.size,p.size),face,at.set(p.x,p.y,p.z),matrix);matrix.copyToArray(matrices,i*16);
        const fire=Math.max(0,1-p.age*5.5),alpha=Math.min(1,p.age*10)*(1-p.age)**.8;
        colors.set([.16+1.1*fire+.16*p.age,.145+.36*fire+.155*p.age,.14+.07*fire+.16*p.age,alpha],i*4);
      });
      mesh.thinInstanceBufferUpdated('matrix');mesh.thinInstanceBufferUpdated('color');
    },
  };
}
