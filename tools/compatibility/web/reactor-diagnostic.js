import {Engine,WebGPUEngine,Scene,FreeCamera,Vector3,HemisphericLight,SceneLoader,MeshBuilder,StandardMaterial,Color3,Color4} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import shipUrl from '../../../assets/runtime/human/meridian_light_freighter.blockout.v005.glb?url';
import reactorUrl from '../../../assets/runtime/human/fusion_reactor_mk1.blockout.v001.glb?url';

const status=document.querySelector('#status'),metrics=document.querySelector('#metrics'),view=document.querySelector('#view');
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
  const camera=new FreeCamera('reactor-diagnostic-camera',Vector3.Zero(),scene);
  new HemisphericLight('reactor-diagnostic-light',new Vector3(0,1,0),scene);
  const ship=await SceneLoader.ImportMeshAsync(null,'',shipUrl,scene),reactor=await SceneLoader.ImportMeshAsync(null,'',reactorUrl,scene);
  if(!ship.meshes.length||!reactor.meshes.length) throw new Error('Missing imported geometry');
  const find=(result,name)=>[...result.meshes,...result.transformNodes].find(node=>node.name===name);
  const reactorRoot=find(reactor,'reactor_root'),install=find(reactor,'install_origin'),bus=find(reactor,'bus_interface_01');
  if(!find(ship,'meridian_root')||!reactorRoot||!install||!bus||install.parent!==reactorRoot||bus.parent!==reactorRoot) throw new Error('Reactor anchor hierarchy mismatch');
  // This is a diagnostic staging translation, not a slot installation.
  reactorRoot.position.set(12,4,0);reactorRoot.computeWorldMatrix(true);install.computeWorldMatrix(true);bus.computeWorldMatrix(true);
  const geometry=reactor.meshes.filter(mesh=>mesh.getTotalVertices()>0);
  if(geometry.length!==4) throw new Error('Expected four reactor meshes');
  const minimum=new Vector3(Infinity,Infinity,Infinity),maximum=new Vector3(-Infinity,-Infinity,-Infinity);
  for(const mesh of geometry){mesh.computeWorldMatrix(true);const bounds=mesh.getBoundingInfo().boundingBox;minimum.minimizeInPlace(bounds.minimumWorld);maximum.maximizeInPlace(bounds.maximumWorld);}
  const data={backend,staged:true,install:install.getAbsolutePosition().asArray(),bus:bus.getAbsolutePosition().asArray(),minimum:minimum.asArray(),maximum:maximum.asArray(),meshCount:geometry.length};
  metrics.dataset.reactor=JSON.stringify(data);
  metrics.textContent=`${backend}; reactor staged outside hull; ${geometry.length} meshes. Bounds are visual only, not slot or collision checks.`;
  const markerMaterial=new StandardMaterial('reactor-bus-marker',scene);markerMaterial.emissiveColor=new Color3(1,0.65,0.05);
  const marker=MeshBuilder.CreateSphere('reactor-bus-marker-mesh',{diameter:0.25},scene);marker.parent=bus;marker.material=markerMaterial;
  function setView(){
    if(view.value==='reactor'){camera.position.set(17,8,-9);camera.setTarget(new Vector3(12,4,0));}
    else {camera.position.set(24,14,-38);camera.setTarget(new Vector3(0,0,-3));}
  }
  view.addEventListener('change',setView);setView();engine.runRenderLoop(()=>scene.render());
  status.textContent=`WIP hull and staged reactor loaded (${backend}).`;
} catch(error) {status.textContent=`Reactor diagnostic failed: ${error.message}`;}
