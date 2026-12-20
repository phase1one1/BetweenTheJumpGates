import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {PointLight} from '@babylonjs/core/Lights/pointLight.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {capitalScale,hullSpatialScale} from '../../packages/sim/capital-hulls.mjs';
import {sharlinDischargePaths} from './sharlin.js';

const sharlinFinPaths=sharlinDischargePaths();

// Lighting responds to the displayed shot stream. It never predicts a salvo,
// adds a second beam or moves the authoritative bore/impact direction.
export function createFleetBatteryEffects(scene){
  const active=new Set(),seen=new Set(),idle=[],spills=new Map();
  let primed=false;
  function finish(name,color,alpha=1){
    const mat=new StandardMaterial(name,scene);mat.emissiveColor=Color3.FromHexString(color);
    mat.disableLighting=true;mat.alpha=alpha;mat.alphaMode=Constants.ALPHA_ADD;mat.disableDepthWrite=true;
    return mat;
  }
  // The first discharge occupies the spare lighting slot until the hull leaves.
  // Intensity alone changes on later shots. Never use an empty include list
  // (it means every mesh), or attach a local light to a shared instance source.
  function lightFor(root){
    if(spills.has(root))return spills.get(root);
    const lit=root.getChildMeshes().filter(m=>!m.isAnInstance && m.material && !m.material.disableLighting &&
      m.lightSources.length<m.material.maxSimultaneousLights);
    if(!lit.length)return null;
    const spill=new PointLight('battery reflected spill',Vector3.Zero(),scene);
    spill.parent=root;spill.includedOnlyMeshes=lit;
    spills.set(root,spill);
    spill.onDisposeObservable.addOnce(()=>spills.delete(root));
    return spill;
  }
  function build(shot,root,key){
    const color=shot.weaponId==='omegaLaser'?'#ff713e':shot.weaponId==='sharlinNeutron'?'#5ee9ff':'#dd65ef';
    const hot=finish('discharged battery '+shot.id,color),halo=finish('battery corona '+shot.id,color,.28);
    const origin=Vector3.FromArray(shot.muzzle),parts=[];
    const core=MeshBuilder.CreateSphere('firing aperture',{diameter:1,segments:10},scene);
    core.parent=root;core.position.copyFrom(origin);core.material=hot;core.isPickable=false;parts.push(core);
    const corona=core.clone('discharge corona');corona.material=halo;parts.push(corona);
    const fan=MeshBuilder.CreateCylinder('directional muzzle fan',{height:13,diameterBottom:.6,diameterTop:12,tessellation:5,sideOrientation:2},scene);
    fan.bakeTransformIntoVertices(Matrix.RotationX(Math.PI/2).multiply(Matrix.Translation(0,0,6.5)));
    fan.parent=root;fan.position.copyFrom(origin);fan.material=halo;fan.isPickable=false;parts.push(fan);
    const paths=[];
    if(shot.weaponId==='omegaLaser'){
      // Three short induction sections stage aft-to-forward on the actual bank.
      for(let i=0;i<3;i++){
        const ring=MeshBuilder.CreateTorus('Omega discharge collar',{diameter:3.3,thickness:.34,tessellation:16},scene);
        ring.parent=root;ring.position.copyFrom(origin);ring.position.z-=i*2.4;
        ring.rotation.x=Math.PI/2;ring.material=hot;ring.isPickable=false;paths.push(ring);
      }
    }else if(shot.weaponId==='sharlinNeutron'){
      // Surface energy runs down the existing axial fin rather than creating
      // additional firing ports. The one real emitter still owns the beam.
      // The paths sample the authored fin profile once. They use the same
      // length, width and height normalization as the symmetric hull.
      const scale=capitalScale(shot.sourceHullId)*hullSpatialScale(shot.sourceHullId);
      for(const path of sharlinFinPaths){
        const points=path.map(([x,y,z])=>new Vector3(x*scale,y*scale,z*scale));
        const vein=MeshBuilder.CreateTube('Minbari fin discharge',{path:[...points,origin],radius:1.4,tessellation:6},scene);
        vein.parent=root;vein.material=hot;vein.isPickable=false;paths.push(vein);
      }
    }else{
      // Alternating jaws illuminate the cutter pulse; the sweep stays on the
      // emitter's surface and cannot imply damage along a false swept bearing.
      for(const side of [-1,1]){
        const jaw=shot.weaponId==='shadowSlicer'?[[side*11,7.2,37],[side*5,4.6,40]]:[[side*7,2,7],[side*4.5,2.3,14]];
        const points=[...jaw,shot.muzzle].map(p=>Vector3.FromArray(p));
        const vein=MeshBuilder.CreateTube('Shadow cutter jaw',{path:points,radius:1.15,tessellation:6},scene);
        vein.parent=root;vein.material=hot;vein.isPickable=false;paths.push(vein);
      }
    }
    return {key,hot,halo,core,corona,fan,parts:[...parts,...paths],paths};
  }
  function add(shot,root){
    // Geometry includes the precise emitter offset and the scaled fin profile.
    const key=shot.weaponId+':'+shot.sourceHullId+':'+shot.muzzle.join(',');
    const index=idle.findIndex(item=>item.key===key);
    const fx=index<0?build(shot,root,key):idle.splice(index,1)[0];
    for(const mesh of fx.parts){mesh.parent=root;mesh.setEnabled(true);mesh.isVisible=true;}
    const bore=new Vector3(Math.sin(shot.yaw??0)*Math.cos(shot.pitch??0),Math.sin(shot.pitch??0),Math.cos(shot.yaw??0)*Math.cos(shot.pitch??0));
    Vector3.TransformNormalToRef(bore,Matrix.Invert(root.computeWorldMatrix(true)),bore);bore.normalize();
    fx.fan.rotation.set(-Math.atan2(bore.y,Math.hypot(bore.x,bore.z)),Math.atan2(bore.x,bore.z),0);
    const spill=lightFor(root);
    if(spill){
      spill.position.copyFrom(fx.core.position).addInPlaceFromFloats(0,2,-2);
      spill.diffuse.copyFrom(fx.hot.emissiveColor);
      spill.range=shot.weaponId==='sharlinNeutron'?50:22;
    }
    active.add(Object.assign(fx,{root,shot,age:0,spill}));
  }
  function dispose(fx){
    for(const mesh of fx.parts)mesh.dispose();
    fx.hot.dispose();fx.halo.dispose();
  }
  function retire(fx){
    active.delete(fx);
    if(fx.spill)fx.spill.intensity=0;
    if(fx.root.isDisposed() || idle.length>=32){dispose(fx);return;}
    for(const mesh of fx.parts){mesh.setEnabled(false);mesh.parent=null;}
    fx.shot=fx.root=fx.spill=null;
    idle.push(fx);
  }
  function frame(shots,lookup,dt){
    // First exposure is a snapshot baseline, including a late join. Only a
    // subsequently published ID starts a local discharge sequence.
    if(!primed){for(const shot of shots)seen.add(shot.id);primed=true;}
    for(const shot of shots){
      if(seen.has(shot.id))continue;seen.add(shot.id);
      if(!['omegaLaser','hybridSpinal','sharlinNeutron','shadowRay','shadowSlicer'].includes(shot.weaponId)||!shot.muzzle)continue;
      const root=lookup(shot.ownerId);
      if(root && !root.metadata?.pendingHull && root.metadata?.hullId===shot.sourceHullId)add(shot,root);
    }
    // Shot IDs are monotone for a room; retain a generous bounded recent set.
    if(seen.size>2048){const keep=[...seen].slice(-1024);seen.clear();for(const id of keep)seen.add(id);}
    for(const fx of active){
      fx.age+=Math.min(.1,dt);
      const hold=fx.shot.span ?? 0;
      if(fx.age>hold+.56||fx.root.isDisposed()){
        retire(fx);continue;
      }
      // A held beam keeps its aperture lit for the whole discharge, then the usual fade begins.
      const since=Math.max(0,fx.age-hold),fade=Math.max(0,1-since/.56),flash=Math.max(Math.exp(-fx.age*13),hold>0&&since===0?.5:0);
      const width=fx.shot.weaponId==='omegaLaser'?6:fx.shot.weaponId==='sharlinNeutron'?5.5:4.5;
      fx.core.scaling.setAll(width*(.45+flash));fx.core.visibility=fade;
      fx.corona.scaling.setAll(width*(2.4+fx.age*3));fx.corona.visibility=flash*.72;
      fx.fan.visibility=Math.exp(-fx.age*17);
      if(fx.spill)fx.spill.intensity=35*Math.exp(-fx.age*10);
      fx.paths.forEach((part,i)=>{
        const stage=fx.shot.weaponId==='omegaLaser'?Math.max(0,1-Math.abs(fx.age-(2-i)*.035)*8):fade;
        part.visibility=['shadowRay','shadowSlicer'].includes(fx.shot.weaponId)?fade*(.32+.68*Math.max(0,Math.cos(fx.age*35-i*Math.PI))):stage*fade;
      });
    }
  }
  function reset(){
    for(const fx of active)dispose(fx);
    for(const fx of idle)dispose(fx);
    for(const light of spills.values())light.dispose();
    active.clear();idle.length=0;spills.clear();seen.clear();primed=false;
  }
  scene.onDisposeObservable.addOnce(reset);
  return {frame,reset};
}
