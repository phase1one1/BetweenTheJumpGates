import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {CreateDecal} from '@babylonjs/core/Meshes/Builders/decalBuilder.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {createEmergencyBeacons} from './hull-emergency-beacons.js';
import {AHEAD,stepped} from './build-queue.js';

// Burn variants: irregular outlines (harmonics with unequal phases), off-centre hot spots, uneven cracks, some stretched, some blotchy. None is a regular star.
// harm: [frequency, amplitude, phase]; stretch/turn shape the footprint; hot: hot-spot offset; crack: crack frequency; ragged: edge noise; glow: share of the slag ring that glows.
const VARIANTS=[
  {harm:[[2,.16,.3],[3,.12,1.9],[7,.07,.8]],stretch:1,turn:0,hot:[.08,-.05],crack:3,ragged:.05,glow:.55},
  {harm:[[2,.1,2.1],[5,.1,.4],[9,.06,1.3]],stretch:1.9,turn:.4,hot:[-.18,.02],crack:4,ragged:.07,glow:.45},
  {harm:[[3,.2,.9],[4,.1,2.6],[11,.08,.2]],stretch:1.15,turn:1.1,hot:[.15,.12],crack:6,ragged:.1,glow:.5},
  {harm:[[2,.28,1.4],[3,.14,.1],[6,.09,2.2]],stretch:1.05,turn:2,hot:[-.1,.14],crack:2,ragged:.04,glow:.6},
  {harm:[[1,.12,.7],[4,.14,1.7],[8,.1,2.9]],stretch:2.3,turn:-.5,hot:[.22,-.04],crack:5,ragged:.09,glow:.4},
  {harm:[[3,.15,2.4],[5,.13,.6],[13,.09,1.1]],stretch:1.3,turn:-1.3,hot:[-.05,-.16],crack:7,ragged:.12,glow:.5}];
export const BURN_VARIANTS=VARIANTS.length;

const scorchFinish=stepped(function*(scene,v=0){
  const spec=VARIANTS[v%VARIANTS.length];
  const texture=new DynamicTexture('Scorched plating '+v,{width:128,height:128},scene,true);
  const ctx=texture.getContext(),image=ctx.createImageData(128,128);
  // One shared mask per variant. The gaps in the plating glow, leaving the ash dark.
  const seams=new DynamicTexture('Exposed hull seams '+v,{width:128,height:128},scene,true);
  const mask=seams.getContext().createImageData(128,128);
  const cos=Math.cos(spec.turn),sin=Math.sin(spec.turn);
  for(let y=0;y<128;y++){if(y&&y%32===0)yield;for(let x=0;x<128;x++){
    const ux=(x-64)/61,uy=(y-64)/56;
    // Turn then stretch, so a streak runs along its own axis.
    const dx=(ux*cos+uy*sin)/Math.sqrt(spec.stretch),dy=(-ux*sin+uy*cos)*Math.sqrt(spec.stretch)/1.0,angle=Math.atan2(dy,dx);
    const grain=(Math.sin((x+v*17)*12.9898+(y+v*5)*78.233)*43758.5453)%1;
    let wobble=1;for(const [k,amp,phase] of spec.harm)wobble+=amp*Math.sin(k*angle+phase);
    const r=Math.hypot(dx,dy)*wobble+spec.ragged*grain;
    const slag=Math.exp(-((r-.41)**2)/.011)*(.55+.3*Math.sin(3*angle+v)+.15*grain);
    const ash=Math.max(0,1-r)*12+grain*5;
    const i=(y*128+x)*4;
    image.data[i]=20+ash+125*slag;image.data[i+1]=16+ash+57*slag;image.data[i+2]=17+ash+17*slag;
    image.data[i+3]=255*Math.min(.97,Math.max(0,(1-r)*1.8));
    // The wound's hot spot sits off centre; cracks run unevenly, so the glow is a ragged compartment, not a symmetrical flower.
    const hr=Math.hypot(dx-spec.hot[0],dy-spec.hot[1])*wobble+spec.ragged*grain;
    const crack=Math.abs(Math.sin(angle*spec.crack+Math.sin(r*14+v)*.9+grain*.35));
    const split=Math.max(0,1-crack*5)*Math.max(0,1-r*1.26);
    const fire=Math.min(1,Math.max(0,1-hr*3.4)+slag*1.3*spec.glow+split);
    mask.data[i]=mask.data[i+1]=mask.data[i+2]=255*fire;
    mask.data[i+3]=255;
  }}
  seams.getContext().putImageData(mask,0,0);seams.update();
  ctx.putImageData(image,0,0);texture.hasAlpha=true;texture.update();
  const material=new StandardMaterial('Char and oxidized rim '+v,scene);
  material.diffuseTexture=texture;material.useAlphaFromDiffuseTexture=true;
  material.specularColor=Color3.Black();material.ambientColor=new Color3(.38,.32,.3);
  material.backFaceCulling=false;material.disableDepthWrite=true;material.zOffset=-2;
  return {material,seams};
});

// Stable per-mark look from the ship id and mark id: variant, turn and proportions never change across reloads, detail changes or other screens.
export function markLook(shipId,markId){
  let h=2166136261;
  for(const c of String(shipId??'')+'#'+markId)h=Math.imul(h^c.charCodeAt(0),16777619);
  h^=h>>>15;h=Math.imul(h,2246822519);h^=h>>>13;h=Math.imul(h,3266489917);h^=h>>>16;h>>>=0;
  const unit=shift=>((h>>>shift)&255)/255;
  const stretch=.8+.6*unit(8);// long axis of the footprint; the other axis shrinks so the area stays about the same
  return {variant:h%VARIANTS.length,angle:unit(16)*Math.PI*2,along:stretch,across:1/Math.sqrt(stretch)};
}

function heatedFinish(scene,finish,name){
  const hot=new StandardMaterial(name,scene);
  hot.diffuseTexture=finish.material.diffuseTexture;hot.useAlphaFromDiffuseTexture=true;
  hot.specularColor=Color3.Black();hot.ambientColor=finish.material.ambientColor;
  hot.emissiveTexture=finish.seams;hot.useEmissiveAsIllumination=true;
  hot.backFaceCulling=false;hot.disableDepthWrite=true;hot.zOffset=-2;
  return hot;
}

// A mission cripple can have a displayed hull fraction without a physical strike.
// Use the same damage pass for those ships and ordinary critical hulls.
function breached(ship){
  if(!ship||ship.shrouded||!(ship.hull>0))return false;
  return ship.crippled||ship.disabled||ship.battleDamage>0||ship.maxHull>0&&ship.hull/ship.maxHull<.4;
}

// A scripted hit, an old save or a missed collision proxy can leave no usable
// scar. Probe the actual dorsal plating once, never append to the snapshot.
function breachSite(panels,matrix){
  const up=Vector3.TransformNormal(Vector3.Up(),matrix).normalize();
  let radius=0,center;
  for(const panel of panels){
    if(!panel.isEnabled()||!panel.isVisible)continue;
    const sphere=panel.getBoundingInfo().boundingSphere;
    if(sphere.radiusWorld>radius){radius=sphere.radiusWorld;center=sphere.centerWorld;}
  }
  if(!center)return {};
  const hit=new Ray(center.add(up.scale(radius+1)),up.scale(-1),2*radius+2).intersectsMeshes(panels)[0];
  return {hit,direction:up,size:Math.min(22,Math.max(2,radius*.24))};
}

// A spawn's `battleDamage` (sim battle-damage.mjs) marks a ship as visibly wounded while its hull is whole: its seeded marks glow and vent at that severity.
export function damageSeverity(ship){
  if(!ship)return 0;
  const damaged=breached({...ship,battleDamage:0}),fraction=ship.crippled&&Number.isFinite(ship.shownHull)?Math.max(0,ship.shownHull):
    ship.maxHull>0?ship.hull/ship.maxHull:1;
  const wound=ship.battleDamage>0&&ship.hull>0&&!ship.shrouded?Math.min(1,ship.battleDamage):0;
  return Math.max(wound,damaged?Math.max(.6,1-fraction):1-fraction);
}

/** The triangles of a mesh that a mark's box can touch. The box is CreateDecal's own: at `position`, facing along `normal`, turned by `angle`. */
export function trianglesInMark(mesh,{position,normal,size,angle=0}){
  const indices=mesh.getIndices(),at=mesh.getVerticesData('position'),near=[];
  const box=Matrix.RotationYawPitchRoll(-Math.atan2(normal.z,normal.x)-Math.PI/2,Math.atan2(normal.y,Math.hypot(normal.x,normal.z)),angle)
    .multiply(Matrix.Translation(position.x,position.y,position.z));
  const m=mesh.getWorldMatrix().multiply(Matrix.Invert(box)).m,half=[size.x/2,size.y/2,size.z/2];
  // For each corner: which of the six sides it lies beyond. A triangle with all three beyond the same side is clear of the box.
  const beyond=new Uint8Array(at.length/3);
  for(let v=0,k=0;k<at.length;v++,k+=3)for(let axis=0;axis<3;axis++){
    const p=at[k]*m[axis]+at[k+1]*m[4+axis]+at[k+2]*m[8+axis]+m[12+axis];
    if(p>half[axis])beyond[v]|=1<<axis;else if(p<-half[axis])beyond[v]|=8<<axis;
  }
  for(let i=0;i<indices.length;i+=3)if(!(beyond[indices[i]]&beyond[indices[i+1]]&beyond[indices[i+2]]))near.push(indices[i],indices[i+1],indices[i+2]);
  return near;
}
// CreateDecal makes several objects for every triangle it is given: 25 ms for the Nial's 70,000. It gets only those the mark can touch.
function cutMark(name,mesh,options){
  const near=trianglesInMark(mesh,options);
  mesh.getIndices=()=>near;
  try{return CreateDecal(name,mesh,options);}finally{delete mesh.getIndices;}
}

/**
 * With a queue (build-queue.js) the burn textures are painted in slices before the first hit.
 * `paceMs`: the time a frame may take for new marks; those left over follow in the next ones. The first mark of a frame is always drawn.
 */
export function createHullScorches(scene,{queue=null,paceMs=Infinity,clock=()=>performance.now()}={}){
  const caches=new WeakMap();
  const active=new Set();
  const finishes=[];
  const jobOf=v=>'burn mark '+v;
  let spent=0;
  for(let v=0;queue&&v<VARIANTS.length;v++)queue.add(jobOf(v),scorchFinish.steps(scene,v),{rank:AHEAD-1,done:finish=>{finishes[v]=finish;}});
  function finishOf(v){
    if(!finishes[v])queue?.finish(jobOf(v));
    return finishes[v]??=scorchFinish(scene,v);
  }
  function projectBeam(root,point,origin){
    const panels=caches.get(root)?.panels;
    if(!panels||!origin)return;
    const matrix=root.computeWorldMatrix(true);
    const contact=Vector3.TransformCoordinates(Vector3.FromArray(point),matrix);
    const direction=contact.subtract(origin),length=direction.length();
    if(!(length>.01))return;
    direction.scaleInPlace(1/length);
    // Test only the target's cached hull panels. Allow some depth beyond the
    // collision proxy, where the rendered plate may sit farther back.
    const ray=new Ray(origin,direction,length+24);
    let nearest;
    for(const panel of panels){
      if(panel.isDisposed()||!panel.isEnabled()||!panel.isVisible||panel.visibility<=0||!panel.layerMask)continue;
      panel.computeWorldMatrix();
      const hit=ray.intersectsMesh(panel);
      if(hit.hit && hit.pickedPoint && (!nearest||hit.distance<nearest.distance))nearest=hit;
    }
    if(!nearest)return;
    const inverse=Matrix.Invert(matrix),normal=nearest.getNormal(true,true)??direction.negate();
    if(Vector3.Dot(normal,direction)>0)normal.negateInPlace();
    return {local:Vector3.TransformCoordinates(nearest.pickedPoint,inverse).asArray(),
      normal:Vector3.TransformNormal(normal,inverse).normalize(),surface:nearest.pickedMesh};
  }
  function sync(root,scars,entity,now=0){
    let cache=caches.get(root);
    const baseline=!cache;
    if(!cache){
      if(!scars?.length&&!entity)return;
      cache={root,marks:new Map(),cold:new Set((scars??[]).map(scar=>scar.id)),panels:[root,...root.getChildMeshes()].filter(m=>m.getTotalVertices?.()>0 &&
        !m.material?.disableDepthWrite && !m.billboardMode && !/exhaust|plume|muzzle flash/i.test(m.name))};
      caches.set(root,cache);
      active.add(cache);
      root.onDisposeObservable.addOnce(()=>{active.delete(cache);for(const mark of cache.marks.values())mark.hot?.dispose();for(const m of cache.breach?.values()??[])m.dispose();cache.vaporMaterial?.dispose();for(const m of cache.ember?.values()??[])m.dispose();cache.beacons?.dispose();});
    }
    cache.entity=entity;
    const requested=scars ?? [];
    const critical=breached(entity);
    for(const [id,mark] of cache.marks){
      if(!(id===0&&critical)&&!requested.some(scar=>scar.id===id)){mark.mesh?.dispose();mark.hot?.dispose();cache.marks.delete(id);}
    }
    let waiting=false;
    for(const scar of requested)if(!cache.marks.has(scar.id)){
      if(spent>=paceMs){waiting=true;break;}
      const start=clock();
      project(scar);
      spent+=clock()-start;
    }
    if(critical&&!waiting&&!cache.marks.has(0)&&![...cache.marks.values()].some(mark=>mark.mesh))project({id:0});
    function project({id,point,size}){
      const matrix=root.computeWorldMatrix(true);
      for(const panel of cache.panels)panel.computeWorldMatrix(true);
      let hit,direction;
      if(!point){
        ({hit,direction,size}=breachSite(cache.panels,matrix));
      }else{
        const center=root.getAbsolutePosition();
        const contact=Vector3.TransformCoordinates(Vector3.FromArray(point),matrix);
        direction=contact.subtract(center);
        if(direction.lengthSquared()<.0001)direction.set(0,1,0);else direction.normalize();
        // Project from outside the proxy onto the actual visible skin.
        const offset=Math.max(size*2,2);
        const ray=new Ray(contact.add(direction.scale(offset)),direction.scale(-1),Vector3.Distance(center,contact)+offset*2);
        hit=ray.intersectsMeshes(cache.panels)[0];
      }
      const look=markLook(entity?.id??root.name,id);
      let decal=null,localPoint,localNormal;
      if(hit?.pickedPoint){
        const normal=hit.getNormal(true,true) ?? direction;
        if(Vector3.Dot(normal,direction)<0)normal.scaleInPlace(-1);
        decal=cutMark('Hull scorch '+id,hit.pickedMesh,{position:hit.pickedPoint,normal,
          size:new Vector3(size*1.28*look.along,size*look.across,size*.9),angle:look.angle,localMode:true});
        decal.material=finishOf(look.variant).material;
        decal.isPickable=false;
        const inverse=Matrix.Invert(matrix);
        localPoint=Vector3.TransformCoordinates(hit.pickedPoint,inverse);
        localNormal=Vector3.TransformNormal(normal,inverse).normalize();
      }
      // Existing persisted marks are cold on first exposure. Only newly
      // published contacts receive the short thermal cooling sequence.
      let hot=null;
      if(decal&&point&&!cache.cold.delete(id)&&!baseline&&entity){
        // DynamicTexture.clone creates an empty canvas; share the already
        // uploaded burn texture while owning only the animated material.
        hot=heatedFinish(scene,finishOf(look.variant),'Fresh hull strike '+id);
      }
      if(hot)decal.material=hot;
      cache.marks.set(id,{mesh:decal,hot,born:now,localPoint,localNormal,size,variant:look.variant});
    }
  }
  // `far` holds the roots outside the detail gate (scene.js): their marks stay drawn but cooling, vapour and beacons stop updating until they are near again.
  function frame(now,far,quality='high'){
    spent=0;
    for(const cache of active){
      const {root,entity}=cache;
      if(far?.has(root)){cache.vapor?.setEnabled(false);continue;}
      const damaged=breached(entity);
      const severity=damageSeverity(entity);
      let worst;
      for(const mark of cache.marks.values()){
        if(mark.localPoint&&(!worst||mark.size>=worst.size))worst=mark;
        if(!mark.hot)continue;
        const heat=Math.exp(-Math.max(0,now-mark.born)*1.6);
        mark.hot.emissiveColor.set(2.8*heat,.91*heat,.22*heat);
        if(heat<.002){mark.mesh.material=finishOf(mark.variant).material;mark.hot.dispose();mark.hot=null;}
      }
      if(!entity)continue;
      // Reuse the largest wound's existing geometry. A single exposed
      // compartment stays hot as the plating fails, even after a reload.
      const wound=quality!=='low' && severity>.35 && entity.hull>0 && !entity.shrouded ? worst : null;
      if(cache.wound!==wound){
        if(cache.wound&&!cache.wound.hot&&!cache.wound.mesh.isDisposed())cache.wound.mesh.material=finishOf(cache.wound.variant).material;
        cache.wound=wound;
      }
      if(wound){
        const phase=now*2.5+root.uniqueId;
        const surge=severity>.74 ? Math.pow(Math.max(0,Math.sin(phase)),14) : 0;
        const heat=(severity-.35)*1.9+surge*.75;
        if(wound.hot){
          // Fresh white metal cools to the compartment's persistent glow.
          const light=wound.hot.emissiveColor;
          if(light.r<heat)light.set(heat,.22*heat,.035*heat);
        }else{
          cache.breach??=new Map();
          let breach=cache.breach.get(wound.variant);
          if(!breach)cache.breach.set(wound.variant,breach=heatedFinish(scene,finishOf(wound.variant),'Exposed compartment '+wound.variant));
          if(wound.mesh.material!==breach)wound.mesh.material=breach;
          breach.emissiveColor.set(heat,(.22+.15*surge)*heat,.035*heat);
        }
      }
      // A battle-damaged ship keeps its other marks smouldering too, dimmer than the main wound (reuses the exposed-compartment finish).
      for(const mark of cache.marks.values()){
        if(!mark.mesh||mark.hot||mark===wound||mark.mesh.isDisposed())continue;
        const ember=entity.battleDamage>0&&quality!=='low'&&mark.localPoint&&entity.hull>0&&!entity.shrouded;
        if(ember){
          cache.ember??=new Map();
          let glow=cache.ember.get(mark.variant);
          if(!glow)cache.ember.set(mark.variant,glow=heatedFinish(scene,finishOf(mark.variant),'Smouldering plating '+mark.variant));
          glow.emissiveColor.set(.5*severity,.11*severity,.02*severity);
          mark.mesh.material=glow;
        }else if(cache.ember&&[...cache.ember.values()].includes(mark.mesh.material))mark.mesh.material=finishOf(mark.variant).material;
      }
      const freight=['cargo','bulk-freighter','gantry','frontier','lantern'].includes(entity.hullId);
      const leak=damaged&&worst;
      if(leak&&!cache.vapor){
        const vapor=new StandardMaterial('Leaking compartment vapor',scene);
        vapor.diffuseColor=new Color3(.48,.61,.66);vapor.emissiveColor=new Color3(.26,.32,.35);
        vapor.alpha=.52;vapor.disableDepthWrite=true;vapor.specularColor=Color3.Black();vapor.backFaceCulling=false;
        cache.vaporMaterial=vapor;
        const plume=new Mesh('Escaping coolant',scene),positions=[],colors=[],indices=[];
        const sections=[[0,.32,.95],[.045,.7,.82],[.13,1.4,.66],[.27,2.5,.44],[.46,4,.24],[.66,5.5,.10],[.85,7,.025],[1.13,8.7,0]];
        for(const [i,[t,width,alpha]] of sections.entries())for(let j=0;j<10;j++){
          const angle=j*Math.PI/5,r=width*(1+.14*Math.sin(j*3.2+i*2));
          positions.push(r*Math.cos(angle)+Math.sin(t*7)*t,r*Math.sin(angle),t*33*(1+t*.06*Math.sin(j*2.3)));
          colors.push(.83,.92,1,alpha*(.72+.28*Math.sin(j*1.7+i*.8)));
          if(i){const a=(i-1)*10+j,b=(i-1)*10+(j+1)%10;indices.push(a,b,b+10,a,b+10,a+10);}
        }
        const data=new VertexData();data.positions=positions;data.indices=indices;data.colors=colors;data.normals=[];
        VertexData.ComputeNormals(positions,indices,data.normals);data.applyToMesh(plume);
        plume.hasVertexAlpha=true;plume.parent=root;plume.material=vapor;plume.isPickable=false;cache.vapor=plume;
      }
      if(cache.vapor){
        const plume=cache.vapor;plume.setEnabled(!!leak);
        if(leak){
          plume.position.copyFrom(leak.localPoint).addInPlace(leak.localNormal.scale(.3));
          const normal=leak.localNormal;
          plume.rotation.set(-Math.atan2(normal.y,Math.hypot(normal.x,normal.z)),Math.atan2(normal.x,normal.z),now*.45);
          const pulse=1+.08*Math.sin(now*4);const wounded=entity.battleDamage>0;const small=freight&&!wounded?1:Math.min(wounded?4:1.5,Math.max(.35,leak.size*.09));
          const pressure=quality==='low'?0:(severity-.6)*2.5;
          cache.vaporMaterial.alpha=.52+.23*pressure;
          plume.scaling.set(pulse*small,pulse*small,(1+.08*Math.cos(now*3)+pressure*.65)*small);
        }
      }
      const disabled=entity.disabled&&entity.hull>0&&(!entity.crippled||entity.boardable);
      const boarding=disabled&&entity.boardingState==='boarding';
      const beaconSkinKey=disabled?cache.panels.map(panel=>panel.uniqueId+':'+panel.isEnabled()).join('|'):cache.beaconSkinKey;
      if(disabled&&(!cache.signals||beaconSkinKey!==cache.beaconSkinKey)){
        cache.beacons?.dispose();
        cache.beacons=createEmergencyBeacons(root,cache.panels,scene,{freight});
        cache.signals=cache.beacons.signals;
        cache.signalMaterial=cache.beacons.material;
        cache.beaconSkinKey=beaconSkinKey;
      }
      if(cache.signalMaterial)cache.signalMaterial.emissiveColor=Color3.FromHexString(boarding?'#77ffc3':'#ffad43');
      for(const signal of cache.signals??[])signal.setEnabled(disabled&&(boarding||(now%1.4<.16)||(now%1.4>.29&&now%1.4<.40)));
      for(const housing of cache.beacons?.housings??[])housing.setEnabled(disabled);
    }
  }
  // Diagnostics for browser checks: drawn decals and wanted marks per ship id.
  const stats=()=>Object.fromEntries([...active].filter(cache=>cache.entity?.id).map(cache=>[cache.entity.id,
    {decals:[...cache.marks.values()].filter(mark=>mark.mesh).length,marks:cache.marks.size}]));
  return {sync,frame,stats,projectBeam};
}
