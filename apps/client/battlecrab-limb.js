import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';

// Sweep elliptical rings perpendicular to the limb. This keeps a trailing
// filament round even where its path nearly parallels the vessel's spine.
export function battlecrabLimb(scene,stations,side){
  const p=[],uv=[],indices=[],faces=16;
  let length=0;
  for(let i=0;i<stations.length;i++){
    const [x,w,h,y,z]=stations[i],before=stations[Math.max(0,i-1)],after=stations[Math.min(i+1,stations.length-1)];
    const dx=after[0]-before[0],dz=after[4]-before[4],span=Math.hypot(dx,dz);
    if(i)length+=Math.hypot(x-before[0],y-before[3],z-before[4]);
    for(let j=0;j<=faces;j++){
      const a=2*Math.PI*j/faces,r=w*Math.cos(a);
      p.push(side*(x-r*dz/span),y+h*Math.sin(a),z+r*dx/span);
      uv.push(j/faces,length/19);
      if(i&&j){const k=i*(faces+1)+j;indices.push(k-faces-2,k-1,k,k-faces-2,k,k-faces-1);}
    }
  }
  if(side===1)indices.reverse();
  const mesh=new Mesh('living spine',scene),data=new VertexData();
  data.positions=p;data.indices=indices;data.uvs=uv;data.normals=[];
  VertexData.ComputeNormals(p,indices,data.normals);data.applyToMesh(mesh);return mesh;
}
