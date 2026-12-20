import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';

// Beacons are small lenses in the ship's physical envelope. Model builders use
// very different local scales, so a fixed local box can become a whole panel.
export function createEmergencyBeacons(root,panels,scene,{freight=false}={}){
  const matrix=root.computeWorldMatrix(true),inverse=Matrix.Invert(matrix),scale=new Vector3();
  matrix.decompose(scale);scale.set(Math.abs(scale.x),Math.abs(scale.y),Math.abs(scale.z));
  const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);
  const skin=panels.filter(mesh=>mesh.getTotalVertices?.()>0&&mesh.isEnabled());
  for(const panel of skin){
    panel.computeWorldMatrix(true);
    for(const corner of panel.getBoundingInfo().boundingBox.vectorsWorld){
      const local=Vector3.TransformCoordinates(corner,inverse);min.minimizeInPlace(local);max.maximizeInPlace(local);
    }
  }
  const signals=[],housings=[];
  if(!skin.length||!Number.isFinite(min.x)||Math.min(scale.x,scale.y,scale.z)<1e-8)return {signals,housings,dispose(){}};
  const span=max.subtract(min),center=min.add(max).scale(.5);
  const worldSpan=Math.max(span.x*scale.x,span.y*scale.y,span.z*scale.z);
  const diameter=Math.max(.18,Math.min(1.2,worldSpan*.008));
  const signal=new StandardMaterial('Disabled hull emergency signal',scene);signal.disableLighting=true;signal.specularColor=Color3.Black();
  const housing=new StandardMaterial('Emergency beacon bezel',scene);housing.diffuseColor=new Color3(.1,.12,.14);housing.specularColor=new Color3(.2,.22,.24);
  const inverseScale=new Vector3(1/scale.x,1/scale.y,1/scale.z);
  const margin=Math.max(span.x,span.y,span.z)*.2+1;
  const probes=[];
  if(freight){
    for(const side of [-1,1])for(const offset of [-1,1])probes.push({
      start:new Vector3(side<0?min.x-margin:max.x+margin,center.y+span.y*.08,center.z+offset*span.z*.12),
      direction:new Vector3(-side,0,0),length:(span.x+margin*2)*scale.x,
    });
  }else{
    for(const offset of [-1,1])probes.push({
      start:new Vector3(center.x+offset*span.x*.14,max.y+margin,center.z+span.z*.04),
      direction:new Vector3(0,-1,0),length:(span.y+margin*2)*scale.y,
    });
  }
  for(const probe of probes){
    const start=Vector3.TransformCoordinates(probe.start,matrix);
    const direction=Vector3.TransformNormal(probe.direction,matrix).normalize();
    const hit=new Ray(start,direction,probe.length).intersectsMeshes(skin)[0];
    if(!hit?.pickedPoint)continue;
    const normal=hit.getNormal(true,true)??direction.scale(-1);
    if(Vector3.Dot(normal,direction)>0)normal.scaleInPlace(-1);
    normal.normalize();
    const lens=MeshBuilder.CreateSphere('Emergency hatch strobe',{diameter:1,segments:8},scene);
    const bezel=MeshBuilder.CreateSphere('Emergency hatch bezel',{diameter:1,segments:8},scene);
    for(const [mesh,size,lift,material] of [[bezel,diameter*1.25,diameter*.025,housing],[lens,diameter,diameter*.45,signal]]){
      mesh.parent=root;
      mesh.position.copyFrom(Vector3.TransformCoordinates(hit.pickedPoint.add(normal.scale(lift)),inverse));
      mesh.scaling.copyFrom(inverseScale).scaleInPlace(size);
      mesh.material=material;mesh.isPickable=false;mesh.setEnabled(false);
    }
    signals.push(lens);housings.push(bezel);
  }
  return {signals,housings,material:signal,diameter,
    dispose(){for(const mesh of [...signals,...housings])mesh.dispose();signal.dispose();housing.dispose();},
  };
}
