// The countdown's charging weapon (packages/sim/charge-beam.mjs, chapter 4.4). One input from the pilot's own snapshot:
//   state.chargeBeams  [{id, seconds, age, ships:[[x,y,z],...], ids:[shipId,...]}]   one row per charge in this system; the living platforms
//   A row with `aim` ([[x,y,z],...], one per ship) points its lines there and not at the planet.
//   With `reach` (metres) a line is only a short, faint, pulsing stretch that shows where the guns point: nothing has been fired.
// Optional hook: `modelFor(shipId)` returns a ship's client model; when it has `setCharge(f)` (0..1 nozzle glow) the view calls it every sync
// with the charge, and with 0 for a ship that dropped out of the row.
// Each platform gets a glow and an aim line. A hull with a weapon focus instead gathers light at that emitter.
// Everything is cosmetic. Meshes and materials come from a small fixed pool, built once on first use and disposed with the view.
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {planetKillerFocus} from '../../packages/sim/vorlon-ships.mjs';

const MAX_SHIPS=8;
const clamp=value=>Math.max(0,Math.min(1,value));

export function createChargeBeamView(B,scene,{body,modelFor}){
  const centre=new B.Vector3(body.x,body.y,body.z),radius=body.radius;
  const materials=[],textures=[],meshes=[];
  let slots=null,gather,focusLight,focusRow;
  const localFocus=new B.Vector3(...planetKillerFocus);
  const seen=new Map();// row id -> {age, at}
  const charged=new Set();// ship ids whose model was last given a charge
  const setModel=(id,value)=>{modelFor?.(id)?.metadata?.setCharge?.(value);};

  function material(name,color){
    const mat=new B.StandardMaterial(name,scene);
    mat.disableLighting=true;mat.diffuseColor=B.Color3.Black();mat.emissiveColor=B.Color3.FromHexString(color);mat.backFaceCulling=false;mat.disableDepthWrite=true;
    mat.alphaMode=B.Engine.ALPHA_ADD;materials.push(mat);return mat;
  }
  function build(){
    const texture=new B.DynamicTexture('charge glow',{width:64,height:64},scene,true),ctx=texture.getContext(),gradient=ctx.createRadialGradient(32,32,0,32,32,32);
    gradient.addColorStop(0,'rgba(255,255,255,1)');gradient.addColorStop(.3,'rgba(170,220,255,.7)');gradient.addColorStop(1,'rgba(90,150,255,0)');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);texture.update();texture.hasAlpha=true;textures.push(texture);
    const glowMaterial=material('charge glow','#ffffff');glowMaterial.emissiveTexture=texture;glowMaterial.opacityTexture=texture;glowMaterial.emissiveColor=B.Color3.Black();
    const lineMaterial=material('charge aim line','#9fd8ff');
    slots=[];
    for(let i=0;i<MAX_SHIPS;i++){
      const glow=B.MeshBuilder.CreateDisc('charge glow',{radius:1,tessellation:20,sideOrientation:B.Mesh.DOUBLESIDE},scene);
      glow.material=glowMaterial;glow.isPickable=false;glow.billboardMode=B.Mesh.BILLBOARDMODE_ALL;glow.setEnabled(false);
      const line=B.MeshBuilder.CreateBox('charge aim line',{width:1,height:1,depth:1},scene);
      line.material=lineMaterial;line.isPickable=false;line.setEnabled(false);
      meshes.push(glow,line);slots.push({glow,line});
    }
    focusLight=B.MeshBuilder.CreateDisc('weapon focus charge',{radius:1,tessellation:20,sideOrientation:B.Mesh.DOUBLESIDE},scene);
    focusLight.material=glowMaterial;focusLight.isPickable=false;focusLight.billboardMode=B.Mesh.BILLBOARDMODE_ALL;
    focusLight.setEnabled(false);meshes.push(focusLight);
  }
  function buildGather(){
    gather=new B.Mesh('inward weapon charge',scene);
    const positions=[],colors=[],indices=[];
    for(let i=0;i<32;i++){
      const y=1-(i+.5)/16,a=i*2.39996,r=Math.sqrt(1-y*y);
      positions.push(r*Math.cos(a),y,r*Math.sin(a));
      colors.push(1,1,1,(i*.618034)%1);indices.push(i);
    }
    Object.assign(new B.VertexData(),{positions,colors,indices}).applyToMesh(gather);
    const shader=new ShaderMaterial('inward weapon charge',scene,{
      vertexSource:`precision highp float;
        attribute vec3 position;
        attribute vec4 color;
        uniform mat4 worldViewProjection;
        uniform float time,charge;
        varying float light;
        void main(){
          float life=fract(color.a+time*(.64+.55*charge));
          float remaining=1.-life;
          gl_Position=worldViewProjection*vec4(position*(.05+remaining*remaining),1.);
          gl_PointSize=(2.5+3.*charge)*(1.-.42*remaining);
          light=smoothstep(0.,.22,life)*smoothstep(0.,.18,remaining)*charge;
        }`,
      fragmentSource:`precision highp float;
        varying float light;
        void main(){
          vec2 p=gl_PointCoord-.5;
          gl_FragColor=vec4(.74,.94,.72,exp(-dot(p,p)*15.)*light);
        }`,
    },{attributes:['position','color'],uniforms:['worldViewProjection','time','charge'],needAlphaBlending:true});
    shader.pointsCloud=true;shader.alphaMode=B.Engine.ALPHA_ADD;shader.disableDepthWrite=true;
    gather.material=shader;gather.isPickable=false;meshes.push(gather);materials.push(shader);
  }
  function hideFocus(){
    focusRow?.model.metadata?.weaponFocus?.setEnabled(false);
    focusRow=null;focusLight?.setEnabled(false);gather?.setEnabled(false);
  }
  function hideAll(){if(slots)for(const slot of slots){slot.glow.setEnabled(false);slot.line.setEnabled(false);}}
  const point=new B.Vector3(),surface=new B.Vector3();
  return {
    sync(state,seconds){
      const rows=state.chargeBeams??[];
      if(!rows.length){seen.clear();hideAll();hideFocus();for(const id of charged)setModel(id,0);charged.clear();return;}
      if(!slots)build();
      let used=0,nextFocus=null;const live=new Set(),now=new Set();
      for(const row of rows){
        live.add(row.id);
        let mark=seen.get(row.id);
        if(!mark||mark.age!==row.age){mark={age:row.age,at:seconds};seen.set(row.id,mark);}
        const charge=clamp((row.age+Math.min(.35,seconds-mark.at))/Math.max(1,row.seconds));
        row.ids?.forEach(id=>{now.add(id);setModel(id,charge);});
        for(const [i,ship] of row.ships.entries()){
          const id=row.ids?.[i],model=modelFor?.(id);
          if(model?.metadata?.weaponFocus||state.traffic?.some(entry=>entry.id===id&&entry.hullId==='vorlon-planet-killer')){
            if(model?.metadata?.weaponFocus)nextFocus={model,row,mark};
            continue;
          }
          if(used>=MAX_SHIPS)break;
          const slot=slots[used++];
          point.set(ship[0],ship[1],ship[2]);
          if(row.aim?.[i]){
            surface.set(...row.aim[i]);
            const full=B.Vector3.Distance(point,surface);
            if(row.reach<full)surface.subtractInPlace(point).scaleInPlace(row.reach/full).addInPlace(point);
          }
          else{
            const toward=point.subtract(centre),length=toward.length();
            if(!(length>radius)){slot.glow.setEnabled(false);slot.line.setEnabled(false);continue;}
            surface.copyFrom(centre).addInPlace(toward.scale(radius*1.002/length));
          }
          slot.glow.position.copyFrom(point);slot.glow.scaling.setAll(6+34*charge*charge);slot.glow.visibility=.15+.85*charge;slot.glow.setEnabled(true);
          const span=B.Vector3.Distance(point,surface);
          slot.line.position.copyFrom(point.add(surface).scale(.5));slot.line.scaling.set(.5+2.5*charge,.5+2.5*charge,span);slot.line.lookAt(surface);
          if(row.reach){const thin=.4+.5*charge;slot.line.scaling.set(thin,thin,span);}
          slot.line.visibility=row.reach?(.06+.16*charge)*(.6+.4*Math.sin(seconds*4)):.12+.6*charge;slot.line.setEnabled(span>1);
        }
      }
      for(let i=used;i<MAX_SHIPS;i++)if(slots[i]){slots[i].glow.setEnabled(false);slots[i].line.setEnabled(false);}
      for(const id of [...seen.keys()])if(!live.has(id))seen.delete(id);
      for(const id of charged)if(!now.has(id))setModel(id,0);
      charged.clear();for(const id of now)charged.add(id);
      if(focusRow?.model!==nextFocus?.model)hideFocus();
      focusRow=nextFocus;
    },
    active:()=>!!focusRow,
    frame(seconds,reduced){
      if(!focusRow)return;
      const {model,row,mark}=focusRow,focus=model.metadata.weaponFocus;
      const age=row.age+Math.min(.35,seconds-mark.at);
      const decay=clamp(1-(age-row.seconds)/.65),charge=clamp(age/row.seconds)*decay;
      const active=charge>.01&&model.isEnabled();
      focus.setEnabled(active);
      focusLight.setEnabled(active);
      if(!active){gather?.setEnabled(false);return;}
      model.computeWorldMatrix();
      B.Vector3.TransformCoordinatesToRef(localFocus,model.getWorldMatrix(),focusLight.position);
      focusLight.scaling.setAll(30+210*charge*charge);
      focusLight.visibility=.25+.75*charge;
      if(!gather)buildGather();
      gather.position.copyFrom(focusLight.position);
      gather.scaling.setAll(650+180*charge);
      gather.material.setFloat('time',reduced?0:seconds).setFloat('charge',charge);
      gather.setEnabled(true);
    },
    state:()=>({built:!!slots,glowing:slots?slots.filter(slot=>slot.glow.isEnabled()).length:0}),
    dispose(){
      hideFocus();
      for(const mesh of meshes)mesh.dispose(false,false);for(const mat of materials)mat.dispose(false,true);for(const texture of textures)texture.dispose();
      meshes.length=0;materials.length=0;textures.length=0;slots=null;seen.clear();
    },
  };
}
