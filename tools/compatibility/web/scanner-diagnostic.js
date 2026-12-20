import {Engine,WebGPUEngine,Scene,FreeCamera,Vector3,HemisphericLight,SceneLoader,MeshBuilder,StandardMaterial,Color3,Color4} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import shipUrl from '../../../assets/runtime/human/meridian_light_freighter.blockout.v005.glb?url';
import scannerUrl from '../../../assets/runtime/human/cargo_scanner.blockout.v001.glb?url';
import scannerV002Url from '../../../assets/runtime/human/cargo_scanner.blockout.v002.glb?url';

const status=document.querySelector('#status'),metrics=document.querySelector('#metrics'),view=document.querySelector('#view');
const revisionControl=document.querySelector('#revision'),markerControl=document.querySelector('#marker');
try {
  const params=new URLSearchParams(location.search);
  const canvas=document.querySelector('#scene'),renderer=params.get('renderer')||'webgl2',revision=params.get('revision')||'v001';
  if(!['webgl2','webgpu'].includes(renderer)) throw new Error('Select renderer webgl2 or webgpu');
  if(!['v001','v002'].includes(revision)) throw new Error('Unknown scanner revision');
  revisionControl.value=revision;
  revisionControl.addEventListener('change',()=>{const updated=new URL(location.href);updated.searchParams.set('revision',revisionControl.value);location.assign(updated.href);});
  let engine,backend;
  if(renderer==='webgpu') {
    if(!(await WebGPUEngine.IsSupportedAsync)) throw new Error('WebGPU unavailable');
    engine=new WebGPUEngine(canvas);await engine.initAsync();backend='WebGPU';
  } else {
    engine=new Engine(canvas,true);if(engine.webGLVersion!==2){engine.dispose();throw new Error('WebGL 2 unavailable');}backend='WebGL 2';
  }
  const scene=new Scene(engine);scene.useRightHandedSystem=true;scene.clearColor=new Color4(0.035,0.05,0.075,1);
  const camera=new FreeCamera('scanner-diagnostic-camera',Vector3.Zero(),scene);
  new HemisphericLight('scanner-diagnostic-light',new Vector3(0,1,0),scene);
  const ship=await SceneLoader.ImportMeshAsync(null,'',shipUrl,scene),scanner=await SceneLoader.ImportMeshAsync(null,'',revision==='v002'?scannerV002Url:scannerUrl,scene);
  if(!ship.meshes.length||!scanner.meshes.length) throw new Error('Missing imported geometry');
  const find=(result,name)=>[...result.meshes,...result.transformNodes].find(node=>node.name===name);
  const scannerRoot=find(scanner,'scanner_root'),install=find(scanner,'install_origin'),aperture=find(scanner,'sensor_aperture_01');
  if(!find(ship,'meridian_root')||!scannerRoot||!install||!aperture||install.parent!==scannerRoot||aperture.parent!==scannerRoot) throw new Error('Scanner anchor hierarchy mismatch');
  scannerRoot.position.set(12,4,0);scannerRoot.computeWorldMatrix(true);install.computeWorldMatrix(true);aperture.computeWorldMatrix(true);
  const geometry=scanner.meshes.filter(mesh=>mesh.getTotalVertices()>0);
  if(geometry.length!==(revision==='v002'?5:4)) throw new Error('Unexpected scanner mesh count');
  const minimum=new Vector3(Infinity,Infinity,Infinity),maximum=new Vector3(-Infinity,-Infinity,-Infinity);
  for(const mesh of geometry){mesh.computeWorldMatrix(true);const bounds=mesh.getBoundingInfo().boundingBox;minimum.minimizeInPlace(bounds.minimumWorld);maximum.maximizeInPlace(bounds.maximumWorld);}
  const direction=Vector3.TransformNormal(new Vector3(0,0,-1),aperture.getWorldMatrix()).normalize();
  const data={backend,revision,staged:true,install:install.getAbsolutePosition().asArray(),aperture:aperture.getAbsolutePosition().asArray(),visualForward:direction.asArray(),minimum:minimum.asArray(),maximum:maximum.asArray(),meshCount:geometry.length};
  metrics.dataset.scanner=JSON.stringify(data);
  metrics.textContent=`${backend}; scanner staged outside hull; ${geometry.length} meshes. Bounds and direction are visual only, not fit or sensor checks.`;
  const markerMaterial=new StandardMaterial('scanner-aperture-marker',scene);markerMaterial.emissiveColor=new Color3(1,0.65,0.05);
  const marker=MeshBuilder.CreateSphere('scanner-aperture-marker-mesh',{diameter:0.12},scene);marker.parent=aperture;marker.material=markerMaterial;
  markerControl.addEventListener('change',()=>{marker.setEnabled(markerControl.checked);});
  function setView(){
    if(view.value==='scanner'){camera.position.set(14.5,6,-4.5);camera.setTarget(new Vector3(12,4,0));}
    else {camera.position.set(24,14,-38);camera.setTarget(new Vector3(0,0,-3));}
  }
  view.addEventListener('change',setView);setView();engine.runRenderLoop(()=>scene.render());
  status.textContent=`WIP hull and staged scanner${revision==='v002'?' v002':''} loaded (${backend}).`;
} catch(error) {status.textContent=`Scanner diagnostic failed: ${error.message}`;}
