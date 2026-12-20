// Visual-only target camera. All vectors are world-space and relative to the pilot.
const add=(a,b)=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z});
const scale=(a,n)=>({x:a.x*n,y:a.y*n,z:a.z*n});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
const norm=(a,fallback)=>{const n=Math.hypot(a.x,a.y,a.z);return n>1e-7?scale(a,1/n):fallback;};
const sub=(a,b)=>add(a,scale(b,-1));

export function shipSelection(selected){return !!selected?.entity && !selected.entity.oreRock && selected.group!=='chunks';}
export function targetViewKey(event,eligible){
  return eligible && event.code==='KeyC' && !event.repeat && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && !event.isContentEditable;
}
export function sightVisible(point,width,height,constrain){
  const xMargin=Math.min(100,width*.2),yMargin=Math.min(65,height*.2);
  return !!point && !point.behind && (!constrain || (point.x>xMargin && point.x<width-xMargin && point.y>yMargin && point.y<height-yMargin));
}
export function screenProjection(point,projection,width,height,minZ){
  const depth=Math.max(minZ,Math.abs(point.z));
  return {x:width/2+point.x*projection[0]*width/(2*depth),y:height/2-point.y*projection[5]*height/(2*depth),behind:point.z<minZ};
}
// Rotate on a sphere, including the 180 degree case, rather than lerping through the hull.
function turn(from,to,amount,reference){
  const angle=Math.acos(Math.max(-1,Math.min(1,dot(from,to))));
  if(angle<1e-5)return to;
  let tangent=sub(to,scale(from,dot(from,to)));
  if(Math.hypot(tangent.x,tangent.y,tangent.z)<1e-6)tangent=cross(reference,from);
  if(Math.hypot(tangent.x,tangent.y,tangent.z)<1e-6)tangent=cross({x:1,y:0,z:0},from);
  tangent=norm(tangent,{x:0,y:1,z:0});
  const a=Math.min(angle,amount);
  return add(scale(from,Math.cos(a)),scale(tangent,Math.sin(a)));
}
export function createTargetView(){
  let active=false,orbit,look,lookLength,previousUp;
  return {
    active:()=>active,
    toggle(selected){if(active){active=false;return 'off';}if(!shipSelection(selected))return 'no-target';active=true;return 'on';},
    reset(){active=false;orbit=look=lookLength=previousUp=undefined;},
    frame({position,forward,up,selected,target,offsets,dt}){
      if(active && (!shipSelection(selected) || !target))active=false;
      if(!active && !orbit)return null;
      const baseOffset=add(scale(forward,-offsets.back),scale(up,offsets.up));
      const baseLook=add(scale(forward,offsets.aimForward),scale(up,offsets.aimUp));
      const baseDistance=Math.hypot(baseOffset.x,baseOffset.y,baseOffset.z);
      const baseDirection=norm(baseOffset,scale(forward,-1));
      let goalOrbit=baseDirection,goalLook=norm(baseLook,forward),lookDistance=Math.hypot(baseLook.x,baseLook.y,baseLook.z);
      if(active){
        const bearing=norm(sub(target,position),forward);
        let right=cross(up,bearing);
        if(Math.hypot(right.x,right.y,right.z)<1e-5)right=cross(forward,bearing);
        right=norm(right,norm(cross(up,forward),{x:1,y:0,z:0}));
        const rise=norm(cross(bearing,right),up);
        goalOrbit=norm(add(add(scale(bearing,-1),scale(right,-.23)),scale(rise,.22)),baseDirection);
        goalLook=norm(add(bearing,scale(rise,.06)),bearing);
        lookDistance=offsets.back*.85;
      }
      orbit??=baseDirection;look??=norm(baseLook,forward);lookLength??=Math.hypot(baseLook.x,baseLook.y,baseLook.z);
      const step=2.2*Math.max(0,Math.min(.1,dt));
      orbit=turn(orbit,goalOrbit,step,up);look=turn(look,goalLook,step,up);
      lookLength+=(lookDistance-lookLength)*(1-Math.exp(-4*Math.max(0,Math.min(.1,dt))));
      const eye=add(position,scale(orbit,baseDistance));
      const aim=add(position,scale(look,lookLength));
      const view=norm(sub(aim,eye),forward);
      let desiredUp=sub(up,scale(view,dot(up,view)));
      if(Math.hypot(desiredUp.x,desiredUp.y,desiredUp.z)<1e-5)desiredUp=sub(forward,scale(view,dot(forward,view)));
      desiredUp=norm(desiredUp,{x:0,y:1,z:0});
      let transported=previousUp && norm(sub(previousUp,scale(view,dot(previousUp,view))),desiredUp);
      transported??=desiredUp;
      // At a pole the projected ship-up flips. Keep the nearest equivalent roll
      // while tracking, then ease all the way back to chase roll on exit.
      if(active && dot(transported,desiredUp)<0)desiredUp=scale(desiredUp,-1);
      const turned=turn(transported,desiredUp,step,view);
      const cameraUp=norm(sub(turned,scale(view,dot(turned,view))),desiredUp);
      previousUp=cameraUp;
      // Once returned, use the original chase camera exactly.
      if(!active && dot(orbit,baseDirection)>.999999 && dot(look,goalLook)>.999999 && Math.abs(lookLength-lookDistance)<.05 && dot(cameraUp,desiredUp)>.999999){orbit=look=lookLength=previousUp=undefined;return null;}
      return {eye,aim,up:cameraUp};
    }
  };
}

// Scene projection uses abs(depth), retaining camera-space x/y even behind the eye.
export function forwardEdge(point,width,height){
  if(!point || !(width>0 && height>0))return null;
  if(sightVisible(point,width,height,true))return null;
  let x=point.x-width/2,y=point.y-height/2;
  if(Math.hypot(x,y)<1e-5)y=1;
  const k=Math.min((width/2-30)/Math.max(Math.abs(x),1e-5),(height/2-30)/Math.max(Math.abs(y),1e-5));
  const edgeY=height/2+y*k,topClearance=Math.min(105,height*.18);
  const edgeX=edgeY<topClearance ? Math.max(-width*.14,Math.min(width*.14,x*k)) : x*k;
  return {x:width/2+edgeX,y:Math.max(topClearance,edgeY),angle:Math.atan2(y,x)};
}
