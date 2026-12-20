import {Engine,WebGPUEngine,Scene,FreeCamera,Vector3,Quaternion,HemisphericLight,SceneLoader,MeshBuilder,StandardMaterial,Color3,Color4} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import shipUrl from '../../../assets/runtime/human/meridian_light_freighter.blockout.v005.glb?url';
import weaponUrl from '../../../assets/runtime/human/light_pulse_cannon.blockout.v001.glb?url';
import supportUrl from '../../../assets/runtime/human/light_pulse_support.wip.v001.glb?url';

const status=document.querySelector('#status'),metrics=document.querySelector('#metrics');
try {
  const canvas=document.querySelector('#scene'),renderer=new URLSearchParams(location.search).get('renderer')||'webgl2';
  if(!['webgl2','webgpu'].includes(renderer)) throw new Error('Select renderer webgl2 or webgpu');
  let engine,backend;
  if(renderer==='webgpu') {
    if(!(await WebGPUEngine.IsSupportedAsync)) throw new Error('WebGPU unavailable');
    engine=new WebGPUEngine(canvas);await engine.initAsync();backend='WebGPU';
  } else {
    engine=new Engine(canvas,true);if(engine.webGLVersion!==2){engine.dispose();throw new Error('WebGL 2 unavailable');}backend='WebGL 2';
  }
  const scene=new Scene(engine);scene.useRightHandedSystem=true;scene.clearColor=new Color4(0.035,0.05,0.075,1);
  const view=new URLSearchParams(location.search).get('view')||'side';
  const positions={front:[0,0,-28],side:[14,-0.5,-15],underside:[0,-14,-15]};
  if(!Object.hasOwn(positions,view)) throw new Error('Unknown view');
  const camera=new FreeCamera('mount-diagnostic-camera',new Vector3(...positions[view]),scene);
  if(view==='underside') camera.upVector=new Vector3(0,0,1);
  camera.setTarget(new Vector3(0,-0.5,-15));
  const topLight=new HemisphericLight('mount-top-light',new Vector3(0,1,0),scene);topLight.intensity=0.7;
  const bottomLight=new HemisphericLight('mount-bottom-light',new Vector3(0,-1,0),scene);bottomLight.intensity=0.7;
  const ship=await SceneLoader.ImportMeshAsync(null,'',shipUrl,scene),weapon=await SceneLoader.ImportMeshAsync(null,'',weaponUrl,scene);
  if(!ship.meshes.length || !weapon.meshes.length) throw new Error('Missing imported geometry');
  const root=scene.getNodeByName('meridian_root'),socket=scene.getNodeByName('mount_nose_a');
  const weaponRoot=scene.getNodeByName('weapon_root'),interfaceNode=scene.getNodeByName('mount_interface'),muzzle=scene.getNodeByName('muzzle_01');
  if(!root||!socket||!weaponRoot||!interfaceNode||!muzzle||socket.parent!==root||interfaceNode.parent!==weaponRoot||muzzle.parent!==weaponRoot) throw new Error('Mount hierarchy mismatch');
  const supportEnabled=new URLSearchParams(location.search).get('support')==='1';
  let supportRoot,weaponAttach,hullContact;
  if(supportEnabled) {
    const support=await SceneLoader.ImportMeshAsync(null,'',supportUrl,scene);
    supportRoot=scene.getNodeByName('support_root');weaponAttach=scene.getNodeByName('weapon_attach');hullContact=scene.getNodeByName('hull_contact_visual');
    if(!support.meshes.length || !supportRoot || !weaponAttach || !hullContact || weaponAttach.parent!==supportRoot || hullContact.parent!==supportRoot) throw new Error('Support hierarchy mismatch');
    supportRoot.parent=socket;supportRoot.position.set(0,0,0);supportRoot.rotationQuaternion=Quaternion.Identity();supportRoot.scaling.set(1,1,1);
  }
  // Candidate identity adapter: attach directly or through the WIP visual support.
  weaponRoot.parent=supportEnabled?weaponAttach:socket;weaponRoot.position.set(0,0,0);weaponRoot.rotationQuaternion=Quaternion.Identity();weaponRoot.scaling.set(1,1,1);
  const markerMaterial=new StandardMaterial('muzzle-marker-material',scene);markerMaterial.emissiveColor=new Color3(1,0.7,0.05);
  const marker=MeshBuilder.CreateSphere('muzzle-diagnostic-marker',{diameter:0.5},scene);marker.parent=muzzle;marker.material=markerMaterial;
  function sample(){
    for(const node of [root,socket,...(supportEnabled?[supportRoot,weaponAttach,hullContact]:[]),weaponRoot,interfaceNode,muzzle]) node.computeWorldMatrix(true);
    return {socket:socket.getAbsolutePosition().asArray(),attachment:interfaceNode.getAbsolutePosition().asArray(),muzzle:muzzle.getAbsolutePosition().asArray(),direction:Vector3.TransformNormal(new Vector3(0,0,-1),muzzle.getWorldMatrix()).normalize().asArray(),...(supportEnabled?{hullContact:hullContact.getAbsolutePosition().asArray()}:{})};
  }
  const identity=sample();root.position.set(10,0,20);root.rotationQuaternion=Quaternion.RotationAxis(Vector3.Up(),Math.PI);
  const rotatedWorld=sample();root.position.set(0,0,0);root.rotationQuaternion=Quaternion.Identity();sample();
  metrics.dataset.mount=JSON.stringify({identity,rotatedWorld,backend,support:supportEnabled});
  metrics.textContent=`${backend}; identity candidate adapter at mount_nose_a${supportEnabled?' with visual support':''}; amber marker shows muzzle. No collision or fit acceptance.`;
  engine.runRenderLoop(()=>scene.render());status.textContent=`WIP hull and cannon loaded${supportEnabled?' with support':''} (${backend}).`;
} catch(error) {status.textContent=`Mount diagnostic failed: ${error.message}`;}
