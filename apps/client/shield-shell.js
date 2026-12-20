import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {shellFlash} from './weapon-feel.mjs';

// A pooled 3D shield shell: an ellipsoid fitted to the hull's own bounds (measured once with the ship unrotated), parented to
// the ship so it follows it. A shield hit lights it up for a fraction of a second: brightest at the contact, a ring spreading
// across the shell, a fresnel edge glow and (Medium and High) a faint hex pattern. Presentation only.
const skip=/(plume|exhaust|jet|beam|shot|impact|glow|flash|haze|shield|scorch|vapor|smoke|particles|halo|trail|aura|plasma|beacon|signal)/i;
const POOL=8;

const vertexSource=`precision highp float;
  attribute vec3 position; attribute vec3 normal;
  uniform mat4 worldViewProjection; uniform mat4 worldView;
  varying vec3 dir; varying float facing;
  void main(){
    dir=normalize(position);
    vec3 eye=-(worldView*vec4(position,1.)).xyz;
    facing=abs(dot(normalize(mat3(worldView)*normal),normalize(eye)));
    gl_Position=worldViewProjection*vec4(position,1.);
  }`;
const fragmentSource=`precision mediump float;
  uniform vec3 hitDir; uniform vec3 tint; uniform float age; uniform float strength; uniform float pattern; uniform float collapse;
  varying vec3 dir; varying float facing;
  void main(){
    float d=acos(clamp(dot(normalize(dir),hitDir),-1.,1.));
    float fade=pow(1.-age,1.4);
    float flash=exp(-d*d*2.6)*pow(1.-age,2.2);
    float delta=(d-.15-age*2.6)*4.2,ring=exp(-delta*delta)*(1.-age);
    float edge=pow(1.-clamp(facing,0.,1.),2.2);
    vec3 p=dir*13.;
    float cells=1.-smoothstep(.0,.16,min(abs(sin(p.x+sin(p.y*.8)*.9)),min(abs(sin(p.y*1.1+p.z*.6)),abs(sin(p.z+p.x*.7)))));
    float hex=mix(1.,.45+.9*cells,pattern);
    float lit=(.18*fade+flash*1.5+ring*1.1)*hex;
    float intensity=1.9*strength*(lit*(.55+.9*edge)+edge*fade*.35);
    if(collapse>.5){
      // A fractured wave sweeps around the hull, extinguishing the cells
      // behind it. The last rim fades out in the target's shield colour.
      float wave=d-4.1*age+.12*pattern*sin(p.y+p.z+sin(p.x));
      float seam=1.-smoothstep(.03,.36,abs(wave));
      float field=smoothstep(-.12,.06,wave)*(.13+.38*edge)*hex;
      float spark=seam*(.65+.84*edge+pattern*cells*.8);
      float tail=1.-smoothstep(.58,1.,age);
      gl_FragColor=vec4((tint*(field+spark+flash*.35)+vec3(.4)*seam*seam)*tail*strength,1.);
      return;
    }
    gl_FragColor=vec4(tint*intensity,1.);
  }`;

export function createShieldShells(scene,{glow,quality='high'}={}){
  let current=quality;
  const fits=new WeakMap(),pool=[];
  const base=MeshBuilder.CreateSphere('shield shell source',{diameter:2,segments:20},scene);base.setEnabled(false);
  for(let i=0;i<POOL;i++){
    const mesh=base.clone('shield shell '+i);
    const material=new ShaderMaterial('shield shell '+i,scene,{vertexSource,fragmentSource},
      {attributes:['position','normal'],uniforms:['worldViewProjection','worldView','hitDir','tint','age','strength','pattern','collapse']});
    material.alphaMode=Constants.ALPHA_ADD;material.backFaceCulling=false;material.disableDepthWrite=true;
    material.needAlphaBlending=()=>true;
    mesh.material=material;mesh.isPickable=false;mesh.renderingGroupId=0;mesh.setEnabled(false);mesh.alwaysSelectAsActiveMesh=true;
    glow?.add(mesh);
    pool.push({mesh,material,root:null,age:0,life:.4});
  }
  function fitFor(root){
    let fit=fits.get(root);
    if(fit)return fit;
    const quaternion=root.rotationQuaternion?.clone(),euler=root.rotation.clone();
    if(root.rotationQuaternion)root.rotationQuaternion.copyFromFloats(0,0,0,1);else root.rotation.set(0,0,0);
    root.computeWorldMatrix(true);
    for(const child of root.getChildMeshes())child.computeWorldMatrix(true);
    const box=root.getHierarchyBoundingVectors(true,m=>m.getTotalVertices?.()>0 && m.isEnabled() && !skip.test(m.name));
    const origin=root.getAbsolutePosition().clone();
    if(quaternion)root.rotationQuaternion.copyFrom(quaternion);else root.rotation.copyFrom(euler);
    root.computeWorldMatrix(true);
    const half=box.max.subtract(box.min).scale(.5),centre=box.min.add(half).subtract(origin);
    const finite=[half.x,half.y,half.z].every(Number.isFinite) && half.x>0.01;
    fit=finite?{centre,radii:new Vector3(Math.max(2.2,half.x*1.2+.8),Math.max(2,half.y*1.25+.8),Math.max(2.5,half.z*1.2+.8))}
      :{centre:Vector3.Zero(),radii:new Vector3(4,3,6)};
    fits.set(root,fit);
    return fit;
  }
  return {
    setQuality(value){current=value==='low'?'low':value==='medium'?'medium':'high';},
    // Light the shell of `root` for a shield hit. point is the world contact (or localPoint, in root space, when known).
    // Returns true when a shell was shown, so the caller can skip the flat ripple.
    trigger(root,weapon,{point,localPoint,subtle=false,tint=[.45,.88,1],shieldBreak=false}={}){
      if(!root || root.isDisposed?.())return false;
      const flash=shellFlash(weapon,'shield',current);
      if(!flash)return false;
      const fit=fitFor(root);
      let local;
      if(Array.isArray(localPoint))local=Vector3.FromArray(localPoint);
      else if(point){const inverse=Matrix.Invert(root.computeWorldMatrix(true));local=Vector3.TransformCoordinates(point,inverse);}
      else return false;
      const dir=local.subtract(fit.centre);
      dir.x/=fit.radii.x;dir.y/=fit.radii.y;dir.z/=fit.radii.z;
      if(dir.lengthSquared()<1e-6)dir.set(0,1,0);
      dir.normalize();
      const slot=pool.find(s=>s.root===root)??pool.find(s=>!s.root)??pool.reduce((a,b)=>b.age/b.life>a.age/a.life?b:a);
      // A ship removed during a flash also disposes its child meshes.
      // Replenish that slot without growing the pool or replacing its shader.
      if(slot.mesh.isDisposed()){
        slot.mesh=base.clone(slot.material.name);
        slot.mesh.material=slot.material;slot.mesh.isPickable=false;slot.mesh.alwaysSelectAsActiveMesh=true;
        glow?.add(slot.mesh);
      }
      slot.root=root;slot.age=0;slot.life=shieldBreak ? .62 : flash.life;
      const {mesh,material}=slot;
      mesh.parent=root;mesh.position.copyFrom(fit.centre);mesh.scaling.copyFrom(fit.radii);
      material.setVector3('hitDir',dir);
      material.setColor3('tint',Color3.FromArray(tint));
      material.setFloat('strength',flash.strength*(subtle?.35:1));
      material.setFloat('pattern',flash.pattern?1:0);
      material.setFloat('collapse',shieldBreak?1:0);
      material.setFloat('age',0);
      mesh.setEnabled(true);
      return true;
    },
    frame(dt){
      for(const slot of pool){
        if(!slot.root)continue;
        slot.age+=dt;
        if(slot.age>=slot.life || slot.root.isDisposed?.()){slot.root=null;slot.mesh.setEnabled(false);slot.mesh.parent=null;continue;}
        slot.material.setFloat('age',slot.age/slot.life);
      }
    },
    clear(){for(const slot of pool){slot.root=null;slot.mesh.setEnabled(false);slot.mesh.parent=null;}},
    get live(){return pool.filter(s=>s.root).length;},
  };
}
