// A station going dark and coming apart level by level, and ships answering with their running lights (packages/sim/station-breakup.mjs).
// Two inputs from the pilot's own snapshot:
//   state.stationBreakups  [{id, portId, levels, dark, seconds, age}]   `rootFor(portId)` returns that port's live model
//   state.runningLights    [{id, at:[x,y,z]}]                            the ships lit so far, in order
// Works on any station model: the live model is cloned once per level, each clone clipped between two level cuts, and the live one hidden.
// Each level owns its material copies, so its windows can go out and its plating can cool without touching the shared kit materials.
// With `charges` on the row, demolition charges cut the pieces free one after another (station-charges-view.js).
// The break-up is only a picture: no collision, nothing to select. Everything here is released when the row goes, and the station comes back.
import {cloneWreckTree} from './capital-breakup.js';
import {createStationCharges} from './station-charges-view.js';
import {boundsWithin,clipSectionMaterials,placeSectionPlane,touchesCut} from './hull-section-clips.js';

const clamp=value=>Math.max(0,Math.min(1,value));
const ease=t=>t*t*(3-2*t);
const PUFFS=5;

export function createStationBreakupView(B,scene,{rootFor,modelFor,shared,reduced=()=>false,onShake}){
  const textures=[],materials=[];
  let active=null,glowMaterial=null,lampMaterial=null,dustMaterial=null;
  const lamps=new Map();

  function softDisc(name,stops,additive){
    const texture=new B.DynamicTexture(name,{width:64,height:64},scene,true),ctx=texture.getContext(),fill=ctx.createRadialGradient(32,32,0,32,32,32);
    for(const [at,color] of stops)fill.addColorStop(at,color);
    ctx.fillStyle=fill;ctx.fillRect(0,0,64,64);texture.update();texture.hasAlpha=true;
    const material=new B.StandardMaterial(name,scene);
    material.disableLighting=true;material.diffuseColor=B.Color3.Black();material.emissiveTexture=texture;material.opacityTexture=texture;
    material.emissiveColor=B.Color3.Black();material.backFaceCulling=false;material.disableDepthWrite=true;
    if(additive)material.alphaMode=B.Engine.ALPHA_ADD;
    textures.push(texture);materials.push(material);return material;
  }
  function prepare(){
    glowMaterial??=softDisc('level charge',[[0,'rgba(255,246,222,1)'],[.25,'rgba(255,190,110,.75)'],[1,'rgba(190,80,30,0)']],true);
    // Running lights are white, so nobody takes them for fire.
    lampMaterial??=softDisc('running light',[[0,'rgba(255,255,255,1)'],[.18,'rgba(226,240,255,.8)'],[.5,'rgba(150,190,255,.22)'],[1,'rgba(110,150,255,0)']],true);
    dustMaterial??=softDisc('level dust',[[0,'rgba(120,118,114,.55)'],[.6,'rgba(84,84,86,.25)'],[1,'rgba(60,60,64,0)']],false);
  }
  const disc=(material,parent)=>{
    const mesh=B.MeshBuilder.CreateDisc('station breakup light',{radius:1,tessellation:18,sideOrientation:B.Mesh.DOUBLESIDE},scene);
    mesh.material=material;mesh.parent=parent??null;mesh.isPickable=false;mesh.billboardMode=B.Mesh.BILLBOARDMODE_ALL;mesh.setEnabled(false);return mesh;
  };

  function release(){
    if(!active)return;
    active.charges?.release();
    for(const level of active.levels){for(const entry of level.mats)entry.m.dispose(false,false);level.holder.dispose(false,false);}
    active.holder.dispose(false,false);
    if(active.source&&!active.source.isDisposed())active.source.getChildMeshes().forEach(mesh=>{if(active.hidden.has(mesh))mesh.isVisible=true;});
    active=null;
  }
  function begin(row,source){
    prepare();
    source.computeWorldMatrix(true);
    const drawn=source.getChildMeshes().filter(mesh=>mesh.isVisible&&mesh.isEnabled()&&mesh.getTotalVertices?.()>0);
    if(!drawn.length)return;
    const origin=source.getAbsolutePosition().clone(),matrix=source.getWorldMatrix(),offset=new B.Vector3();
    // The levels are cut across the model's longest axis: up a tall port, along a station that lies on its side like Babylon 5.
    const spans=[[1,0,0],[0,1,0],[0,0,1]].map(axis=>({u:B.Vector3.TransformNormal(B.Vector3.FromArray(axis),matrix).normalize(),low:Infinity,high:-Infinity}));
    for(const mesh of drawn){
      mesh.computeWorldMatrix(true);
      for(const corner of mesh.getBoundingInfo().boundingBox.vectorsWorld){corner.subtractToRef(origin,offset);for(const span of spans){const d=B.Vector3.Dot(offset,span.u);span.low=Math.min(span.low,d);span.high=Math.max(span.high,d);}}
    }
    const length=span=>span.high-span.low;spans.sort((a,b)=>length(b)-length(a));
    const [main,second,third]=spans;if(main.u.y<-.5){main.u.scaleInPlace(-1);[main.low,main.high]=[-main.high,-main.low];}
    const {u,low,high}=main,p=second.u,q=third.u,reach=length(second)/2;
    const across=(angle,size,out=new B.Vector3())=>out.copyFrom(p).scaleInPlace(Math.cos(angle)*size).addInPlace(q.scale(Math.sin(angle)*size));
    const holder=new B.TransformNode('station breakup',scene),step=(high-low)/row.levels,levels=[];
    // Neighbours share a slightly tilted cut, so the pieces fit exactly until they part.
    const cuts=Array.from({length:row.levels-1},(_,i)=>{
      const angle=i*2.4;return {n:u.add(across(angle,.09)).normalize(),point:u.scale(low+step*(i+1))};
    });
    for(let i=0;i<row.levels;i++){
      const node=new B.TransformNode('station level '+(i+1),scene);node.parent=holder;node.position.copyFrom(origin);
      const copy=cloneWreckTree(source,node,'station level model');
      if(!copy){node.dispose();continue;}
      copy.position.setAll(0);// the holder stands at the station's own place; the copy keeps its turn
      const below=i?cuts[i-1]:null,above=i<row.levels-1?cuts[i]:null,meshes=copy.getChildMeshes();
      node.computeWorldMatrix(true);
      const {planes,mats}=clipSectionMaterials(meshes,below,above,row.charges&&(m=>{m.maxSimultaneousLights=6;})),inverse=node.getWorldMatrix().clone().invert();
      for(const mesh of meshes){
        if(!mesh.getTotalVertices?.())continue;
        const bounds=boundsWithin(mesh,inverse);
        if(!touchesCut(bounds,below,-1)||!touchesCut(bounds,above,1))mesh.isVisible=false;
      }
      const side=i*2.4+.7,seam=origin.add(u.scale(low+step*i));
      const lights=[disc(glowMaterial,holder),disc(glowMaterial,holder)],dust=Array.from({length:PUFFS},()=>disc(dustMaterial,holder));
      node.setEnabled(false);
      // Charges push each piece away from what is still standing; without them the pieces drift from the middle.
      const along=!row.charges?(i-(row.levels-1)/2)*.42:i===row.levels-1?.36:-(.5+.14*(row.levels-2-i));
      levels.push({holder:node,meshes:meshes.filter(mesh=>mesh.isVisible&&mesh.getTotalVertices?.()>0),planes,mats,below,above,lights,dust,seam,
        drift:across(side,!row.charges?1:i===row.levels-1?.4:.7).add(u.scale(along)).scale(step*(row.charges?.05:.03)),spin:new B.Vector3(.011*Math.sin(side),.006,.013*Math.cos(side))});
    }
    active={id:row.id,shown:false,portId:row.portId,source,holder,levels,hidden:new Set(),drawn,origin,step,reach,across,glow:Math.min(step,reach*.8),row,at:0,age:row.age,scratch:new B.Vector3()};
    if(row.charges&&shared)active.charges=createStationCharges(B,scene,{row,levels,drawn,shared,frame:{origin,u,low,step,reach,across},
      shipMeshes:()=>[...lamps.keys()].flatMap(id=>{const model=modelFor?.(id);return model?.getChildMeshes().filter(mesh=>mesh.getTotalVertices?.()>0).map(mesh=>mesh.sourceMesh??mesh)??[];})});
  }

  // The pieces take the station's place in one frame, once every one of them can draw: it never blinks.
  function show(age){
    if(age<active.row.dark*.8&&!active.levels.every(level=>level.meshes.every(mesh=>mesh.isReady(true))))return false;
    active.shown=true;
    for(const mesh of active.drawn){active.hidden.add(mesh);mesh.isVisible=false;}
    for(const level of active.levels)level.holder.setEnabled(true);
    return true;
  }
  function frameLevels(age){
    const {row,levels,origin,reach,across,glow,charges}=active,count=levels.length,soft=reduced();
    if(charges){if(age<charges.schedule.first)charges.prepare();charges.frame(age,soft);}
    if(!active.shown&&!show(age))return;
    if(charges&&!soft&&!active.shook&&age>=charges.schedule.last&&age<charges.schedule.last+.5){active.shook=true;onShake?.(.22);}
    levels.forEach((level,i)=>{
      // The windows go out from the first end to the last: the bottom of a tall port, the reactor end of Babylon 5.
      const dark=row.dark>0?clamp((age-row.dark*i/count)/Math.max(.4,row.dark/count*.55)):1;
      const parts=charges?charges.schedule.parts[i]:row.dark+row.seconds*i/count,since=age-parts;
      // Free of the station: a kick from the charges, then a drift that slowly spends itself. Without charges it starts from rest.
      const away=!(since>0)?0:charges?2.2*(1-Math.exp(-since*1.4))+11*(1-Math.exp(-since/16)):1.6*(since-1+Math.exp(-since));
      level.holder.position.set(origin.x+level.drift.x*away,origin.y+level.drift.y*away,origin.z+level.drift.z*away);
      const turn=Math.max(0,since)*(charges?1.5:1);
      level.holder.rotation.set(level.spin.x*turn,level.spin.y*turn,level.spin.z*turn);
      const matrix=level.holder.computeWorldMatrix(true);
      if(level.below)placeSectionPlane(level.below,-1,matrix,level.planes[0],active.scratch);
      if(level.above)placeSectionPlane(level.above,1,matrix,level.planes[1],active.scratch);
      const inside=charges?.windows[i]??0,lit=1-ease(dark),cold=since>0?clamp(since/9):0;
      for(const entry of level.mats){
        if(entry.emissive&&entry.m.emissiveColor)entry.m.emissiveColor.set(entry.emissive.r*lit+inside*.95,entry.emissive.g*lit+inside*.62,entry.emissive.b*lit+inside*.3);
        if(entry.m.emissiveTexture){entry.windows??=entry.m.emissiveTexture;if(lit<.04&&!charges)entry.m.emissiveTexture=null;}
        const body=entry.m.diffuseColor??entry.m.albedoColor;
        if(entry.diffuse&&body){const keep=(1-(charges?.62:.42)*ease(dark))*(1-(charges?0:.3)*cold);body.set(entry.diffuse.r*keep,entry.diffuse.g*keep,entry.diffuse.b*keep);}
      }
      const flash=!charges&&since>-.35&&since<1.5?Math.max(0,1-Math.abs(since-.12)/(since<.12?.47:1.38)):0;
      level.lights.forEach((light,j)=>{
        const angle=i*2.4+j*Math.PI;light.setEnabled(flash>.02);
        if(flash>.02){across(angle,reach*.3,light.position).addInPlace(level.seam);light.scaling.setAll(glow*(.35+.5*flash));light.visibility=flash;}
      });
      level.dust.forEach((puff,j)=>{
        const t=since-.1*j,on=t>0&&t<11;puff.setEnabled(on);
        if(!on)return;
        // The dust of charges is thin, and no wider than the cut it came from.
        const cut=charges?.width(i)??reach,angle=i*2.4+j*Math.PI*2/PUFFS,out=cut*(.3+.1*Math.sqrt(t)*2);
        across(angle,out,puff.position).addInPlace(level.seam);
        puff.scaling.setAll((charges?cut*.8:glow)*(.4+(charges?.08:.16)*t));puff.visibility=(charges?.14:.5)*clamp(t/.6)*clamp((11-t)/7);
      });
    });
  }

  function syncLights(rows){
    prepare();
    const seen=new Set();
    for(const row of rows){
      seen.add(row.id);
      if(!lamps.has(row.id))lamps.set(row.id,{port:disc(lampMaterial),star:disc(lampMaterial),born:null,at:row.at});
      lamps.get(row.id).at=row.at;
    }
    for(const [id,lamp] of lamps)if(!seen.has(id)){lamp.port.dispose();lamp.star.dispose();lamps.delete(id);}
  }

  return {
    active:()=>!!active||lamps.size>0,
    // The level pieces, for the checks: how many stand apart from their first place.
    stats:()=>({levels:active?.levels.length??0,parted:active?active.levels.filter(level=>level.holder.position.subtract(active.origin).length()>.5).length:0,lamps:lamps.size,...(active?.charges&&{charges:active.charges.stats()})}),
    sync(state,elapsed){
      const row=state.stationBreakups?.[0];
      if(active&&(!row||row.id!==active.id||active.source.isDisposed()))release();
      if(row){
        if(!active){const source=rootFor(row.portId);if(source)try{begin(row,source);}catch(error){console.error('station breakup failed',error);release();}}
        // The frame clock runs slow when frames are long. Follow the row closely: the music and the thuds are timed from it.
        if(active){const shown=active.age+elapsed-active.at,off=row.age-shown;active.age=active.at===0||Math.abs(off)>.12?row.age:shown+off*.1;active.at=elapsed;}
      }
      if(state.runningLights?.length||lamps.size)syncLights(state.runningLights??[]);
    },
    frame(elapsed){
      if(active)frameLevels(active.age+elapsed-active.at);
      for(const [id,lamp] of lamps){
        lamp.born??=elapsed;
        const model=modelFor?.(id),place=model?.getAbsolutePosition?.(),on=clamp((elapsed-lamp.born)/.7),wide=model?.metadata?.radius??7;
        [lamp.port,lamp.star].forEach((mesh,i)=>{
          mesh.setEnabled(on>0);
          mesh.position.set(place?.x??lamp.at[0],(place?.y??lamp.at[1])+(i?-1:1)*wide*.4,place?.z??lamp.at[2]);
          // Never smaller than about ten pixels: a lit ship has to read as lit from the far end of a line.
          const far=scene.activeCamera?B.Vector3.Distance(scene.activeCamera.globalPosition,mesh.position):0;
          mesh.scaling.setAll((i?.6:1)*Math.max(4,wide*.5,far*.017)*on);mesh.visibility=on*(i?.7:1);
        });
      }
    },
    dispose(){release();syncLights([]);for(const material of materials)material.dispose();for(const texture of textures)texture.dispose();}
  };
}
