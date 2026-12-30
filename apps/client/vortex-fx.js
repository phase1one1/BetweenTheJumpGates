// Own jump points. The sim moves a full-size hull through the aperture. The
// hull shader clips the unseen half, even when viewed from behind the disc.
import {vortexPalettes,createVortexSpirals} from './vortex-art.js';
import {createFunnel} from './vortex-funnel.js';
import {throatSeen,vortexPlane} from './transit-plane.mjs';
import {registerTransitHull} from './gate-crossing.js';
import {fadesAway} from './shadow-fade.js';
import {vortexTiming} from '../../packages/sim/jump-fx.mjs';

const OPEN_SECONDS=.7,CLOSE_SECONDS=.8;
const clamp=value=>Math.max(0,Math.min(1,value));
const ease=value=>value*value*(3-2*value);

export function createVortexFx(B,scene){
  const spirals=createVortexSpirals(scene,512,{gold:true});
  const materials=[],textures=[];
  function radial(name,paint){
    const texture=new B.DynamicTexture(name,{width:128,height:128},scene,true);
    const ctx=texture.getContext(),gradient=ctx.createRadialGradient(64,64,0,64,64,64);
    paint(gradient);ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);texture.update();texture.hasAlpha=true;textures.push(texture);return texture;
  }
  function glow(name,texture,additive){
    const material=new B.StandardMaterial(name,scene);
    material.disableLighting=true;material.diffuseColor=B.Color3.Black();material.emissiveColor=B.Color3.Black();// the texture adds its own colour; a white base would blow the disc out
    material.emissiveTexture=texture;material.opacityTexture=texture;material.backFaceCulling=false;material.disableDepthWrite=true;
    if(additive)material.alphaMode=B.Engine.ALPHA_ADD;
    materials.push(material);return material;
  }
  const throatTexture=radial('own vortex throat',gradient=>{gradient.addColorStop(0,'rgba(2,4,10,1)');gradient.addColorStop(.62,'rgba(2,4,10,.96)');gradient.addColorStop(1,'rgba(2,4,10,0)');});
  const throat=glow('own vortex throat',throatTexture,false);
  const sets={};
  for(const [kind,palette] of Object.entries(vortexPalettes)){
    const [r,g,b]=palette.flashCore,[er,eg,eb]=kind==='orange'?[255,203,36]:palette.flashEdge;
    const flashTexture=radial('own vortex flash '+kind,gradient=>{gradient.addColorStop(0,`rgba(${r},${g},${b},1)`);gradient.addColorStop(.35,`rgba(${er},${eg},${eb},.55)`);gradient.addColorStop(1,`rgba(${er},${eg},${eb},0)`);});
    const spiral=glow('own vortex spiral '+kind,spirals[kind],true);spiral.alpha=.82;
    sets[kind]={spiral,flash:glow('own vortex flash '+kind,flashTexture,true)};
  }
  // A spent jump point's meshes wait here, switched off, for the next opening: no new geometry is uploaded mid-fight.
  const live=new Map(),spare=[],SPARE_MAX=4;

  function build(id,kind){
    const set=sets[kind],parts=spare.pop();
    if(parts){
      parts.root.name='own vortex '+id;parts.root.setEnabled(true);
      parts.wall.material=set.spiral;parts.wisps.material=set.flash;parts.flash.material=set.flash;
      return {...parts,kind};
    }
    const root=new B.TransformNode('own vortex '+id,scene);
    const disc=(name,material,order)=>{const mesh=B.MeshBuilder.CreateDisc(name,{radius:1,tessellation:48},scene);mesh.parent=root;mesh.material=material;mesh.isPickable=false;mesh.renderingGroupId=0;mesh.alphaIndex=order;return mesh;};
    return {root,kind,...createFunnel(B,scene,root,set),throat:disc('own vortex throat',throat,1),flash:disc('own vortex flash',set.flash,4)};
  }
  function bindHulls(entry,hulls){
    for(const hull of entry.hulls??[])if(!hulls.has(hull)&&hull.vortexCut===entry.cut)hull.vortexCut=null;
    for(const hull of hulls)if(!entry.hulls?.has(hull)){
      registerTransitHull(hull); // include any decals and attachments added since spawn
      hull.vortexCut=entry.cut;
      hull.vortexPalette=entry.kind;
    }
    entry.hulls=hulls;
  }
  function drop(id){
    const entry=live.get(id);if(!entry)return;
    bindHulls(entry,new Set());live.delete(id);
    const {root,wall,wisps,throat:hole,flash}=entry;
    if(spare.length<SPARE_MAX){root.setEnabled(false);spare.push({root,wall,wisps,throat:hole,flash});}
    else root.dispose(false,false);
  }
  // age in seconds, advanced locally between snapshots so the picture does not step at the snapshot rate
  function clock(entry,age,now){
    if(!entry.seen||entry.seen.age!==age)entry.seen={age,at:now};
    return age+Math.min(.35,now-entry.seen.at);
  }
  // A giant's mouth (`ease` on the row) opens over its whole opening and flashes, slowly, as the middle of the hull goes through.
  function look(mouth,age){
    const {open:opening,hold,tail}=vortexTiming(mouth),large=!!mouth.ease,arriving=mouth.kind==='arrive';
    const over=large?opening:OPEN_SECONDS;
    // Half the way through the crossing: early for a ship that comes out fast, late for one that gathers speed.
    const middle=opening+(arriving?1-Math.SQRT1_2:Math.SQRT1_2)*(hold-opening),width=(hold-opening)/4;
    if(arriving){
      const open=age<hold?ease(clamp(age/over)):1-ease(clamp((age-hold)/tail));
      return {open,flash:Math.max(0,1-(large?Math.abs(age-middle)/width:Math.abs(age-.45)/.5))};
    }
    return {open:ease(clamp(age/over)),flash:Math.max(0,1-(large?Math.abs(age-middle)/width:Math.abs(age-hold)/.4))*.8};
  }
  function place(entry,age,reduced,fade=1){
    // The sim radius is 80% of hull reach. Keep even a tall dorsal fin
    // inside the bright part of the feathered spiral as it crosses.
    const {open:amount,flash}=look(entry.mouth,age),open=amount*fade,radius=entry.mouth.radius*1.25*(.15+.85*open);
    entry.open=open;entry.reach=radius;
    const depth=(entry.kind==='blue'?-1:1)*radius*1.62;
    entry.throat.position.z=depth;entry.throat.scaling.setAll(radius*.265);
    entry.wall.scaling.set(radius*1.15,radius*1.15,depth);
    entry.wisps.scaling.copyFrom(entry.wall.scaling);
    const turn=-vortexPalettes[entry.kind].spin*age*(reduced?.26:1.35);
    entry.wall.rotation.z=turn;entry.wisps.rotation.z=turn*1.85;
    entry.flash.scaling.setAll(entry.mouth.radius*(.3+.6*flash)*(reduced?.6:1));
    entry.wall.visibility=open;entry.wisps.visibility=open*(reduced?.23:.45);
    const eye=scene.activeCamera?.globalPosition;
    entry.throat.visibility=open*(eye?throatSeen(eye,entry.root.position,entry.cut,Math.abs(depth),radius*1.15):1);entry.flash.visibility=(reduced?.2:.56)*flash;
    entry.throat.setEnabled(entry.throat.visibility>.01);entry.wall.setEnabled(open>.01);entry.wisps.setEnabled(open>.01);entry.flash.setEnabled(flash>.02);
  }
  return {
    sync(state,roots,seconds,reduced=false){
      const now=seconds,seen=new Map();
      for(const row of state.traffic??[]){
        const fx=row.vortex;
        if(!fx||fadesAway(row)||![fx.age,fx.radius,fx.x,fx.y,fx.z].every(Number.isFinite))continue;
        const id=fx.shared??row.id,hull=roots?.get(row.id);
        if(!seen.has(id))seen.set(id,{row,fx,hulls:new Set()});
        if(hull)seen.get(id).hulls.add(hull);
      }
      for(const [id,{row,fx,hulls}] of seen){
        const kind=fx.kind==='arrive'?'blue':'orange';
        let entry=live.get(id);
        if(entry&&(entry.kind!==kind||entry.closeAt!=null||entry.seen.age>fx.age)){drop(id);entry=null;}
        if(!entry){
          // The ship may turn away while the mouth is closing. Freeze both
          // the disc and its plane on the original heading.
          const yaw=fx.yaw??row.yaw??0,pitch=fx.pitch??row.pitch??0;
          entry=build(id,kind);
          entry.mouth=fx;
          entry.cut=vortexPlane(fx,yaw,pitch);
          entry.root.position.set(fx.x,fx.y,fx.z);entry.root.rotation.set(-pitch,yaw,0);
          live.set(id,entry);
        }
        bindHulls(entry,hulls);
        place(entry,clock(entry,fx.age,now),reduced);
      }
      // A ship that left the snapshot (it went through its jump point) leaves the jump point to close on its own.
      for(const [id,entry] of live){
        if(seen.has(id))continue;
        if(entry.mouth.kind==='arrive'){drop(id);continue;}
        bindHulls(entry,new Set());
        entry.closeAt??=now;
        const {hold,tail}=vortexTiming(entry.mouth),closing=entry.mouth.ease?tail:CLOSE_SECONDS;
        const closed=(now-entry.closeAt)/closing;
        if(closed>=1){drop(id);continue;}
        place(entry,hold+closed*closing,reduced,1-ease(closed));
      }
    },
    /** The soft glow of a jump point's flash, 'orange' or 'blue'. Shared: use a mesh's visibility for its strength. */
    flashOf:kind=>sets[kind].flash,
    liveCount:()=>live.size,
    spareCount:()=>spare.length,
    // Appends each live mouth in world space, for the star lens.
    mouths(into){
      for(const {root,reach,open} of live.values())if(open>0)into.push({x:root.position.x,y:root.position.y,z:root.position.z,radius:reach,open});
      return into;
    },
    dispose(){for(const id of [...live.keys()])drop(id);for(const parts of spare.splice(0))parts.root.dispose(false,false);for(const material of materials)material.dispose();for(const texture of textures)texture.dispose();for(const texture of Object.values(spirals))texture.dispose();},
  };
}
