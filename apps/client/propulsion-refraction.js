import {Vector2,Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {PLUME_GAS} from './drive-look.mjs';

const LIMIT=4,CANDIDATES=16,MAX_DISTANCE=360;
export const driveWarpUniforms=['driveAxes','driveWakes','driveView','driveBounds'];
export const driveWarp=`
  uniform vec4 driveAxes[${LIMIT}],driveWakes[${LIMIT}],driveBounds;
  uniform vec2 driveView;
  vec2 driveWakeOffset(vec2 point,vec4 axis,vec4 wake){
    vec2 from=point-axis.xy,span=axis.zw;
    if(any(greaterThan(abs(from-span*.5),abs(span)*.5+wake.x)))return vec2(0.);
    float len=length(span);
    vec2 along=len>.00001?span/len:vec2(0.,-1.);
    vec2 across=vec2(-along.y,along.x);
    float longitudinal=dot(from,along),transverse=dot(from,across);
    float t=clamp(longitudinal/max(len,wake.x*.65),0.,1.);
    float radius=mix(wake.x,wake.y,t);
    float edge=length(vec2(transverse,longitudinal-clamp(longitudinal,0.,len)))/radius;
    if(edge>=1.)return vec2(0.);
    float directed=smoothstep(wake.x*.2,wake.x,len);
    float life=mix(1.,1.-smoothstep(.08,1.,t),directed);
    float travel=31.*longitudinal/max(len,wake.x*2.)-wake.w;
    float shear=transverse/radius;
    vec2 bend=across*(.65*sin(travel+shear*3.8)+.35*sin(travel*1.73-shear*2.4));
    bend+=along*.40*cos(travel*.84+shear*4.2);
    return bend*wake.z*life*(1.-smoothstep(.20,1.,edge));
  }
  vec2 driveOffset(vec2 screen){
    if(driveView.y<=0.)return vec2(0.);
    vec2 point=screen*vec2(driveView.x,1.);
    if(any(lessThan(point,driveBounds.xy)) || any(greaterThan(point,driveBounds.zw)))return vec2(0.);
    vec2 offset=vec2(0.);
    for(int i=0;i<${LIMIT};i++){
      if(float(i)>=driveView.y)break;
      offset+=driveWakeOffset(point,driveAxes[i],driveWakes[i]);
    }
    return clamp(offset,-.026,.026)/vec2(driveView.x,1.);
  }
`;

const OFF_VIEW=new Vector2(1,0);
export function bindDriveWarp(material,frame){
  material.setVector2('driveView',frame?.view??OFF_VIEW);
  if(!frame)return;
  material.setArray4('driveAxes',frame.axes);
  material.setArray4('driveWakes',frame.wakes);
  material.setVector4('driveBounds',frame.bounds);
}

// Project only nearby visible shafts. Coordinates use the viewport height
// for both axes so a nozzle still makes a circular lens in an end-on view.
function projectWake(mesh,camera,view,projection,aspect,head,tip,field,reduced){
  const matrix=mesh.computeWorldMatrix(),m=matrix.m;
  Vector3.TransformCoordinatesFromFloatsToRef(m[12],m[13],m[14],view,head);
  Vector3.TransformCoordinatesFromFloatsToRef(m[12]+m[8],m[13]+m[9],m[14]+m[10],view,tip);
  const near=camera.minZ*1.15;
  if(head.z<=near || head.z>MAX_DISTANCE)return false;
  // In the chase camera a boosted plume can pass the eye. Keep the
  // forward part of its field and avoid a singular projection at the eye.
  const cut=Math.max(near,head.z*.42);
  if(tip.z<cut)Vector3.LerpToRef(head,tip,(head.z-cut)/(head.z-tip.z),tip);
  const r=Math.min(.18,Math.hypot(m[0],m[1],m[2])*projection[5]/head.z*PLUME_GAS*.93);
  if(!(r>.005))return false;
  const x=head.x*projection[0]*aspect/head.z,y=head.y*projection[5]/head.z;
  const dx=tip.x*projection[0]*aspect/tip.z-x,dy=tip.y*projection[5]/tip.z-y;
  if(Math.min(x,x+dx)>aspect+r || Math.max(x,x+dx)<-aspect-r ||
     Math.min(y,y+dy)>1+r || Math.max(y,y+dy)<-1-r)return false;
  const flow=mesh.metadata;
  const intensity=flow.intensity*Math.min(1,(MAX_DISTANCE-head.z)/70);
  field[0]=x;field[1]=y;field[2]=dx;field[3]=dy;
  field[4]=r;field[5]=r*.52;field[6]=Math.min(.024,r*.60)*intensity;
  field[7]=(reduced?0:flow.clock)+flow.phase;
  return true;
}

export function createDriveRefraction(stars){
  const head=new Vector3(),tip=new Vector3(),eye=new Vector3(),candidates=[];
  const field=new Float32Array(8);
  const frame={axes:new Float32Array(LIMIT*4),wakes:new Float32Array(LIMIT*4),bounds:new Vector4(),view:new Vector2()};
  let count=0;
  let running=false;
  return {
    begin(quality,cameraPosition){
      candidates.length=0;
      running=quality==='high';
      if(running)eye.copyFrom(cameraPosition);
    },
    submit(mesh){
      const ship=mesh.parent;
      if(!running || candidates.length>=CANDIDATES || ship.gateCut || ship.vortexCut ||
         ship.metadata?.farHidden || ship.metadata?.shrouded || mesh.metadata.intensity<.08 || !mesh.isEnabled())return;
      // Leave a margin for large hulls and for the camera update later in the frame.
      if(Vector3.DistanceSquared(ship.position,eye)<(MAX_DISTANCE+160)**2)candidates.push(mesh);
    },
    end(camera,visible,reduced=false){
      count=0;
      if(running && visible && candidates.length){
        const view=camera.getViewMatrix(),projection=camera.getProjectionMatrix().m;
        const aspect=projection[5]/projection[0],bounds=frame.bounds;
        bounds.set(Infinity,Infinity,-Infinity,-Infinity);
        for(const mesh of candidates){
          // Docking, LOD and hyperspace can hide a candidate after submission.
          if(mesh.isDisposed() || !mesh.isEnabled() || mesh.layerMask===0 || mesh.parent.gateCut || mesh.parent.vortexCut ||
             !projectWake(mesh,camera,view,projection,aspect,head,tip,field,reduced))continue;
          const at=count++*4;
          for(let i=0;i<4;i++){frame.axes[at+i]=field[i];frame.wakes[at+i]=field[4+i];}
          const x=field[0],y=field[1],dx=field[2],dy=field[3],r=field[4];
          bounds.x=Math.min(bounds.x,Math.min(x,x+dx)-r);
          bounds.y=Math.min(bounds.y,Math.min(y,y+dy)-r);
          bounds.z=Math.max(bounds.z,Math.max(x,x+dx)+r);
          bounds.w=Math.max(bounds.w,Math.max(y,y+dy)+r);
          if(count===LIMIT)break;
        }
        frame.view.set(aspect,count);
      }
      stars.setDriveRefraction(count?frame:null);
      candidates.length=0;
    },
    get active(){return count;},
    dispose(){candidates.length=0;count=0;stars.setDriveRefraction(null);},
  };
}
