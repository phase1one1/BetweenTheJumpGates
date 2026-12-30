// The small stones of a broken planet (shatter-view.js): the belt's asteroid models (near and far detail, thin instances) and a small hot set near
// the core. Their places follow from how far the break has gone (body-strike-layout.js).
import {buildRock,createBeltRockMaterial,rockProfileCount} from './outer-asteroid-view.js';
import {CHUNKS,HOT_CHUNKS,VARIANTS,layoutChunks,chunkDistance,chunkScale,nearFlags,needsRepartition} from './body-strike-layout.js';
const clamp=value=>Math.max(0,Math.min(1,value)),ease=value=>value*value*(3-2*value);

export function createDebrisRocks(B,scene,{centre,radius}){
  const root=new B.TransformNode('debris field',scene);root.position.copyFrom(centre);
  const material=createBeltRockMaterial(scene),hotMaterial=createBeltRockMaterial(scene),sets=[];// sets[variant*2+near] = {mesh,data,count}
  hotMaterial.name='hot debris';hotMaterial.emissiveColor=B.Color3.FromHexString('#ff6a20');
  const thin=(mesh,data)=>{
    mesh.isVisible=true;mesh.parent=root;mesh.alwaysSelectAsActiveMesh=true;mesh.setEnabled(false);
    mesh.thinInstanceSetBuffer('matrix',data,16,false);mesh.thinInstanceCount=0;return mesh;
  };
  for(let v=0;v<VARIANTS;v++)for(const close of [false,true]){
    const data=new Float32Array(CHUNKS*16);
    sets[v*2+Number(close)]={mesh:thin(buildRock(scene,(v*2)%rockProfileCount,close,material),data),data,count:0};
  }
  const hotData=new Float32Array(HOT_CHUNKS*16),hot=thin(buildRock(scene,1%rockProfileCount,true,hotMaterial),hotData);
  const chunks=layoutChunks(radius),flags=new Uint8Array(CHUNKS+HOT_CHUNKS);
  const matrix=new B.Matrix(),scale=new B.Vector3(),place=new B.Vector3(),turn=new B.Quaternion(),inverse=new B.Matrix(),eye=new B.Vector3();
  let shown=null,built=-1,split=null;
  // The camera in the field's frame (far away when there is no camera).
  function cameraOffset(){
    const camera=scene.activeCamera;
    if(!camera){eye.set(radius*40,0,0);return eye;}
    root.computeWorldMatrix(true);root.getWorldMatrix().invertToRef(inverse);
    B.Vector3.TransformCoordinatesToRef(camera.position,inverse,eye);return eye;
  }
  // Fill the near and far buffers of every variant for progress p, splitting the stones by distance to the camera.
  function layout(p,seconds){
    const grown=ease(clamp(p)),camera=cameraOffset();
    nearFlags(chunks,grown,radius,camera,flags);
    for(const entry of sets)entry.count=0;
    let hotCount=0;
    chunks.forEach((chunk,i)=>{
      const distance=chunkDistance(chunk,grown,radius);
      place.set(chunk.dx*distance,chunk.dy*distance,chunk.dz*distance);scale.setAll(chunkScale(chunk,grown));
      B.Quaternion.RotationYawPitchRollToRef(chunk.spin*(1+grown),chunk.spin*.6,chunk.spin*.3,turn);
      B.Matrix.ComposeToRef(scale,turn,place,matrix);
      if(chunk.hot){matrix.copyToArray(hotData,hotCount*16);hotCount++;return;}
      const entry=sets[chunk.variant*2+flags[i]];matrix.copyToArray(entry.data,entry.count*16);entry.count++;
    });
    for(const entry of sets){entry.mesh.thinInstanceCount=entry.count;entry.mesh.thinInstanceBufferUpdated('matrix');entry.mesh.setEnabled(entry.count>0);}
    hot.thinInstanceCount=hotCount;hot.thinInstanceBufferUpdated('matrix');hot.setEnabled(hotCount>0);
    built=p;split={x:camera.x,y:camera.y,z:camera.z,at:seconds};
  }
  return {
    root,count:CHUNKS+HOT_CHUNKS,meshes:()=>[...sets.map(entry=>entry.mesh),hot],
    /** p: how far they have come, 0..1; glow: 0..1. */
    show(p,seconds,{reduced=false}={}){
      shown=p;
      if(built<0||Math.abs(p-built)>.004||p>=1&&built<1)layout(p,seconds);
      const pulse=reduced?1:1+.1*Math.sin(seconds*2.3);
      hotMaterial.emissiveColor=B.Color3.Lerp(B.Color3.FromHexString('#ff6a20'),B.Color3.FromHexString('#3a1204'),clamp(p*1.2)).scale(pulse);
    },
    frame(seconds){if(shown!==null&&needsRepartition(split,cameraOffset(),seconds))layout(shown,seconds);},
    hide(){if(shown===null)return;shown=null;built=-1;split=null;for(const entry of sets)entry.mesh.setEnabled(false);hot.setEnabled(false);},
    dispose(){for(const mesh of [...sets.map(entry=>entry.mesh),hot])mesh.dispose(false,true);root.dispose();material.dispose(false,true);hotMaterial.dispose(false,true);},
  };
}
