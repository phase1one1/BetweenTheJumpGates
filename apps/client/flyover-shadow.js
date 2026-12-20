import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {isCapitalHull} from '../../packages/sim/capital-hulls.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';

// Inscribe a capsule in the principal solid box. Ignore fins and rotating
// sections, whose swept collision volume can include considerable empty space.
const profiles=new Map();
function spine(row){
  const id=row.hullId;
  if(!isCapitalHull(id))return null;
  if(!profiles.has(id)){
    const box=shipBoxes({hullId:id}).filter(b=>!b.x && Math.abs(b.y)<10 && !b.pitch && !b.roll && !b.yaw)
      .sort((a,b)=>b.hz-a.hz)[0];
    const radius=box && .86*Math.min(box.hx,box.hy,box.hz);
    profiles.set(id,radius>4?{offset:new Vector3(0,box.y,box.z),length:box.hz-radius,radius}:null);
  }
  return profiles.get(id);
}

// The receiver can share its paint with a remote pilot. The define and
// uniforms follow the receiving mesh only, never the caster or the whole scene.
const receivers=new WeakMap();
class Flyover extends MaterialPluginBase {
  constructor(material){
    super(material,'Local flyover',182,{FLYOVER:false});
    this.registerForExtraEvents=true;
    this._enable(true);
  }
  prepareDefines(defines,scene,mesh){defines.FLYOVER=receivers.has(mesh);}
  getUniforms(){return {externalUniforms:['castCentre','castAxis','castSun']};}
  hardBindForSubMesh(buffer,scene,engine,subMesh){
    const state=receivers.get(subMesh.getMesh()),effect=subMesh.effect;
    if(!state || !effect)return;
    const {centre,axis,sun,radius,feather,exposure}=state;
    effect.setFloat4('castCentre',centre.x,centre.y,centre.z,radius);
    if(radius>0){
      effect.setFloat4('castAxis',axis.x,axis.y,axis.z,feather);
      effect.setFloat4('castSun',sun.x,sun.y,sun.z,exposure);
    }
  }
  getCustomCode(stage){
    if(stage!=='fragment')return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:'#ifdef FLYOVER\nuniform vec4 castCentre,castAxis,castSun;\n#endif',
      // Match just the directional key, preserving fill, lamps and planet light.
      '!info=computeLighting\\([^;]*?diffuse0\\.rgb[^;]*?;':`$0
#if defined(FLYOVER) && defined(DIRLIGHT0)
if(castCentre.w>0.){
  vec3 delta=vPositionW-castCentre.xyz;
  delta-=castSun.xyz*dot(delta,castSun.xyz);
  float along=clamp(dot(delta,castAxis.xyz)/max(dot(castAxis.xyz,castAxis.xyz),.0001),-1.,1.);
  float edge=length(delta-along*castAxis.xyz)-castCentre.w;
  float sunlit=mix(.20,1.,smoothstep(-castAxis.w,castAxis.w,edge));
  float scaleSun=min(1.,sunlit/max(castSun.w,.2));
  info.diffuse*=scaleSun;
  #ifdef SPECULARTERM
  info.specular*=scaleSun;
  #endif
}
#endif`
    };
  }
}

export function createFlyoverShadow(){
  const centre=Vector3.Zero(),axis=Vector3.Zero(),sun=Vector3.Zero();
  const state={centre,axis,sun,radius:0,feather:0,exposure:1};
  const rotation=Matrix.Identity(),delta=Vector3.Zero(),half=Vector3.Zero(),bow=Vector3.Forward();
  let previous=null;
  function frame(receiver,rows,traffic,key,lighting){
    state.radius=0;
    if(!receiver || receiver.metadata?.jump || receiver.metadata?.docked){previous=null;return;}
    sun.copyFrom(key.direction).normalize().negateInPlace();
    let best=Infinity,winner=null;
    for(const row of rows??[]){
      const profile=spine(row);
      if(!profile || row.shrouded || row.destroyed || row.kind==='salvage')continue;
      const root=traffic.get(row.id);
      if(!root || root.metadata?.farHidden || root.gateCut || root.vortexCut || !root.isEnabled())continue;
      if(Vector3.DistanceSquared(receiver.position,root.position)>600**2)continue;
      const {x,y,z}=root.rotation;
      Matrix.RotationYawPitchRollToRef(y,x,z,rotation);
      Vector3.TransformNormalToRef(profile.offset,rotation,delta);
      delta.addInPlace(root.position).subtractInPlace(receiver.position);
      Vector3.TransformNormalToRef(bow,rotation,half);
      half.scaleInPlace(profile.length);
      const depth=Vector3.Dot(delta,sun),axial=Vector3.Dot(half,sun);
      if(depth<=Math.abs(axial)+profile.radius || depth>=450)continue;
      sun.scaleAndAddToRef(-axial,half);
      sun.scaleAndAddToRef(-depth,delta);
      const along=Math.max(-1,Math.min(1,Vector3.Dot(delta,half)/Math.max(.0001,half.lengthSquared())));
      half.scaleAndAddToRef(-along,delta);
      const edge=delta.length()-profile.radius;
      const score=edge-(row.id===previous?5:0);
      if(edge>45 || score>=best)continue;
      best=score;winner=row.id;
      centre.copyFrom(delta).addInPlace(receiver.position);half.scaleAndAddToRef(along,centre);
      axis.copyFrom(half);
      state.radius=profile.radius*Math.min(1,(450-depth)/100);
      state.feather=Math.min(state.radius*.55,1.5+depth*.012);
    }
    previous=winner;
    if(winner!==null)state.exposure=lighting.stats().exposure;
  }
  function attach(root){
    for(const mesh of root.getChildMeshes()){
      const m=mesh.material;
      if(m?.getClassName?.()!=='StandardMaterial'||m.shaderLanguage!==0||m.disableLighting||m.alpha<1)continue;
      receivers.set(mesh,state);
      if(!m.pluginManager?.getPlugin('Local flyover'))new Flyover(m);
    }
  }
  return {attach,frame,state};
}
