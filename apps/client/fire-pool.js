// Every small hull fire, vent and ember in the flight scene: camera-facing puffs packed into two draws (flame and smoke).
// Callers write puffs each frame between begin() and end(). The buffers never grow: puffs past the limit are dropped.
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {BoundingInfo} from '@babylonjs/core/Culling/boundingInfo.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';

export const FIRE_PUFFS=520,SMOKE_PUFFS=220;

export function firePuffMaterial(scene,name,texture,mode){
  const m=new StandardMaterial(name,scene);
  m.diffuseTexture=texture;m.useAlphaFromDiffuseTexture=true;m.emissiveColor=Color3.White();
  m.disableLighting=true;m.backFaceCulling=false;m.disableDepthWrite=true;m.alphaMode=mode;
  return m;
}

function batch(scene,name,limit,material){
  const positions=new Float32Array(limit*12),colors=new Float32Array(limit*16),uvs=new Float32Array(limit*8);
  const indices=[];
  for(let i=0;i<limit;i++){
    indices.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3);
    uvs.set([0,0,1,0,1,1,0,1],i*8);
  }
  const data=new VertexData();Object.assign(data,{positions,colors,uvs,indices,normals:new Float32Array(limit*12)});
  const mesh=new Mesh(name,scene);data.applyToMesh(mesh,true);
  mesh.material=material;mesh.isPickable=false;mesh.hasVertexAlpha=true;mesh.alwaysSelectAsActiveMesh=true;
  const bounds=new BoundingInfo(new Vector3(-1,-1,-1),new Vector3(1,1,1));
  // A shortened index range is no longer the whole mesh, so the submesh needs its own bounds for sorting.
  mesh.setBoundingInfo(bounds);mesh.subMeshes[0].setBoundingInfo(bounds);mesh.setEnabled(false);
  let count=0;
  return {
    get count(){return count;},
    begin(){count=0;},
    put(right,up,x,y,z,size,angle,r,g,b,a){
      if(count>=limit||!(a>.004))return;
      const c=Math.cos(angle)*size,s=Math.sin(angle)*size;
      const ax=right.x*c+up.x*s,ay=right.y*c+up.y*s,az=right.z*c+up.z*s;
      const bx=up.x*c-right.x*s,by=up.y*c-right.y*s,bz=up.z*c-right.z*s;
      const p=count*12,q=count*16;
      positions[p]=x-ax-bx;positions[p+1]=y-ay-by;positions[p+2]=z-az-bz;
      positions[p+3]=x+ax-bx;positions[p+4]=y+ay-by;positions[p+5]=z+az-bz;
      positions[p+6]=x+ax+bx;positions[p+7]=y+ay+by;positions[p+8]=z+az+bz;
      positions[p+9]=x-ax+bx;positions[p+10]=y-ay+by;positions[p+11]=z-az+bz;
      for(let i=0;i<4;i++){colors[q+i*4]=r;colors[q+i*4+1]=g;colors[q+i*4+2]=b;colors[q+i*4+3]=a;}
      count++;
    },
    end(){
      mesh.setEnabled(count>0);
      if(!count)return;
      // Send only the puffs in use.
      mesh.getVertexBuffer('position').updateDirectly(positions.subarray(0,count*12),0);
      mesh.getVertexBuffer('color').updateDirectly(colors.subarray(0,count*16),0);
      mesh.subMeshes[0].indexCount=count*6;
    },
    dispose(){mesh.dispose();},
  };
}

/** `flame` is the shared painted gas tile, `soft` a round falloff. The pool owns its materials, never the textures. */
export function createFirePool(scene,{flame,soft}){
  const materials=[firePuffMaterial(scene,'hull fire puffs',flame,Constants.ALPHA_ADD),
    firePuffMaterial(scene,'hull fire glow',soft,Constants.ALPHA_ADD),firePuffMaterial(scene,'hull fire smoke',soft,Constants.ALPHA_COMBINE)];
  const fire=batch(scene,'hull fire puffs',FIRE_PUFFS,materials[0]),glow=batch(scene,'hull fire glow',160,materials[1]),
    smoke=batch(scene,'hull fire smoke',SMOKE_PUFFS,materials[2]);
  const right=new Vector3(1,0,0),up=new Vector3(0,1,0);
  return {
    begin(){
      fire.begin();glow.begin();smoke.begin();
      const m=scene.activeCamera?.getWorldMatrix().m;
      if(m){right.set(m[0],m[1],m[2]);up.set(m[4],m[5],m[6]);}
    },
    // (x, y, z, size, angle, red, green, blue, opacity) in scene metres.
    fire:(x,y,z,size,angle,r,g,b,a)=>fire.put(right,up,x,y,z,size,angle,r,g,b,a),
    glow:(x,y,z,size,angle,r,g,b,a)=>glow.put(right,up,x,y,z,size,angle,r,g,b,a),
    smoke:(x,y,z,size,angle,r,g,b,a)=>smoke.put(right,up,x,y,z,size,angle,r,g,b,a),
    end(){fire.end();glow.end();smoke.end();},
    stats:()=>({fire:fire.count,glow:glow.count,smoke:smoke.count}),
    dispose(){for(const b of [fire,glow,smoke])b.dispose();for(const m of materials)m.dispose(false,false);},
  };
}
