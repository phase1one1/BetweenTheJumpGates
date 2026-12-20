import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {createWeaponShotFactory} from '../../apps/client/weapon-shot-models.js';
import {battlecrabMuzzle} from '../../packages/sim/shadow-vessel.mjs';
import desertAlbedo from '../../apps/client/terrain/desert.jpg?inline';
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {createImpactEffects,impactAppearance} from '../../apps/client/impact-effects.js';
import {pilotDefeatTiming} from '../../packages/sim/pilot-defeat.mjs';
import {Engine} from '@babylonjs/core/Engines/engine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {createFleetHull,isFleetHull} from '../../apps/client/fleet-hulls.js';
import {createFactionFighter} from '../../apps/client/faction-fighters.js';
import {createStarfury} from '../../apps/client/starfury.js';
import {createShuttleFactory} from '../../apps/client/shuttle.js';
import {createRangeDrone} from '../../apps/client/range-drone.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';

const canvas=document.querySelector('canvas'),engine=new Engine(canvas,true,{preserveDrawingBuffer:true});
const scene=new Scene(engine);
scene.clearColor=new Color4(.028,.048,.075,1);
scene.ambientColor=new Color3(.28,.31,.36);
const camera=new FreeCamera('review camera',Vector3.Zero(),scene);
camera.minZ=.1;camera.maxZ=5000;camera.fov=.6;
const key=new DirectionalLight('key',new Vector3(-.6,-.8,-.45),scene);
key.intensity=1.8;
const fill=new HemisphericLight('fill',new Vector3(-.3,1,.25),scene);
fill.intensity=.8;
let root;
const playerHull=createShuttleFactory(scene);
const droneAlloy=new StandardMaterial('drone alloy',scene),droneSignal=new StandardMaterial('transponder',scene);
droneAlloy.diffuseColor=new Color3(.38,.43,.48);droneSignal.emissiveColor=new Color3(.3,.85,.9);
window.renderHull=async(id,close,angle)=>{
  root?.dispose();
  if(isFleetHull(id))root=createFleetHull(scene,id);
  else if(id==='starfury')root=createStarfury(scene);
  else if(id==='drone')root=createRangeDrone(scene,droneAlloy,droneSignal);
  else if(['frazi','sentri','nial','sky_serpent','flyer'].includes(id))root=createFactionFighter(scene,id);
  else root=id==='raider'?playerHull(id,'kestrel','raider'):playerHull(id,id);
  const {min,max}=root.getHierarchyBoundingVectors(true);
  const size=max.subtract(min), center=max.add(min).scale(.5);
    const direction=angle==='top'?new Vector3(id==='shadow-vessel'?0:.001,1,id==='shadow-vessel'?-.001:0).normalize():angle==='front'?new Vector3(0,.001,1).normalize():angle==='rear'?new Vector3(0,.001,-1).normalize():angle==='side' ? new Vector3(-1,.02,0) : angle==='aft' ? new Vector3(.58,.48,-1.2).normalize() :
    new Vector3(id==="salt-jackal"?-1.16:1.05,.85,1.27).normalize();
  const right=Vector3.Cross(direction,Vector3.Up()).normalize();
  const up=Vector3.Cross(right,direction).normalize();
  const tangent=Math.tan(camera.fov/2)*(close?.86:.74),aspect=canvas.width/canvas.height;
  let distance=1;
  for(const mesh of root.getChildMeshes()){
    const positions=mesh.getVerticesData('position'),matrix=mesh.computeWorldMatrix(true);
    for(let i=0;i<positions.length;i+=3){
      const relative=Vector3.TransformCoordinates(Vector3.FromArray(positions,i),matrix).subtract(center);
      const depth=Vector3.Dot(relative,direction);
      distance=Math.max(distance,depth+Math.abs(Vector3.Dot(relative,right))/(aspect*tangent),
        depth+Math.abs(Vector3.Dot(relative,up))/tangent);
    }
  }
  camera.position.copyFrom(center.add(direction.scale(distance)));camera.setTarget(center);
  await scene.whenReadyAsync();
  scene.render();scene.render();
  return {width:size.x,height:size.y,length:size.z,meshes:root.getChildMeshes().length,texture:root.getChildMeshes().some(m=>!!m.material?.diffuseTexture)};
};

let pulses;
window.reviewWeaponHit=async(weaponId,layer,age,checkMotion=false)=>{
  pulses?.reset();
  await window.renderHull('cargo',true,'three-quarter');
  const origin=camera.position,lookAt=new Vector3(7,1.5,12),direction=lookAt.subtract(origin).normalize();
  const ray=new Ray(origin,direction);


  // Cast from the fixed review camera to the shell. Babylon's static pick helper
  // handles the model's normalized meter frame when querying local vertices.
  const visible=scene.pickWithRay(ray,mesh=>root.getChildMeshes().includes(mesh));
  if(!visible?.pickedPoint)throw new Error('No review hull contact');
  const point=visible.pickedPoint.subtract(direction.scale(.18));
  const hit={id:41,tick:30,targetId:'review-craft',weaponId,layer,x:point.x,y:point.y,z:point.z,localPoint:point.asArray()};
  if(layer==='destruction'){Object.assign(hit,{playerDefeat:true,radius:12,vx:2,x:0,y:0,z:0});if(age>=pilotDefeatTiming.blast)root.setEnabled(false);}
  if(!pulses)pulses=createImpactEffects(scene,()=>root);
  pulses.sync({systemId:'review',tick:30,impacts:[hit]},0);
  if(checkMotion)root.position.x+=4;
  if(hit.playerDefeat)pulses.sync({systemId:'review',tick:30+Math.floor(age*30),impacts:[hit]},age);
  else if(age>.3)pulses.sync({systemId:'review',tick:30+Math.floor(age*30),impacts:[]},age);
  pulses.frame(age);scene.render();
  await scene.whenReadyAsync();scene.render();
  const effect=scene.getTransformNodeByName('impact 41');
  const offset=effect?effect.position.subtract(point).asArray():null;
  return {...impactAppearance(hit),enabled:effect?.isEnabled()??false,offset,ruptures:scene.transformNodes.filter(t=>t.name==='secondary rupture'&&t.isEnabled()).length};
};

// Staged recognition view using the production hull, weapon mesh and desert map.
window.reviewBattlecrabOrbit=async()=>{
  await window.renderHull('shadow-vessel',true,'front');
  camera.position.set(115,94,282);camera.setTarget(new Vector3(0,0,10));
  const world=MeshBuilder.CreateSphere('desert world',{diameter:1300,segments:64},scene);
  world.position.set(-300,-650,-550);
  const ground=new StandardMaterial('desert surface',scene);
  ground.diffuseTexture=new Texture(desertAlbedo,scene);
  ground.specularColor=Color3.Black();world.material=ground;
  const muzzle=Vector3.FromArray(battlecrabMuzzle);
  const beam=createWeaponShotFactory(scene)({primitive:'beam',weaponId:'shadowSlicer'});
  const length=200;
  beam.scaling.z=length;beam.position.copyFrom(muzzle);beam.position.z+=length/2;
  await scene.whenReadyAsync();scene.render();scene.render();
};
