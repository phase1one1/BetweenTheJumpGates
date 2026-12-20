import {Engine, WebGPUEngine, Scene, FreeCamera, Camera, Vector3, HemisphericLight, SceneLoader, MeshBuilder, StandardMaterial, Color3, Color4} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import meridianUrl from '../../../assets/runtime/human/meridian_light_freighter.blockout.v005.glb?url';
import interiorUrl from '../../../assets/runtime/human/meridian_cockpit_interior.wip.v001.glb?url';

const status=document.querySelector('#status'), metrics=document.querySelector('#metrics');
const fovControl=document.querySelector('#fov'), eyeControl=document.querySelector('#eye');
try {
  const canvas=document.querySelector('#scene');
  const requested=new URLSearchParams(location.search).get('renderer') || 'webgl2';
  if(!['webgl2','webgpu'].includes(requested)) throw new Error('Select renderer webgl2 or webgpu');
  let engine, backend;
  if(requested==='webgpu') {
    if(!(await WebGPUEngine.IsSupportedAsync)) throw new Error('WebGPU unavailable');
    engine=new WebGPUEngine(canvas); await engine.initAsync(); backend='WebGPU';
  } else {
    engine=new Engine(canvas,true);
    if(engine.webGLVersion!==2) {engine.dispose();throw new Error('WebGL 2 unavailable');}
    backend='WebGL 2';
  }
  const scene=new Scene(engine); scene.useRightHandedSystem=true;
  scene.clearColor=new Color4(0.03,0.05,0.09,1);
  const camera=new FreeCamera('cockpit-diagnostic-camera',Vector3.Zero(),scene);
  camera.fovMode=Camera.FOVMODE_VERTICAL_FIXED; camera.minZ=1;
  new HemisphericLight('diagnostic-light',new Vector3(0,1,0),scene);
  const imported=await SceneLoader.ImportMeshAsync(null,'',meridianUrl,scene);
  if(!imported.meshes.length) throw new Error('No v005 mesh imported');
  const interiorEnabled=new URLSearchParams(location.search).get('interior')==='1';
  if(interiorEnabled) {
    const interior=await SceneLoader.ImportMeshAsync(null,'',interiorUrl,scene);
    if(!interior.meshes.length || !scene.getNodeByName('cockpit_interior_root')) throw new Error('No cockpit interior imported');
    for(const name of ['console_body','console_port_support','console_starboard_support','console_display_marker']) {
      if(!scene.getNodeByName(name)) throw new Error(`Missing interior part: ${name}`);
    }
  }
  const anchor=scene.getNodeByName('cockpit_view');
  if(!anchor) throw new Error('Missing cockpit anchor');
  anchor.computeWorldMatrix(true);
  if(Vector3.Distance(anchor.getAbsolutePosition(),new Vector3(0,2,-14))>1e-5) throw new Error('Cockpit anchor mismatch');
  const line=MeshBuilder.CreateLines('diagnostic-horizon',{points:[new Vector3(-30,2,-34),new Vector3(30,2,-34)]},scene);
  line.color=new Color3(0.2,1,0.8);
  const markerMaterial=new StandardMaterial('diagnostic-targets',scene);
  markerMaterial.emissiveColor=new Color3(1,0.8,0.15); markerMaterial.disableLighting=true;
  let targets=0;
  for(const y of [-4,0,2,4,8]) for(const x of [-12,-6,0,6,12]) {
    const marker=MeshBuilder.CreateSphere(`target-${targets}`,{diameter:0.4,segments:6},scene);
    marker.position.set(x,y,-34);marker.material=markerMaterial;targets++;
  }
  function applyCamera() {
    camera.fov=fovControl.value==='wide' ? Math.PI/2 : 0.8;
    camera.position.copyFrom(eyeControl.value==='shifted' ? new Vector3(0,2.15,-13.8) : new Vector3(0,2,-14));
    camera.setTarget(camera.position.add(new Vector3(0,0,-1)));
    metrics.dataset.camera=JSON.stringify({fov:camera.fov,eye:camera.position.asArray(),near:camera.minZ,aspect:engine.getAspectRatio(camera),targets,backend,interior:interiorEnabled});
    metrics.textContent=`${backend}; vertical FOV ${fovControl.value==='wide'?'90°':'0.8 rad'}; eye ${eyeControl.value}; near 1 m; ${targets} targets and horizon.`;
  }
  fovControl.addEventListener('change',applyCamera);eyeControl.addEventListener('change',applyCamera);
  applyCamera(); engine.runRenderLoop(()=>scene.render());
  status.textContent=`v005 diagnostic loaded${interiorEnabled?' with interior':''} (${backend}).`;
} catch(error) {status.textContent=`Diagnostic failed: ${error.message}`;}
