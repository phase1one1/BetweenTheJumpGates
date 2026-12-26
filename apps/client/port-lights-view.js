// Port lights a mission switches (packages/sim/station-lights.mjs): `state.stationLights` rows on the fixtures of station-lights.json.
// A row of windows is a dark strip on the hull with lit panes; a lamp is a housing on an arm with a glass globe. Both carry a soft glow that
// keeps a least size on the screen, so a lamp still reads as a lamp from a kilometre and more.
import fixtures from '../../content/systems/station-lights.json' with {type:'json'};
import {LIGHT_COLORS,SWEEP_TAIL} from '../../packages/sim/station-lights.mjs';

const PANE=[4.6,3.4],clamp=value=>Math.max(0,Math.min(1,value));
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
const mix=(a,b,f)=>a.map((value,i)=>value+(b[i]-value)*f);
const WHITE=[1,1,1],DARK=[.012,.016,.022];
/** One pane of a row `at` 0..1 along it: [strength 0..1.6, how white 0..1]. */
export function paneLight(row,at,age){
  const play=row.play;
  if(play?.kind==='sweep'&&age<play.seconds+SWEEP_TAIL){
    const since=age-at*play.seconds;
    if(since<0)return [play.from?1:0,0];
    return since<.12?[1.6,1]:[1.6*(1-clamp((since-.12)/(SWEEP_TAIL-.12)))**1.6,1];
  }
  if(play?.kind==='flash'){const lit=flashLight(play,age);if(lit!==null)return [lit*1.6,.6];}
  return [row.lit?1:0,0];
}
/** A signal: `times` flashes, each a quick rise, a hold and a fall, dark between; an uneven hand shortens and drags them. Null when it is over. */
export function flashLight(play,age){
  if(age>=play.seconds*play.times)return null;
  const index=Math.floor(age/play.seconds),part=age/play.seconds-index;
  const late=play.uneven?[.0,.22,.06,.3,.12][index%5]:.05,hold=play.uneven?[.5,.3,.42,.24,.36][index%5]:.45;
  return clamp((part-late)/.06)*clamp((late+hold-part)/.14);
}
export function createPortLightsView(B,scene,{glowTexture}){
  const live=new Map(),scratch=new B.Vector3();
  const flat=(name,color)=>{const mat=new B.StandardMaterial(name,scene);mat.disableLighting=true;mat.diffuseColor=B.Color3.Black();mat.specularColor=B.Color3.Black();mat.emissiveColor=new B.Color3(...color);return mat;};
  const additive=(name,color)=>{const mat=flat(name,color);mat.emissiveTexture=null;mat.opacityTexture=glowTexture();mat.alphaMode=B.Engine.ALPHA_ADD;mat.disableDepthWrite=true;mat.backFaceCulling=false;return mat;};
  function quads(name,root,centres,right,up,[w,h],material){
    const positions=[],indices=[],uvs=[];
    for(const c of centres){
      const base=positions.length/3;
      for(const [sx,sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]){for(let k=0;k<3;k++)positions.push(c[k]+right[k]*sx*w/2+up[k]*sy*h/2);uvs.push((sx+1)/2,(sy+1)/2);}
      indices.push(base,base+1,base+2,base,base+2,base+3);
    }
    const mesh=new B.Mesh(name,scene),data=new B.VertexData();
    Object.assign(data,{positions,indices,uvs,colors:new Array(centres.length*16).fill(1)});data.applyToMesh(mesh,true);
    mesh.parent=root;mesh.material=material;mesh.isPickable=false;return mesh;
  }
  const paint=(mesh,colors)=>mesh.updateVerticesData('color',colors);
  function buildWindows(root,spec){
    const along=spec.to.map((value,i)=>value-spec.from[i]),length=Math.hypot(...along),right=along.map(value=>value/length),out=spec.out;
    const up=[out[1]*right[2]-out[2]*right[1],out[2]*right[0]-out[0]*right[2],out[0]*right[1]-out[1]*right[0]];
    const centres=Array.from({length:spec.count},(_,i)=>spec.from.map((value,k)=>value+along[k]*i/(spec.count-1)));
    const lift=(list,d)=>list.map(c=>c.map((value,k)=>value+out[k]*d));
    // The gallery the windows sit in: a lit metal box that reaches back into the hull, with a dark recess behind the panes.
    const hull=new B.StandardMaterial('port window gallery',scene);hull.diffuseColor=new B.Color3(.42,.45,.48);hull.specularColor=new B.Color3(.05,.05,.05);
    const recess=flat('port window recess',[.02,.025,.03]);recess.backFaceCulling=false;
    const middle=spec.from.map((value,k)=>value+along[k]/2),pitch=length/(spec.count-1),wide=length+pitch*1.8,deep=14;
    const box=B.MeshBuilder.CreateBox('port window gallery',{width:wide,height:PANE[1]*2.7,depth:deep},scene),place=new B.Vector3(...middle);
    box.parent=root;box.material=hull;box.isPickable=false;box.position.copyFrom(place.subtract(new B.Vector3(...out).scale(deep/2)));box.rotationQuaternion=B.Quaternion.RotationQuaternionFromAxis(new B.Vector3(...right),new B.Vector3(...up),B.Vector3.Cross(new B.Vector3(...right),new B.Vector3(...up)));
    quads('port window recess',root,lift([middle],.15),right,up,[length+pitch,PANE[1]*1.6],recess);
    const pane=flat('port window panes',WHITE);pane.backFaceCulling=false;
    const glow=additive('port window glow',WHITE),glows=quads('port window glows',root,lift(centres,1.2),right,up,[pitch*3.4,PANE[1]*5.2],glow);
    glows.hasVertexAlpha=true;// a pane's strength is in its vertex alpha: without this a dark window keeps its full glow
    return {materials:[hull,recess,pane,glow],count:spec.count,panes:quads('port windows',root,lift(centres,.35),right,up,[Math.min(PANE[0],pitch*.68),PANE[1]],pane),glows};
  }
  function buildLamp(root,spec){
    const arm=spec.at.map((value,k)=>value-spec.mount[k]),length=Math.hypot(...arm),metal=flat('port lamp metal',[.075,.085,.095]),glass=flat('port lamp glass',WHITE),halo=additive('port lamp halo',WHITE);
    const at=new B.Vector3(...spec.at),direction=new B.Vector3(...arm).scale(1/length);
    const pole=B.MeshBuilder.CreateBox('port lamp arm',{width:1.4,height:1.4,depth:length},scene);
    pole.parent=root;pole.position.copyFrom(at.subtract(direction.scale(length/2)));pole.lookAt(at);pole.material=metal;
    const cap=B.MeshBuilder.CreateCylinder('port lamp cap',{diameterTop:3.4,diameterBottom:7.4,height:2.2,tessellation:16},scene);
    cap.parent=root;cap.position.copyFromFloats(spec.at[0],spec.at[1]+3.1,spec.at[2]);cap.material=metal;
    const base=B.MeshBuilder.CreateCylinder('port lamp base',{diameter:5,height:1.2,tessellation:16},scene);
    base.parent=root;base.position.copyFromFloats(spec.at[0],spec.at[1]-2.9,spec.at[2]);base.material=metal;
    const globe=B.MeshBuilder.CreateSphere('port lamp globe',{diameter:5.2,segments:12},scene);
    globe.parent=root;globe.position.copyFrom(at);globe.material=glass;
    const disc=(name)=>{const mesh=B.MeshBuilder.CreateDisc(name,{radius:1,tessellation:24},scene);mesh.parent=root;mesh.position.copyFrom(at);mesh.material=halo;mesh.billboardMode=B.Mesh.BILLBOARDMODE_ALL;return mesh;};
    const parts={materials:[metal,glass,halo],glass,halo,globe,wide:disc('port lamp halo'),core:disc('port lamp core')};
    for(const mesh of [pole,cap,base,globe,parts.wide,parts.core])mesh.isPickable=false;
    return parts;
  }
  function drop(key){const entry=live.get(key);if(!entry)return;entry.root.dispose(false,false);for(const mat of entry.parts.materials)mat.dispose(false,false);live.delete(key);}
  function drawWindows(entry,age){
    const {row,parts}=entry,n=parts.count,tint=rgb(LIGHT_COLORS[row.color]??LIGHT_COLORS.warm),panes=[],glows=[];
    for(let i=0;i<n;i++){
      const [strength,white]=paneLight(row,i/(n-1),age),color=mix(tint,WHITE,Math.max(white,clamp(strength-1)));
      const pane=mix(DARK,color,clamp(strength)),halo=.24*strength+(white&&strength>1?.62:0);
      for(let k=0;k<4;k++){panes.push(...pane,1);glows.push(...color,Math.min(1,halo));}
    }
    paint(parts.panes,panes);paint(parts.glows,glows);
  }
  function drawLamp(entry,age,camera){
    const {row,parts}=entry,flash=row.play?.kind==='flash'?flashLight(row.play,age):null,strength=flash===null?(row.lit?1:0):flash*1.5;
    const tint=rgb(LIGHT_COLORS[row.color]??LIGHT_COLORS.warm),bright=clamp(strength);
    parts.glass.emissiveColor.set(...mix([.06,.07,.08],mix(tint,WHITE,.45),bright));parts.halo.emissiveColor.set(...tint);
    const distance=B.Vector3.Distance(camera,parts.globe.getAbsolutePosition());
    for(const [mesh,size,share,alpha] of [[parts.wide,26,.055,.72],[parts.core,8,.017,1]]){
      mesh.setEnabled(strength>.02);mesh.visibility=Math.min(1,alpha*Math.min(1.2,strength));mesh.scaling.setAll(Math.max(size,distance*share)*(.75+.25*strength));
    }
  }
  return {
    sync(state,seconds){
      const wanted=new Set();
      for(const row of state.stationLights??[]){
        const [portId,id]=row.key.split('/'),spec=fixtures[portId]?.rows[id],site=state.sites?.find(item=>item.id===portId);
        if(!spec||!site)continue;
        wanted.add(row.key);
        let entry=live.get(row.key);
        if(!entry){
          const root=new B.TransformNode('port light '+row.key,scene);
          entry={root,kind:spec.kind,parts:spec.kind==='lamp'?buildLamp(root,spec):buildWindows(root,spec)};live.set(row.key,entry);
        }
        entry.root.position.set(site.x,site.y,site.z);
        const next=JSON.stringify([row.lit,row.color,row.play?.kind]);
        entry.dirty||=entry.look!==next;entry.look=next;
        if(entry.row?.play?.age!==row.play?.age||!entry.row)entry.clock={age:row.play?.age??Infinity,at:seconds};
        entry.row=row;
      }
      for(const key of live.keys())if(!wanted.has(key))drop(key);
    },
    active:()=>live.size>0,
    frame(seconds){
      const camera=scene.activeCamera?.globalPosition??scratch;
      for(const entry of live.values()){
        const age=entry.clock.age+Math.min(.35,seconds-entry.clock.at);
        if(entry.kind==='lamp')drawLamp(entry,age,camera);
        else if(entry.dirty||entry.row.play){drawWindows(entry,age);entry.dirty=false;}
      }
    },
    dispose(){for(const key of [...live.keys()])drop(key);},
  };
}
