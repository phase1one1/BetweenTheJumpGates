// Keeps things that are not on the move out of Babylon's per-frame work.
//  - holdStill: freeze the world matrices of parts that never move inside a root, and set them again when the root does.
//  - leanMeshWalk: leave switched-off and far-hidden meshes out of the list Babylon examines each frame.

const poseOf=(root,into)=>{
  const p=root.position,r=root.rotation,s=root.scaling,q=root.rotationQuaternion;
  into[0]=p.x;into[1]=p.y;into[2]=p.z;into[3]=r.x;into[4]=r.y;into[5]=r.z;into[6]=s.x;into[7]=s.y;into[8]=s.z;
  into[9]=q?q.x:0;into[10]=q?q.y:0;into[11]=q?q.z:0;into[12]=q?q.w:0;
  return into;
};

// `meshes` must never move relative to `root`. Call sync() each frame: a root that was moved, turned or resized takes them with it.
// `root` must have no moving parent. Parts added later are not frozen.
export function holdStill(root,meshes){
  const held=poseOf(root,new Array(13)),now=new Array(13);
  const freeze=()=>{root.computeWorldMatrix(true);for(const mesh of meshes)mesh.freezeWorldMatrix();};
  freeze();
  return {
    sync(){
      poseOf(root,now);
      for(let i=0;i<13;i++)if(now[i]!==held[i]){
        for(let j=0;j<13;j++)held[j]=now[j];
        for(const mesh of meshes)mesh.unfreezeWorldMatrix();
        freeze();return;
      }
    },
  };
}

// Babylon asks every mesh in the scene whether it is ready and enabled, every frame. A switched-off mesh, and one no camera can see
// (layerMask 0), are left out.
export function leanMeshWalk(scene){
  const list={data:[],length:0};
  scene.getActiveMeshCandidates=()=>{
    const meshes=scene.meshes,data=list.data;let n=0;
    for(let i=0;i<meshes.length;i++){
      const mesh=meshes[i];
      if(mesh.layerMask!==0 && mesh.isEnabled())data[n++]=mesh;
    }
    for(let i=n;i<list.length;i++)data[i]=undefined; // no hold on disposed meshes
    list.length=n;data.length=n;
    return list;
  };
}
