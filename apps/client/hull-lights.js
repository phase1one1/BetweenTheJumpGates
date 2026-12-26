// Scale cues on big ships: rows of small lit windows and slow running lights, all in one instanced draw.
//   createHullLights(scene) -> {frame({high,groups,camera,seconds,reduced}), stats(), dispose()}
//   groups: [[snapshotRows, Map(id -> ship root)]].
// A window is a short bar lying along the ship, at its true size: once it can shrink no further it dims, so a far ship's
// decks fade to a faint line instead of swelling into a bright block. A running light is a small bright point in a soft coloured glow, sized by the ship: it shrinks and dims with range.
// High quality only: nothing is created until the first High frame. Placement is in hull-lights-layout.mjs.
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import {LIGHT_PLANS,layoutLights,lightsPowered,lightLevel,distanceFade} from './hull-lights-layout.mjs';
import {transitPlane} from './transit-plane.mjs';

export const MAX_LIGHTS=4096;
// Sizes on a 720-line screen, pixels: [smallest, largest] window height, running light glow across.
const WINDOW_PX=[1,9],NAV_PX=[3,20];
// Effects, detail stand-ins and scenery that moves on its own are never a surface to put a light on.
const notHull=/plume|flame|jet|wash|glow|shield|scorch|spark|trail|beacon|strobe|^lod |exhaust/i;

// Per instance: world0 position and size in metres, world1 colour and level, world2 wall normal and smallest size,
// world3 the ship's forward axis (zero for a running light) and largest size.
const vertexShader=`
precision highp float;
attribute vec3 position;
attribute vec4 world0;attribute vec4 world1;attribute vec4 world2;attribute vec4 world3;
uniform mat4 viewProjection;uniform vec3 eye;uniform vec2 screen;uniform float focal;
varying vec2 vPx;varying vec2 vHalf;varying vec4 vColor;varying float vBar;
void main(){
  vec3 toEye=eye-world0.xyz;float d=max(length(toEye),.001);toEye/=d;
  float px=clamp(world0.w*focal/d,world2.w,world3.w);
  // Lifted a little toward the eye so the hull it sits on does not cut it in half.
  vec3 at=world0.xyz+toEye*min(1.2,d*.5);
  vec4 clip=viewProjection*vec4(at,1.);
  float bar=step(.25,dot(world3.xyz,world3.xyz));
  vec2 along=vec2(1.,0.),half_=vec2(px*.5);
  if(bar>.5){
    vec4 ahead=viewProjection*vec4(at+world3.xyz*4.,1.);
    vec2 run=(ahead.xy/ahead.w-clip.xy/clip.w)*screen*.5;
    float seen=length(run)/max(4.*focal/d,.001);
    if(length(run)>.001)along=normalize(run);
    // Twice as long as tall seen side on, square seen end on.
    half_.x=px*.5*mix(1.,1.6,clamp(seen,0.,1.));
  }
  vec2 corner=position.xy*(half_+.5);
  clip.xy+=(along*corner.x+vec2(-along.y,along.x)*corner.y)*2./screen*clip.w;
  // A window on the far side of its wall is not seen.
  if(dot(world2.xyz,world2.xyz)>.25 && dot(world2.xyz,toEye)<.08)clip=vec4(2.,2.,2.,1.);
  gl_Position=clip;vPx=corner;vHalf=half_;vColor=world1;vBar=bar;
  // Once it can shrink no further, a light dims instead.
  vColor.a*=clamp(world0.w*focal/d/world2.w,bar>.5?.2:.35,1.);
}`;
const fragmentShader=`
precision highp float;
uniform float unit;
varying vec2 vPx;varying vec2 vHalf;varying vec4 vColor;varying float vBar;
void main(){
  vec3 rgb=vColor.rgb;float a;
  if(vBar>.5){
    // One pixel of smoothing, and a little darker toward the frame once it is big enough to tell.
    vec2 edge=clamp(vHalf+.5-abs(vPx),0.,1.),in_=abs(vPx)/(vHalf+.5);
    a=edge.x*edge.y*(1.-.35*max(in_.x*in_.x,in_.y*in_.y));
  }else{
    // No edge anywhere: a point that never gets smaller than a pixel, and a glow that falls to nothing at the rim.
    float r=length(vPx),spot=r/max(.13*vHalf.x,.6*unit),core=exp(-spot*spot),fall=clamp(1.-r/(vHalf.x+.5),0.,1.);
    a=min(1.,core+HALO*fall*fall*fall);
    rgb=mix(rgb,vec3(1.),core*.55);
  }
  a*=vColor.a;
  if(a<.02)discard;
  gl_FragColor=vec4(rgb,a);
}`;

export function createHullLights(scene){
  const layouts=new Map(),bound=new WeakMap(),broken=new WeakSet();
  const data=new Float32Array(MAX_LIGHTS*16);
  const point=new Vector3(),normal=new Vector3(),forward=new Vector3();
  let mesh=null,material=null,count=0,failed=false,hulls=0;

  function build(){
    mesh=new Mesh('hull lights',scene);
    const quad=new VertexData();
    quad.positions=[-1,-1,0,1,-1,0,1,1,0,-1,1,0];quad.indices=[0,1,2,0,2,3];
    quad.applyToMesh(mesh);
    material=new ShaderMaterial('hull lights',scene,{vertexSource:vertexShader,fragmentSource:fragmentShader},
      {attributes:['position'],uniforms:['viewProjection','eye','screen','focal','unit'],defines:['#define HALO 0.6'],needAlphaBlending:true});
    material.alphaMode=Constants.ALPHA_ADD;material.disableDepthWrite=true;material.backFaceCulling=false;
    mesh.material=material;mesh.isPickable=false;mesh.alwaysSelectAsActiveMesh=true;mesh.doNotSyncBoundingInfo=true;
    mesh.thinInstanceSetBuffer('matrix',data,16,false);
    mesh.thinInstanceCount=1;
    // Compiled before the first big ship comes into view.
    material.forceCompilation(mesh,null,{useInstances:true});
    mesh.thinInstanceCount=0;mesh.setEnabled(false);
  }

  // The meshes of one ship that are solid hull, keyed by material, size and order so every ship of a hull matches
  // (mesh names can carry the ship's own name).
  function solidParts(root){
    const parts=new Map(),seen=new Map();
    for(const child of root.getChildMeshes(false)){
      const m=child.material;
      if(!m || notHull.test(child.name) || notHull.test(m.name??'') || m.alpha<1 || m.disableDepthWrite || child.billboardMode ||
        !child.getTotalVertices())continue;
      const kind=(m.name??'')+':'+child.getTotalVertices(),n=seen.get(kind)??0;seen.set(kind,n+1);
      parts.set(kind+'#'+n,child);
    }
    return parts;
  }

  function layoutFor(hullId,root,parts){
    let lights=layouts.get(hullId);
    if(lights)return lights;
    const toRoot=Matrix.Invert(root.computeWorldMatrix(true)),soup=[],local=new Map();
    for(const [key,child] of parts){
      const positions=child.getVerticesData('position'),indices=child.getIndices();
      if(!positions || !indices)continue;
      const matrix=child.computeWorldMatrix(true).multiply(toRoot),out=new Float32Array(positions.length);
      for(let i=0;i<positions.length;i+=3){
        Vector3.TransformCoordinatesFromFloatsToRef(positions[i],positions[i+1],positions[i+2],matrix,point);
        point.toArray(out,i);
      }
      soup.push({key,positions:out,indices,bare:/ freight$/.test(child.name)});local.set(key,Matrix.Invert(matrix));
    }
    // Stored in each part's own frame, so a light on a turning section turns with it.
    lights=layoutLights(LIGHT_PLANS[hullId],soup).map(light=>{
      const inverse=local.get(light.key);
      return {...light,p:Vector3.TransformCoordinates(Vector3.FromArray(light.p),inverse),
        n:light.n && Vector3.TransformNormal(Vector3.FromArray(light.n),inverse).normalize()};
    });
    layouts.set(hullId,lights);
    return lights;
  }

  function add(hullId,root,frame){
    let entry=bound.get(root);
    if(!entry){
      // One new hull layout a frame: casting the rays takes a few milliseconds.
      if(!layouts.has(hullId) && frame.built)return;
      const parts=solidParts(root);
      if(!parts.size)return;
      if(!layouts.has(hullId))frame.built=true;
      const lights=layoutFor(hullId,root,parts);
      entry={hullId,lights:lights.filter(l=>parts.has(l.key)).map(l=>({light:l,part:parts.get(l.key)}))};
      bound.set(root,entry);
    }
    const {camera,seconds,reduced}=frame,eye=camera.globalPosition,cut=transitPlane(root);
    const phase=(root.uniqueId*.618)%1,unit=frame.unit;
    Vector3.TransformNormalFromFloatsToRef(0,0,1,root.getWorldMatrix(),forward);forward.normalize();
    hulls++;
    for(const {light,part} of entry.lights){
      if(count>=MAX_LIGHTS)return;
      // A shed cargo pod or a hidden section takes its lights with it.
      if(part.isDisposed() || !part.isEnabled())continue;
      const window=light.kind==='window';
      const level=lightLevel(light.kind,seconds,window?0:phase+(light.kind==='strobe'?light.seed*.15:0),reduced);
      if(level<=0)continue;
      const world=part.getWorldMatrix();
      Vector3.TransformCoordinatesToRef(light.p,world,point);
      // The half of a ship that is still behind a gate or vortex mouth is not drawn, and neither are its lights.
      if(point.x*cut[0]+point.y*cut[1]+point.z*cut[2]+cut[3]>0)continue;
      const fade=distanceFade(light.kind,Vector3.Distance(point,eye),light.fine||light.side);
      if(fade<=0)continue;
      if(light.n){
        Vector3.TransformNormalToRef(light.n,world,normal);normal.normalize();
        // The far flank is out of sight and must not use up the budget.
        if(normal.x*(eye.x-point.x)+normal.y*(eye.y-point.y)+normal.z*(eye.z-point.z)<=0)continue;
      }
      const o=count++*16;
      data[o]=point.x;data[o+1]=point.y;data[o+2]=point.z;data[o+3]=light.size;
      data[o+4]=light.color[0];data[o+5]=light.color[1];data[o+6]=light.color[2];data[o+7]=level*fade;
      if(light.n)normal.toArray(data,o+8);
      else data.fill(0,o+8,o+11);
      data[o+11]=(window?WINDOW_PX[0]:NAV_PX[0])*unit;
      if(window)forward.toArray(data,o+12);else data.fill(0,o+12,o+15);
      data[o+15]=(window?WINDOW_PX[1]:NAV_PX[1])*unit;
    }
  }

  function guarded(hullId,root,frame){
    if(broken.has(root))return;
    try{add(hullId,root,frame);}
    catch(error){broken.add(root);console.warn('Hull lights skipped for '+hullId,error);}
  }
  const shown=root=>root && !root.isDisposed() && root.isEnabled() && !root.metadata?.farHidden;

  return {
    frame({high,groups,camera,seconds,reduced=false}){
      count=0;hulls=0;
      if(!high || failed){mesh?.setEnabled(false);return;}
      try{
        if(!mesh)build();
        const unit=Math.max(1,scene.getEngine().getRenderHeight()/720);
        const frame={camera,seconds,reduced,unit,built:false};
        for(const [rows,roots] of groups)for(const ship of rows??[]){
          if(!LIGHT_PLANS[ship.hullId] || !lightsPowered(ship))continue;
          const root=roots.get(ship.id);
          if(shown(root))guarded(ship.hullId,root,frame);
        }
        mesh.thinInstanceCount=count;
        mesh.setEnabled(count>0);
        if(!count)return;
        mesh.thinInstanceBufferUpdated('matrix');
        const engine=scene.getEngine(),height=engine.getRenderHeight();
        material.setVector3('eye',camera.globalPosition);
        material.setFloat('focal',height/(2*Math.tan(camera.fov/2)));
        material.setVector2('screen',{x:engine.getRenderWidth(),y:height});
        material.setFloat('unit',frame.unit);
      }catch(error){failed=true;mesh?.setEnabled(false);console.warn('Hull lights switched off',error);}
    },
    stats:()=>({lights:count,hulls,layouts:layouts.size}),
    dispose(){mesh?.dispose();material?.dispose();mesh=null;material=null;layouts.clear();count=0;},
  };
}
