// The scripted cripple (packages/sim/mission-cripple.mjs, chapter 4.3). Two inputs from the pilot's own snapshot:
//   state.traffic[].crippled   true on a crippled ship (lights out, hull-scorches.js handles physical damage)
//   state.traffic[].unlit      true on a ship lying dark on purpose (spawn field `unlit`): the same dimming, no damage
//   state.crippleBeams         [{id, from:[x,y,z], to:[x,y,z], progress 0..1}]  the one heavy beam that cripples the ward (cosmetic, no damage)
// `modelFor(shipId)` returns a ship's client root (a TransformNode with child meshes). A crippled ship's materials lose their emissive light (the
// originals are kept and put back if it ever stops being crippled), avoiding shared effect materials. At most
// MAX_SHIPS ships and MAX_BEAMS beams are drawn; all meshes come from small pools built on first use and disposed with the view.
import {releaseBombSwarm} from './shadow-planet-killer.js';
import {ancientBeamFrame} from './ancient-optics.mjs';
import {createShadowCloudView} from './shadow-cloud-view.js';
import {createDeathCloudMissiles} from './death-cloud-missile.js';
const MAX_SHIPS=4,MAX_UNLIT=12,MAX_BEAMS=4;
const clamp=value=>Math.max(0,Math.min(1,value));

export function createCrippleView(B,scene,{modelFor}){
  const materials=[],textures=[],meshes=[];
  const dimmed=new Map();// material -> {color, intensity, texture, diffuse?}
  const decorated=new Map();// ship id -> {root}
  const clouds=new Map();
  const shadowCloud=createShadowCloudView(B,scene,modelFor);
  let beamSlots=null,beams=[],beamsAt=0,flameMaterial,contactMaterial,deathMissiles;
  const missileView=()=>deathMissiles??=createDeathCloudMissiles(B,scene);

  const radial=(name,stops)=>{
    const texture=new B.DynamicTexture(name,{width:64,height:64},scene,true),ctx=texture.getContext(),gradient=ctx.createRadialGradient(32,32,0,32,32,32);
    for(const [at,color] of stops)gradient.addColorStop(at,color);
    ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);texture.update();texture.hasAlpha=true;textures.push(texture);return texture;
  };
  function additive(name,color,texture){
    const mat=new B.StandardMaterial(name,scene);
    mat.disableLighting=true;mat.diffuseColor=B.Color3.Black();mat.backFaceCulling=false;mat.disableDepthWrite=true;
    if(texture){mat.emissiveTexture=texture;mat.opacityTexture=texture;mat.emissiveColor=B.Color3.Black();}else mat.emissiveColor=B.Color3.FromHexString(color);
    mat.alphaMode=B.Engine.ALPHA_ADD;materials.push(mat);return mat;
  }
  function build(){
    flameMaterial=additive('cripple flame','#ffffff',radial('cripple flame',[[0,'rgba(255,240,200,1)'],[.35,'rgba(255,140,40,.75)'],[1,'rgba(200,40,0,0)']]));
    contactMaterial=additive('ancient beam contact','#ffffff',radial('ancient beam contact',[[0,'rgba(255,255,255,1)'],[.18,'rgba(255,250,244,1)'],[.36,'rgba(232,190,255,.68)'],[.65,'rgba(141,125,250,.3)'],[1,'rgba(125,70,230,0)']]));
    const beamMaterial=additive('cripple beam','#d9b4ff'),coreMaterial=additive('cripple beam core','#ffffff');
    beamSlots=[];
    for(let i=0;i<MAX_BEAMS;i++){
      const beam=B.MeshBuilder.CreateBox('cripple beam',{width:1,height:1,depth:1},scene),core=B.MeshBuilder.CreateBox('cripple beam core',{width:1,height:1,depth:1},scene),
        flash=B.MeshBuilder.CreateDisc('cripple flash',{radius:1,tessellation:20,sideOrientation:B.Mesh.DOUBLESIDE},scene);
      beam.material=beamMaterial;core.material=coreMaterial;flash.material=flameMaterial;
      for(const mesh of [beam,core,flash]){mesh.isPickable=false;mesh.setEnabled(false);meshes.push(mesh);}
      flash.billboardMode=B.Mesh.BILLBOARDMODE_ALL;
      beamSlots.push({beam,core,flash});
    }
  }
  function dim(root){
    for(const mesh of root.getChildMeshes?.()??[]){
      const mat=mesh.material;
      if(!mat||mat.disableDepthWrite||dimmed.has(mat))continue;
      const entry={color:mat.emissiveColor?.clone?.()??null,intensity:mat.emissiveIntensity,texture:mat.emissiveTexture??null};
      // A window or lamp that is out is dark glass, not a pale tile in the sun.
      const peak=color=>color?Math.max(color.r,color.g,color.b):0;
      if(mat.diffuseColor&&peak(mat.emissiveColor)>.3&&peak(mat.emissiveColor)>.7*peak(mat.diffuseColor)){entry.diffuse=mat.diffuseColor.clone();mat.diffuseColor=mat.diffuseColor.scale(.1);}
      dimmed.set(mat,entry);
      if(mat.emissiveColor)mat.emissiveColor=B.Color3.Black();
      if('emissiveTexture' in mat&&mat.emissiveTexture)mat.emissiveTexture=null;
      if(typeof mat.emissiveIntensity==='number')mat.emissiveIntensity=0;
    }
  }
  function restore(root){
    for(const mesh of root.getChildMeshes?.()??[]){
      const entry=dimmed.get(mesh.material);
      if(!entry)continue;
      const mat=mesh.material;
      if(entry.color)mat.emissiveColor=entry.color;
      if(entry.diffuse)mat.diffuseColor=entry.diffuse;
      if(entry.texture)mat.emissiveTexture=entry.texture;
      if(typeof entry.intensity==='number')mat.emissiveIntensity=entry.intensity;
      dimmed.delete(mat);
    }
  }
  function undecorate(id){
    const entry=decorated.get(id);if(!entry)return;
    if(!entry.root.isDisposed?.())restore(entry.root);
    decorated.delete(id);
  }
  function drawBeams(rows,elapsed){
    if(!rows.length){if(beamSlots)for(const slot of beamSlots){slot.beam.setEnabled(false);slot.core.setEnabled(false);slot.flash.setEnabled(false);slot.missile?.setEnabled(false);}return;}
    if(!beamSlots)build();
    beamSlots.forEach((slot,i)=>{
      const row=rows[i];
      slot.missile?.setEnabled(false);
      if(!row||row.impact||row.preparing){slot.beam.setEnabled(false);slot.core.setEnabled(false);slot.flash.setEnabled(false);return;}
      const from=new B.Vector3(...row.from),to=new B.Vector3(...(row.contact??row.to)),delta=to.subtract(from),length=delta.length();
      if(!(length>1)){slot.beam.setEnabled(false);slot.core.setEnabled(false);slot.flash.setEnabled(false);return;}
      if(row.kind==='missile'&&row.cloud){
        slot.beam.setEnabled(false);slot.core.setEnabled(false);slot.flash.setEnabled(false);
        const view=missileView();
        if(!slot.missile){slot.missile=view.make();meshes.push(slot.missile);}
        view.pose(slot.missile,from,delta,clamp(row.progress+elapsed/Math.max(.1,row.seconds)));
        return;
      }
      if(row.ancient){
        const sample=ancientBeamFrame(row.progress+elapsed/row.seconds,row.seconds);
        const tip=from.add(delta.scale(sample.reach));
        const mid=from.add(tip).scale(.5);
        for(const [mesh,width] of [[slot.beam,58],[slot.core,19]]){
          mesh.position.copyFrom(mid);mesh.lookAt(tip);
          mesh.scaling.set(width,width,length*sample.reach);
          mesh.visibility=sample.light;mesh.setEnabled(sample.reach>.001);
        }
        slot.flash.material=contactMaterial;
        slot.flash.position.copyFrom(to.subtract(delta.scale(8/length)));
        slot.flash.scaling.setAll(115+160*sample.contact);
        slot.flash.visibility=sample.contact;
        slot.flash.setEnabled(sample.contact>0);
        return;
      }
      const swell=Math.sin(Math.PI*clamp(row.progress)),width=2+22*swell,mid=from.add(delta.scale(.5));
      for(const [mesh,w] of [[slot.beam,width],[slot.core,width*.35]]){
        mesh.position.copyFrom(mid);mesh.lookAt(to);mesh.scaling.set(w,w,length);mesh.visibility=1;mesh.setEnabled(row.kind!=='missile'&&swell>.02);
      }
      slot.flash.material=flameMaterial;
      slot.flash.position.copyFrom(row.kind==='missile'?from.add(delta.scale(clamp(row.progress))):to);
      slot.flash.scaling.setAll(row.kind==='missile'?38+100*(1-row.progress)**2:18+70*swell);slot.flash.visibility=.2+.8*swell;slot.flash.setEnabled(swell>.02);
    });
  }
  return {
    sync(state,seconds){
      shadowCloud.sync(state.traffic);
      const now=new Set();
      for(const row of state.traffic??[]){
        if(!(row.crippled&&now.size<MAX_SHIPS||row.unlit&&now.size<MAX_UNLIT))continue;
        const root=modelFor?.(row.id);
        if(!root)continue;
        now.add(row.id);
        const known=decorated.get(row.id);
        if(known&&known.root!==root)undecorate(row.id);
        if(!decorated.has(row.id)){dim(root);decorated.set(row.id,{root});}
      }
      for(const id of [...decorated.keys()])if(!now.has(id))undecorate(id);
      const strikes=state.scriptedStrikes??[],activeClouds=new Set();
      for(const row of strikes){
        if(!row.cloud||row.impact||row.preparing)continue;
        const root=modelFor?.(row.cloud);if(!root)continue;
        activeClouds.add(row.id);
        let cloud=clouds.get(row.id);
        if(cloud&&cloud.root!==root){cloud.swarm.dispose();clouds.delete(row.id);cloud=null;}
        if(!cloud){
          const swarm=releaseBombSwarm(scene,root,{count:120,seconds:row.seconds,reach:3000});
          missileView().styleSwarm(swarm.mesh);
          cloud={root,swarm};clouds.set(row.id,cloud);
        }
        cloud.swarm.seek(row.progress*row.seconds);
      }
      for(const [id,cloud] of clouds)if(!activeClouds.has(id)){cloud.swarm.dispose();clouds.delete(id);}
      const wasDrawing=beams.length>0;
      beams=state.crippleBeams?.length?[...state.crippleBeams,...strikes]:strikes;
      if(wasDrawing&&!beams.length)drawBeams(beams,0);
      beamsAt=seconds;
    },
    active:()=>beams.length>0||shadowCloud.active(),
    frame(seconds,reduced){
      shadowCloud.frame(seconds,reduced);
      if(beams.length)deathMissiles?.frame(seconds,reduced);
      if(beams.length)drawBeams(beams,Math.min(.15,seconds-beamsAt));
    },
    dispose(){
      shadowCloud.dispose();
      for(const id of [...decorated.keys()])undecorate(id);
      for(const cloud of clouds.values())cloud.swarm.dispose();clouds.clear();
      for(const mesh of meshes)mesh.dispose();
      deathMissiles?.dispose();
      for(const mat of materials)mat.dispose();
      for(const texture of textures)texture.dispose();
      meshes.length=0;materials.length=0;textures.length=0;dimmed.clear();
    }
  };
}
