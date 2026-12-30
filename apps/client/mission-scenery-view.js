// What missions add to the picture, from the pilot's own snapshot (packages/sim/mission-scenery.mjs): port lights, a tow line, craft cutting into a hull, shots that
// fall from above, a battle far away, and Shadow ships that fade out when they leave. Nothing is built before it is first needed.
//   sync(state,seconds,roots) after the ships are placed, frame(seconds,reduced) each frame, dispose().
import {createPortLightsView} from './port-lights-view.js';
import {createHullCutView} from './hull-cut-view.js';
import {createShadowFade} from './shadow-fade.js';
import {cloneWreckTree} from './capital-breakup.js';
import {FALL_AFTER,MAX_FALLING} from '../../packages/sim/scenery-rules.mjs';
import {createDistantBattleView} from './distant-battle-view.js';
import {createDebrisFrontView} from './debris-front-view.js';

const clamp=value=>Math.max(0,Math.min(1,value));
export function createMissionSceneryView(B,scene,{pilotModel,shipModel}){
  let glow;
  const glowTexture=()=>{
    if(glow)return glow;
    glow=new B.DynamicTexture('mission light glow',{width:128,height:128},scene,true);
    const ctx=glow.getContext(),gradient=ctx.createRadialGradient(64,64,0,64,64,64);
    for(const [stop,alpha] of [[0,1],[.12,.72],[.3,.28],[.6,.07],[1,0]])gradient.addColorStop(stop,'rgba(255,255,255,'+alpha+')');
    ctx.clearRect(0,0,128,128);ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);glow.update();glow.hasAlpha=true;return glow;
  };
  const material=(name,color,additive=true)=>{
    const mat=new B.StandardMaterial(name,scene);mat.disableLighting=true;mat.diffuseColor=B.Color3.Black();mat.specularColor=B.Color3.Black();mat.emissiveColor=B.Color3.FromHexString(color);
    mat.backFaceCulling=false;if(additive){mat.alphaMode=B.Engine.ALPHA_ADD;mat.disableDepthWrite=true;mat.alpha=.999;}
    return mat;
  };
  const lights=createPortLightsView(B,scene,{glowTexture}),fade=createShadowFade({modelFor:shipModel,cloneTree:cloneWreckTree}),battle=createDistantBattleView(B,scene,{glowTexture,material}),cuts=createHullCutView(B,scene,{shipModel,glowTexture,material}),front=createDebrisFrontView(B,scene);

  // The tow line: a cable from the pilot's stern to the towed ship, with a clamp of light at each end.
  let tows=[],towKit;const towMeshes=new Map();
  function towMesh(id){
    towKit??={cable:material('tow cable','#8b969d',false),sheath:material('tow line light','#5d7f92'),clamp:Object.assign(material('tow clamp','#b9d3df'),{opacityTexture:glowTexture()})};
    let entry=towMeshes.get(id);if(entry)return entry;
    const rod=(name,width,mat)=>{const mesh=B.MeshBuilder.CreateCylinder(name,{diameter:width,height:1,tessellation:8},scene);mesh.bakeTransformIntoVertices(B.Matrix.RotationX(Math.PI/2));mesh.material=mat;mesh.isPickable=false;return mesh;};
    const end=()=>{const mesh=B.MeshBuilder.CreateDisc('tow clamp',{radius:1,tessellation:20},scene);mesh.material=towKit.clamp;mesh.billboardMode=B.Mesh.BILLBOARDMODE_ALL;mesh.isPickable=false;return mesh;};
    entry={cable:rod('tow cable',.42,towKit.cable),sheath:rod('tow line light',1,towKit.sheath),ends:[end(),end()]};
    towMeshes.set(id,entry);return entry;
  }
  const allOf=entry=>[entry.cable,entry.sheath,...entry.ends];
  function drawTows(seconds,reduced){
    for(const {id,by} of tows){
      const ship=shipModel(id),pilot=pilotModel(by),entry=towMesh(id),shown=!!ship&&!!pilot;
      for(const mesh of allOf(entry))mesh.setEnabled(shown);
      if(!shown)continue;
      const from=pilot.position,to=ship.position,span=B.Vector3.Distance(from,to);if(span<2){for(const mesh of allOf(entry))mesh.setEnabled(false);continue;}
      const way=to.subtract(from).scale(1/span),far=to.subtract(way.scale(Math.min(span*.4,18))),near=from.add(way.scale(Math.min(span*.2,6))),length=B.Vector3.Distance(near,far);
      for(const mesh of [entry.cable,entry.sheath]){mesh.position.copyFrom(near.add(far).scale(.5));mesh.scaling.set(1,1,length);mesh.lookAt(far);}
      entry.sheath.visibility=reduced?.22:.2+.06*Math.sin(seconds*3);
      entry.ends[0].position.copyFrom(near);entry.ends[1].position.copyFrom(far);entry.ends[0].scaling.setAll(3);entry.ends[1].scaling.setAll(5);
    }
  }
  function syncTows(state){
    tows=(state.traffic??[]).filter(row=>row.towedBy).map(row=>({id:row.id,by:row.towedBy}));
    for(const [id,entry] of towMeshes)if(!tows.some(tow=>tow.id===id)){for(const mesh of allOf(entry))mesh.dispose();towMeshes.delete(id);}
  }

  // Falling fire: a thin line that brightens while it warns inside a soft haze as wide as its reach, then the shot running down it and a fading
  // trail. Haze and shot are upright strips that turn to the camera, with soft edges, so a pilot inside the reach still sees out.
  let fall,fallRow,fallAt=0;
  function buildFall(){
    const soft=new B.DynamicTexture('falling fire strip',{width:128,height:4},scene,true),ctx=soft.getContext(),gradient=ctx.createLinearGradient(0,0,128,0);
    for(const [stop,alpha] of [[0,0],[.25,.1],[.42,.45],[.5,1],[.58,.45],[.75,.1],[1,0]])gradient.addColorStop(stop,'rgba(255,255,255,'+alpha+')');
    ctx.clearRect(0,0,128,4);ctx.fillStyle=gradient;ctx.fillRect(0,0,128,4);soft.update();soft.hasAlpha=true;
    const strip=(name,color)=>Object.assign(material(name,color),{opacityTexture:soft});
    const line=material('fire warning line','#ff8a3c'),haze=strip('fire warning haze','#ff5a1f'),trail=strip('falling fire trail','#ff9a3c'),bolt=strip('falling fire','#fff0cf'),glowMat=Object.assign(material('falling fire glow','#ffa04a'),{opacityTexture:glowTexture()});
    const upright=(name,mat)=>{const mesh=B.MeshBuilder.CreatePlane(name,{size:1},scene);mesh.billboardMode=B.Mesh.BILLBOARDMODE_Y;mesh.material=mat;mesh.isPickable=false;mesh.setEnabled(false);return mesh;};
    const rod=()=>{const mesh=B.MeshBuilder.CreateCylinder('fire warning line',{diameter:1,height:1,tessellation:8},scene);mesh.material=line;mesh.isPickable=false;mesh.setEnabled(false);return mesh;};
    fall={soft,materials:[line,haze,trail,bolt,glowMat],slots:Array.from({length:MAX_FALLING},()=>{const flash=B.MeshBuilder.CreateDisc('falling fire glow',{radius:1,tessellation:24},scene);
      flash.material=glowMat;flash.billboardMode=B.Mesh.BILLBOARDMODE_ALL;flash.isPickable=false;flash.setEnabled(false);
      return {line:rod(),haze:upright('fire warning haze',haze),trail:upright('falling fire trail',trail),bolt:upright('falling fire',bolt),flash};})};
  }
  function drawFall(seconds,reduced){
    const eye=scene.activeCamera?.globalPosition,shots=fallRow?.shots??[],since=Math.min(.35,seconds-fallAt);
    fall.slots.forEach((slot,i)=>{
      const shot=shots[i],left=shot?shot[3]-since:-9,shown=!!shot&&left>-FALL_AFTER;
      if(!shown){for(const mesh of Object.values(slot))mesh.setEnabled(false);return;}
      const [,x,z]=shot,{top,bottom,reach,warn}=fallRow,height=top-bottom,middle=(top+bottom)/2,near=clamp(1-left/warn),after=clamp(-left/FALL_AFTER);
      const put=(mesh,y,length,width,visibility)=>{mesh.position.set(x,y,z);mesh.scaling.set(width,length,width);mesh.visibility=visibility;mesh.setEnabled(visibility>.01);};
      const beat=reduced?1:.86+.14*Math.sin(seconds*(14+20*near));
      const clear=eye?clamp((Math.hypot(eye.x-x,eye.z-z)-reach*.6)/(reach*2)):1;// the haze thins out round a camera that is in it
      const far=eye?Math.hypot(eye.x-x,eye.z-z):1000;
      put(slot.line,middle,height,Math.min(1.6+2.6*near,far*.008),left>0?(.4+.6*near)*beat:0);
      put(slot.haze,middle,height,reach*2.4,left>0?(.12+.3*near)*beat*clear:0);
      // The shot itself comes down in the last third of a second and leaves its trail burning.
      const run=clamp(1-left/.34),head=left>0?top-height*run:bottom;
      put(slot.bolt,(top+head)/2,Math.max(1,top-head),left>0?26:26*(1-after)+2,run>0?(left>0?1:(1-after)**1.5):0);
      put(slot.trail,(top+head)/2,Math.max(1,top-head),reach*2,run>0?(left>0?.75:.75*(1-after)**1.2)*Math.max(.25,clear):0);
      slot.flash.position.set(x,Math.max(bottom,head),z);slot.flash.scaling.setAll(150);slot.flash.visibility=left>0&&run>0?1:0;slot.flash.setEnabled(left>0&&run>0);
    });
  }
  return {
    sync(state,seconds){
      lights.sync(state,seconds);fade.sync(state,seconds);syncTows(state);battle.sync(state,seconds);cuts.sync(state,seconds);
      if(state.debrisFront||front.active())front.sync(state.debrisFront??null,seconds,state.systemId);
      fallRow=state.fallingFire??null;fallAt=seconds;
      if(fallRow&&!fall)buildFall();
    },
    frame(seconds,reduced){
      if(lights.active())lights.frame(seconds);
      if(fade.active())fade.frame(seconds);
      if(cuts.active())cuts.frame(seconds,reduced);
      if(tows.length)drawTows(seconds,reduced);
      if(fall)drawFall(seconds,reduced);
      if(front.active())front.frame(seconds,reduced);
      battle.frame(seconds,reduced);
    },
    dispose(){
      lights.dispose();fade.dispose();battle.dispose();cuts.dispose();front.dispose();
      for(const entry of towMeshes.values())for(const mesh of allOf(entry))mesh.dispose();towMeshes.clear();
      if(towKit)for(const mat of Object.values(towKit))mat.dispose(false,false);
      if(fall){for(const slot of fall.slots)for(const mesh of Object.values(slot))mesh.dispose();for(const mat of fall.materials)mat.dispose(false,false);fall.soft.dispose();}
      glow?.dispose();towKit=fall=glow=undefined;tows=[];
    },
  };
}
