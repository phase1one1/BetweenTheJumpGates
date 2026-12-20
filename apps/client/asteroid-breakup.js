import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';

// These are cosmetic spent rock. They never enter contacts, pickup or collision
// data. The server's much smaller, bright mineral chunks remain the only ore.
export function createAsteroidBreakup(scene,body,rockMaterial,orientation=Quaternion.Identity()){
  const root=new TransformNode('Spent asteroid fragments '+body.id,scene);
  root.position.set(body.x,body.y,body.z);
  const eye=scene.activeCamera?.globalPosition;
  const sight=eye && root.position.subtract(eye);
  root.rotationQuaternion=sight && sight.lengthSquared()>0
    ? Quaternion.RotationYawPitchRoll(Math.atan2(sight.x,sight.z),-Math.atan2(sight.y,Math.hypot(sight.x,sight.z)),0)
    : orientation.clone();

  const radius=body.radius;
  const seed=Array.from(body.id).reduce((value,char)=>(Math.imul(value,31)+char.charCodeAt(0))>>>0,0);
  const phase=seed%360*Math.PI/180;
  const count=radius>=40?6:radius>=25?5:4;
  const fragments=[];
  const rings=8,steps=6;
  // Adjacent fragments share the same uneven fault line at every latitude.
  function boundary(index,latitude){
    const angle=phase+(index%count)*2*Math.PI/count;
    return angle+.12*Math.sin(angle*3+latitude*2)+.08*Math.cos(angle*2-latitude*3);
  }
  function crust(latitude,angle){
    const belt=Math.cos(latitude);
    const relief=1+belt*(.07*Math.sin(3*angle+2*latitude)+.04*Math.cos(7*angle-latitude));
    return new Vector3(radius*belt*Math.cos(angle)*relief,radius*.87*belt*Math.sin(angle)*relief,radius*Math.sin(latitude));
  }

  for(let i=0;i<count;i++){
    const angle=phase+(i+.5)*2*Math.PI/count+.09*Math.sin(i*4+phase);
    const direction=new Vector3(Math.cos(angle),Math.sin(angle),.24*Math.sin(3*angle+.7)).normalize();
    const center=direction.scale(radius*.50);
    const pivot=new TransformNode('Spent rock fragment '+(i+1),scene);
    pivot.parent=root;
    pivot.scaling.setAll(.6);
    const positions=[],indices=[],uvs=[],cutPositions=[],cutIndices=[],cutUvs=[];
    for(let row=0;row<=rings;row++){
      const latitude=(row/rings-.5)*Math.PI;
      const from=boundary(i,latitude);
      const to=boundary(i+1,latitude)+(i===count-1?2*Math.PI:0);
      for(let col=0;col<=steps;col++){
        const point=crust(latitude,from+(to-from)*col/steps).subtract(center);
        positions.push(point.x,point.y,point.z);
        uvs.push((i+col/steps)/count,row/rings);
        if(row && col){
          const n=row*(steps+1)+col;
          indices.push(n-steps-2,n-1,n,n-steps-2,n,n-steps-1);
        }
      }
      if(row===0)continue;
      const previous=latitude-Math.PI/rings;
      for(const edge of [i,i+1]){
        const points=[new Vector3(0,0,radius*Math.sin(previous)),crust(previous,boundary(edge,previous)),
          crust(latitude,boundary(edge,latitude)),new Vector3(0,0,radius*Math.sin(latitude))];
        for(const triangle of [[0,1,2],[0,2,3]]){
          const offset=cutPositions.length/3;
          for(const j of triangle){
            const point=points[j].subtract(center);
            cutPositions.push(point.x,point.y,point.z);
            cutUvs.push(Math.hypot(points[j].x,points[j].y)/radius,points[j].z/radius+.5);
          }
          if(edge!==i)cutIndices.push(offset,offset+1,offset+2);
          else cutIndices.push(offset+2,offset+1,offset);
        }
      }
    }
    function surface(name,vertices,faces,material,attributes){
      const data=new VertexData();
      Object.assign(data,{positions:vertices,indices:faces,normals:[]},attributes);
      VertexData.ComputeNormals(vertices,faces,data.normals);
      const mesh=new Mesh(name,scene);
      data.applyToMesh(mesh);mesh.parent=pivot;mesh.material=material;mesh.isPickable=false;
      return mesh;
    }
    const shell=surface('Broken weathered crust',positions,indices,rockMaterial,{uvs});
    const cut=surface('Cold mineral cleavage faces',cutPositions,cutIndices,rockMaterial,{uvs:cutUvs});
    fragments.push({pivot,center,direction,shell,cut,spin:.09*Math.cos(angle),speed:.145+.04*Math.sin(2*angle+.5)});
  }
  const velocity=new Vector3(body.vx??0,body.vy??0,body.vz??0);
  return {root,frame(age){
    root.position.set(body.x+velocity.x*age,body.y+velocity.y*age,body.z+velocity.z*age);
    for(const {pivot,center,direction,shell,cut,spin,speed} of fragments){
      const drift=radius*(.10*(1-Math.exp(-age/.5))+age*speed);
      pivot.position.set(center.x+direction.x*drift,center.y+direction.y*drift,center.z+direction.z*drift);
      pivot.rotation.set(spin*age,direction.y*.075*age,direction.x*.05*age);
      shell.visibility=cut.visibility=Math.max(0,Math.min(1,(18-age)/3));
    }
  }};
}

export function asteroidBreakupField(scene){
  const active=new Map();let system;
  return {
    syncSystem(id){if(id===system)return;for(const event of active.values())event.root.dispose();active.clear();system=id;},
    add(body,material,orientation){
      if(active.has(body.id))return;
      active.set(body.id,{...createAsteroidBreakup(scene,body,material,orientation),born:performance.now()/1000});
    },
    frame(){
      const now=performance.now()/1000;
      for(const [id,event] of active){const age=now-event.born;if(age>=18){event.root.dispose();active.delete(id);}else event.frame(age);}
    },
  };
}
