// The camera side of a mission beat (mission-beat-view.js drives it): turns the chase view toward the beat's focus without moving the ship or
// the camera position. `set({weight,focus})` is called every frame by the presenter; weight 0 (or null) leaves the camera alone.
// resolve(id) returns a live scene node for an entity id or null; a focus with no visible entity falls back to its x,y,z.
// The turn is a spherical blend of the view direction, so the focus can sit anywhere, also behind the ship.
export function createBeatCamera(B,{resolve}){
  let spec=null,last=null;
  const point=new B.Vector3(),sum=new B.Vector3(),dirNow=new B.Vector3(),dirFocus=new B.Vector3(),dir=new B.Vector3();
  function focusPoint(focus=last){
    if(!focus)return null;
    sum.set(0,0,0);let n=0;
    for(const id of focus.entityIds??[]){
      const node=resolve(id);
      if(node && node.isEnabled?.()!==false){sum.addInPlace(node.getAbsolutePosition());n++;}
    }
    if(n){point.copyFrom(sum).scaleInPlace(1/n);return point;}
    if(![focus.x,focus.y,focus.z].every(Number.isFinite))return null;
    return point.set(focus.x,focus.y,focus.z);
  }
  return {
    set(next){last=next?.focus??null;spec=next && next.weight>0 && next.focus?next:null;},
    get active(){return !!spec;},
    focusPoint,
    // Rotates the aim point about the camera toward the focus by `weight`.
    apply(cameraGoal,targetGoal,up){
      if(!spec)return false;
      const p=focusPoint();if(!p)return false;
      const reach=Math.max(50,B.Vector3.Distance(targetGoal,cameraGoal));
      targetGoal.subtractToRef(cameraGoal,dirNow);p.subtractToRef(cameraGoal,dirFocus);
      if(dirNow.lengthSquared()<1e-6 || dirFocus.lengthSquared()<1e-6)return false;
      dirNow.normalize();dirFocus.normalize();
      const w=Math.min(1,spec.weight);
      // Opposite directions have no single short way round: swing over the camera's right side.
      if(B.Vector3.Dot(dirNow,dirFocus)<-.98)dirFocus.addInPlace(B.Vector3.Cross(up,dirNow).scaleInPlace(.35)).normalize();
      const dot=Math.max(-1,Math.min(1,B.Vector3.Dot(dirNow,dirFocus))),angle=Math.acos(dot),sin=Math.sin(angle);
      if(angle<1e-4){dir.copyFrom(dirFocus);}
      else{dir.copyFrom(dirNow).scaleInPlace(Math.sin((1-w)*angle)/sin).addInPlace(dirFocus.scale(Math.sin(w*angle)/sin));}
      targetGoal.copyFrom(cameraGoal).addInPlace(dir.scaleInPlace(reach));
      return true;
    },
  };
}
