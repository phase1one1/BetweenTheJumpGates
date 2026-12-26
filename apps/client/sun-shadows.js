import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {ECLIPSE_LIGHT_LAYER} from './render-layers.mjs';
import {transitPlane} from './transit-plane.mjs';
import {MAP_SIZE,RANGES,lightFrame,dot,fitMaps,castsInto,localCut} from './sun-shadow-fit.mjs';

// Sunlight blocked by hulls and stations, High quality only. Four depth maps share one texture: the pilot's own hull,
// then three boxes ahead of the camera, each about five times wider than the last. Only the sun's contribution is
// dimmed. Skylight, planet bounce, lamps and emissions stay as they are.
const PLUGIN='Sun shadows',COUNT=RANGES.length,SIDE=2,ATLAS=MAP_SIZE*SIDE;
const UMBRA=.06; // sunlight left in full shadow
const RESCAN=45; // frames between checks of a root for new or replaced meshes
const LINGER=240; // frames the maps outlive a switch to a lower quality
const MAX_DRAWS=1600; // for all maps in one frame
const notSolid=/(plume|exhaust|jet|beam|shot|impact|flash|haze|shield|scorch|vapor|smoke|particle|halo|trail|aura|plasma|decal)/i;

const views=new WeakMap(); // scene -> shared state read by its plugins
const solid=material=>material?.getClassName?.()==='StandardMaterial' && material.shaderLanguage===0 &&
  !material.disableLighting && !material.useAlphaFromDiffuseTexture && !material.disableDepthWrite && material.alpha>=1;

class SunShadow extends MaterialPluginBase{
  constructor(material){
    super(material,PLUGIN,186,{SUNSHADOW:false});
    this.registerForExtraEvents=true;
    this.doNotSerialize=true;
    this._enable(true);
  }
  getClassName(){return 'SunShadowReceiver';}
  prepareDefines(defines,scene,mesh){
    const view=views.get(scene);
    defines.SUNSHADOW=!!(view?.probes?view.probes.has(mesh):view?.on);
  }
  getSamplers(samplers){samplers.push('sunDepth');}
  getUniforms(){return {externalUniforms:['sunOrigin','sunRight','sunUp','sunRay','sunMaps','sunFloor']};}
  hardBindForSubMesh(buffer,scene,engine,subMesh){
    const view=views.get(scene),effect=subMesh.effect;
    if(!view?.target || !effect)return;
    // Other cameras (the target card, hyperspace) keep their plain lighting.
    const live=view.live && scene.activeCamera===view.camera,stamp=live?view.stamp:-1;
    effect.setDepthStencilTexture('sunDepth',view.target);
    if(view.bound.get(effect)!==stamp){
      view.bound.set(effect,stamp);
      const o=view.origin;
      effect.setFloat4('sunOrigin',o.x,o.y,o.z,live?1:0);
      if(live){
        const {right,up,sun}=view.frame;
        effect.setFloat3('sunRight',right[0],right[1],right[2]);
        effect.setFloat3('sunUp',up[0],up[1],up[2]);
        effect.setFloat3('sunRay',sun[0],sun[1],sun[2]);
        effect.setFloatArray4('sunMaps',view.maps);
      }
    }
    // A planet's umbra has already removed most of the sun. Both kinds of shade meet at the same floor.
    effect.setFloat('sunFloor',subMesh.getMesh().layerMask&ECLIPSE_LIGHT_LAYER?UMBRA/view.exposure:UMBRA);
  }
  getCustomCode(stage){
    if(stage!=='fragment')return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:`#if defined(SUNSHADOW) && defined(DIRLIGHT0)
uniform highp sampler2DShadow sunDepth;
uniform vec4 sunOrigin,sunMaps[${COUNT}];
uniform vec3 sunRight,sunUp,sunRay;
uniform float sunFloor;
// Hard sunlight: highlight compression, then skylight left on faces turned away, skylight left in cast shade, rim left in shade.
const vec4 hardSun=vec4(.34,.68,.38,.65);
const float sunGain=1.3;
float skyOpen=1.,sunSeen=1.;
float sunTap(vec2 at,float depth){return texture(sunDepth,vec3(at/${ATLAS}.,depth));}
// Nine bilinear comparisons cover a smooth five-texel tent.
float sunFilter(vec2 at,float depth){
  vec2 base=floor(at+.5),f=at+.5-base;
  base-=.5;
  vec2 w0=4.-3.*f,w2=1.+3.*f;
  vec2 a=base+(3.-2.*f)/w0-2.,b=base+(3.+f)/7.,c=base+f/w2+2.;
  return (w0.y*(w0.x*sunTap(a,depth)+7.*sunTap(vec2(b.x,a.y),depth)+w2.x*sunTap(vec2(c.x,a.y),depth))
    +7.*(w0.x*sunTap(vec2(a.x,b.y),depth)+7.*sunTap(b,depth)+w2.x*sunTap(vec2(c.x,b.y),depth))
    +w2.y*(w0.x*sunTap(vec2(a.x,c.y),depth)+7.*sunTap(vec2(b.x,c.y),depth)+w2.x*sunTap(c,depth)))/144.;
}
float sunReach(vec3 world,vec3 facing){
  vec3 face=cross(dFdx(world),dFdy(world));
  face*=(dot(face,facing)<0.?-1.:1.)/max(length(face),1e-9);
  float slope=dot(face,sunRay);
  vec3 q=world-sunOrigin.xyz;
  vec3 p=vec3(dot(q,sunRight),dot(q,sunUp),dot(q,sunRay));
  vec3 n=vec3(dot(face,sunRight),dot(face,sunUp),slope)*sqrt(max(0.,1.-slope*slope));
  float lit=1.,open=1.;
  for(int i=0;i<${COUNT};i++){
    vec4 m=sunMaps[i];
    vec3 r=(p-m.xyz)/m.w;
    float edge=max(max(abs(r.x),abs(r.y)),abs(r.z));
    if(edge>.98)continue;
    float texel=m.w*${(2/MAP_SIZE).toFixed(10)};
    // Lift the sample off its own face by the filter's reach at this slope.
    r+=(n*2.9-vec3(0.,0.,.5))*texel/m.w;
    vec2 at=(clamp(r.xy,-.994,.994)*.5+.5+vec2(i&1,i>>1))*${MAP_SIZE}.;
    float part=open*(1.-smoothstep(i==${COUNT-1}?.72:.86,.98,edge));
    lit-=part*(1.-sunFilter(at,r.z*.5+.5));
    open-=part;
    if(open<.01)break;
  }
  return lit;
}
#endif`,
      // The sun occupies slot zero. Amend only its result, as gate-crossing.js does.
      '!info=computeLighting\\([^;]*?diffuse0\\.rgb[^;]*?;':`$0
#if defined(SUNSHADOW) && defined(DIRLIGHT0)
if(sunOrigin.w>0.){
  float sunlit=sunReach(vPositionW,normalW);
  float facing=-dot(normalW,sunRay);
  sunSeen=sunlit*smoothstep(-.02,.22,facing);
  // Distant craft keep their skylight, so an unlit hull is never harder to find.
  sunSeen=mix(sunSeen,1.,smoothstep(700.,1900.,length(vPositionW-sunOrigin.xyz)));
  skyOpen=mix(mix(hardSun.y,hardSun.z,smoothstep(-.15,.25,facing)),1.,sunSeen);
  #if defined(HULLCUTINSTANCE) && defined(INSTANCES)
  sunlit=mix(min(1.,sunFloor/max(keyExposure,.05)),1.,sunlit);
  #else
  sunlit=mix(min(1.,sunFloor),1.,sunlit);
  #endif
  info.diffuse*=sunlit*sunGain;
  #ifdef SPECULARTERM
  info.specular*=sunlit;
  #endif
}
#endif`,
      // Whatever hides the sun also hides part of the sky and of the planet's glow. Blast lights are points and stay whole.
      '!info=computeLighting\\([^;]*?diffuse2\\.rgb[^;]*?;':`$0
#if defined(SUNSHADOW) && defined(DIRLIGHT0) && defined(DIRLIGHT2)
info.diffuse*=skyOpen;
#endif`,
      '!info=computeHemisphericLighting\\([^;]*?diffuse1\\.rgb[^;]*?;':`$0
#if defined(SUNSHADOW) && defined(DIRLIGHT0)
info.diffuse*=skyOpen;
#endif`
    };
  }
}

/** Give every solid lit material under a node the receiver. Materials are shared, so most calls add nothing. */
export function receiveSunShadows(root){
  for(const mesh of root.getChildMeshes(false)){
    const material=mesh.material;
    if(solid(material) && !material.pluginManager?.getPlugin(PLUGIN)){
      const receiver=new SunShadow(material);
      views.get(material.getScene())?.receive(receiver,material);
    }
  }
}
/** Shader warmup compiles the shaded variant for these meshes in its own scene, which has no maps and draws nothing. */
export function warmSunShadows(scene,meshes){views.set(scene,{probes:new Set(meshes),receive(){}});}

const vertex=`precision highp float;
attribute vec3 position;
uniform mat4 place;
uniform vec4 cut;
varying float hidden;
void main(){
  hidden=dot(vec4(position,1.),cut);
  gl_Position=place*vec4(position,1.);
  // A caster beyond the sunward end of the box still shades what lies inside it.
  gl_Position.z=max(gl_Position.z,-1.);
}`;
const fragment=`precision highp float;
varying float hidden;
void main(){if(hidden>0.)discard;gl_FragColor=vec4(1.);}`;

export function createSunShadows(scene,camera){
  const engine=scene.getEngine(),receivers=new Set(),roots=new Map(),casters=[]; // caster rows are reused, `count` are current
  const maps=RANGES.map(()=>({})),place=new Float32Array(16),cut=new Float32Array(4),noCut=new Float32Array([0,0,0,-1]);
  const forward=Vector3.Zero(),axis=Vector3.Forward();
  const view={on:false,live:false,camera,target:null,stamp:0,origin:Vector3.Zero(),frame:null,maps:new Float32Array(COUNT*4),exposure:1,
    bound:new WeakMap(),
    receive(receiver,material){receivers.add(material);material.onDisposeObservable.addOnce(()=>receivers.delete(material));}};
  views.set(scene,view);
  let depth=null,count=0,tick=0,offAt=0,failed=false,subject=null,sunX,sunY,sunZ,draws=0,triangles=0;

  function rebuild(root,entry){
    entry.at=tick+RESCAN;
    receiveSunShadows(root);
    entry.meshes=root.getChildMeshes(false).filter(mesh=>solid(mesh.material) &&
      !mesh.billboardMode && !mesh.hasThinInstances && mesh.getTotalVertices()>0 && mesh.subMeshes?.length && !notSolid.test(mesh.name));
  }
  function track(root){
    let entry=roots.get(root);
    if(!entry){
      entry={at:0,meshes:[],seen:0,radius:0};
      roots.set(root,entry);
      root.onDisposeObservable.addOnce(()=>roots.delete(root));
    }
    if(tick>=entry.at){
      rebuild(root,entry);
      entry.at+=roots.size%11; // spread the rescans of a fleet that arrived together
    }
    entry.seen=tick;
    return entry;
  }
  function release(){view.target?.dispose();view.target=null;}
  function setOn(on){
    if(view.on===on)return;
    if(on && !view.target){
      view.target=new RenderTargetTexture('sun shadow maps',ATLAS,scene,{generateMipMaps:false,generateDepthBuffer:false,noColorAttachment:true});
      view.target.createDepthStencilTexture(Constants.LEQUAL,true,false,1,Constants.TEXTUREFORMAT_DEPTH32_FLOAT);
      depth??=engine.createEffect({vertexSource:vertex,fragmentSource:fragment},{attributes:['position'],uniformsNames:['place','cut'],uniformBuffersNames:[],samplers:[],defines:'',fallbacks:null,onCompiled:null,onError:(_,error)=>fail(error)},engine);
    }else if(!on){
      // Babylon keeps drawing with the old shader until the plain one has compiled, and that shader needs its map.
      offAt=tick;view.live=false;roots.clear();casters.length=0;
    }
    view.on=on;
    for(const material of receivers)material.markAsDirty(Material.MiscDirtyFlag);
  }
  // One failure turns the effect off for the session and leaves the ordinary lighting.
  function fail(error){
    if(failed)return;
    failed=true;console.warn('Sun shadows are off',error);
  }

  function gather(){
    count=0;
    const {right,up,sun}=view.frame;
    for(const [root,entry] of roots){
      if(entry.seen!==tick){if(tick-entry.seen>600)roots.delete(root);continue;}
      const plane=root.gateCut||root.vortexCut?transitPlane(root):null;
      for(const mesh of entry.meshes){
        if(mesh.isDisposed() || !mesh.isVisible || mesh.visibility<1 || !mesh.layerMask || !solid(mesh.material) || !mesh.isEnabled())continue;
        const {centerWorld:c,radiusWorld:radius}=mesh.getBoundingInfo().boundingSphere;
        const row=casters[count]??=({});count++;
        row.mesh=mesh;row.plane=plane;row.radius=radius;row.x=dot(right,c);row.y=dot(up,c);row.z=dot(sun,c);
      }
    }
  }
  function draw({mesh,plane},map){
    const w=mesh.getWorldMatrix().m,source=mesh.isAnInstance?mesh.sourceMesh:mesh;
    const {right,up,sun}=view.frame,s=1/map.range;
    for(let c=0;c<4;c++){
      const x=w[c*4],y=w[c*4+1],z=w[c*4+2],t=c===3?1:0;
      place[c*4]=(right[0]*x+right[1]*y+right[2]*z-t*map.x)*s;
      place[c*4+1]=(up[0]*x+up[1]*y+up[2]*z-t*map.y)*s;
      place[c*4+2]=(sun[0]*x+sun[1]*y+sun[2]*z-t*map.z)*s;
      place[c*4+3]=t;
    }
    if(plane)localCut(plane,w,cut);
    depth.setMatrices('place',place);
    const hidden=plane?cut:noCut;
    depth.setFloat4('cut',hidden[0],hidden[1],hidden[2],hidden[3]);
    source._bind(source.subMeshes[0],depth,Material.TriangleFillMode,false);
    for(const part of source.subMeshes){
      if(source.isUnIndexed)engine.drawArraysType(Material.TriangleFillMode,part.verticesStart,part.verticesCount);
      else engine.drawElementsType(Material.TriangleFillMode,part.indexStart,part.indexCount);
      triangles+=part.indexCount/3;
    }
    draws++;
  }
  function render(){
    view.live=false;draws=triangles=0;
    if(!view.on || !subject || failed || !depth?.isReady())return;
    const previous=engine._currentRenderTarget,viewport=engine.currentViewport;
    try{
      if(!view.frame || sunX!==subject.key.x || sunY!==subject.key.y || sunZ!==subject.key.z){
        ({x:sunX,y:sunY,z:sunZ}=subject.key);
        view.frame=lightFrame(subject.key);
      }
      const {root}=subject,own=root && roots.get(root),eye=camera.globalPosition;
      camera.getDirectionToRef(axis,forward);
      if(own && !own.radius){const box=root.getHierarchyBoundingVectors(true,mesh=>own.meshes.includes(mesh));own.radius=Math.min(200,Vector3.Distance(box.min,box.max)/2);}
      fitMaps(view.frame,eye,forward,own?root.position:null,own?own.radius:0,maps);
      gather();
      engine.bindFramebuffer(view.target.renderTarget,0,undefined,undefined,true);
      engine.enableEffect(depth);
      engine.setState(false,0,true);
      engine.setAlphaMode(Constants.ALPHA_DISABLE);
      engine.setDepthBuffer(true);engine.setDepthWrite(true);engine.setDepthFunctionToLessOrEqual();
      engine.clear(null,false,true,false);
      const o=view.origin.copyFrom(eye),{right,up,sun}=view.frame;
      const ox=dot(right,o),oy=dot(up,o),oz=dot(sun,o);
      for(let i=0;i<COUNT;i++){
        const map=maps[i];
        engine.setViewport({x:(i%SIDE)/SIDE,y:Math.floor(i/SIDE)/SIDE,width:1/SIDE,height:1/SIDE},ATLAS,ATLAS);
        for(let n=0;n<count && draws<MAX_DRAWS;n++){
          const caster=casters[n];
          if(castsInto(map,caster.x,caster.y,caster.z,caster.radius))draw(caster,map);
        }
        view.maps.set([map.x-ox,map.y-oy,map.z-oz,map.range],i*4);
      }
      view.stamp++;view.live=true;
    }catch(error){fail(error);}
    finally{
      if(casters.length>count)casters.length=count; // let go of ships that have left
      engine.setState(true);
      if(viewport)engine.setViewport(viewport);
      if(previous)engine.bindFramebuffer(previous);else engine.restoreDefaultFramebuffer();
      scene.resetCachedMaterial();
    }
  }
  // Babylon also announces render targets once per frame before it has moved the meshes. Draw only after this
  // camera's own mesh evaluation: world matrices are fresh and none of its picture exists yet.
  let moved=false;
  const evaluated=scene.onAfterActiveMeshesEvaluationObservable.add(()=>{moved=scene.activeCamera===camera;});
  const observer=scene.onBeforeRenderTargetsRenderObservable.add(()=>{if(moved){moved=false;render();}});

  return {
    /** A root gained meshes: give them the receiver now and collect them as casters on the next frame. */
    attach(root){receiveSunShadows(root);const entry=roots.get(root);if(entry)entry.at=0;},
    /** Once a frame before scene.render(). `active` is false in hyperspace; `groups` are iterables of ship and scenery roots. */
    frame({high,active,root,key,exposure,groups}){
      setOn(!!high && !failed && engine.webGLVersion>1);
      subject=null;tick++;
      if(!view.on && view.target && tick-offAt>LINGER)release();
      if(!view.on || !active)return;
      view.exposure=Math.max(.05,exposure);
      for(const group of groups)for(const node of group)if(node && !node.isDisposed() && node.isEnabled())track(node);
      subject={root:root?.isEnabled()?root:null,key:key.direction};
    },
    stats:()=>({on:view.on,live:view.live,draws,triangles:Math.round(triangles),roots:roots.size,receivers:receivers.size}),
    dispose(){scene.onBeforeRenderTargetsRenderObservable.remove(observer);scene.onAfterActiveMeshesEvaluationObservable.remove(evaluated);release();roots.clear();view.on=view.live=false;views.delete(scene);depth?.dispose();depth=null;receivers.clear();},
  };
}
