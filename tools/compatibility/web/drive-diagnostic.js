import {Engine,WebGPUEngine,Scene,FreeCamera,Vector3,HemisphericLight,SceneLoader,MeshBuilder,StandardMaterial,Color3,Color4} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import shipUrl from '../../../assets/runtime/human/meridian_light_freighter.blockout.v005.glb?url';
import driveUrl from '../../../assets/runtime/human/drive_mk1.blockout.v001.glb?url';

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
  const camera=new FreeCamera('drive-diagnostic-camera',Vector3.Zero(),scene);
  new HemisphericLight('drive-diagnostic-light',new Vector3(0,1,0),scene);
  const ship=await SceneLoader.ImportMeshAsync(null,'',shipUrl,scene),drive=await SceneLoader.ImportMeshAsync(null,'',driveUrl,scene);
  if(!ship.meshes.length||!drive.meshes.length) throw new Error('Missing imported geometry');
  const find=(result,name)=>[...result.meshes,...result.transformNodes].find(node=>node.name===name);
  const shipRoot=find(ship,'meridian_root'),shipEngine=find(ship,'engine_01');
  const driveRoot=find(drive,'drive_root'),install=find(drive,'install_origin'),outlet=find(drive,'engine_01');
  if(!shipRoot||!shipEngine||!driveRoot||!install||!outlet||shipEngine.parent!==shipRoot||install.parent!==driveRoot||outlet.parent!==driveRoot) throw new Error('Drive or hull anchor hierarchy mismatch');
  // Staging is diagnostic only: this is not an installation or slot adapter.
  driveRoot.position.set(12,4,0);
  for(const node of [shipRoot,shipEngine,driveRoot,install,outlet]) node.computeWorldMatrix(true);
  const direction=node=>Vector3.TransformNormal(new Vector3(0,0,1),node.getWorldMatrix()).normalize();
  const hullPos=shipEngine.getAbsolutePosition(),drivePos=outlet.getAbsolutePosition();
  const hullDirection=direction(shipEngine),driveDirection=direction(outlet);
  const data={backend,staged:true,shipOutlet:hullPos.asArray(),shipAft:hullDirection.asArray(),driveOrigin:install.getAbsolutePosition().asArray(),driveOutlet:drivePos.asArray(),driveAft:driveDirection.asArray(),axisDot:Vector3.Dot(hullDirection,driveDirection)};
  metrics.dataset.axes=JSON.stringify(data);
  metrics.textContent=`${backend}; staged drive; candidate +Z outlet axes dot=${data.axisDot.toFixed(3)}. No slot/fit or gameplay approval.`;
  const markMaterial=new StandardMaterial('drive-outlet-marker',scene);markMaterial.emissiveColor=new Color3(1,0.65,0.05);
  const mark=MeshBuilder.CreateSphere('drive-outlet-marker-mesh',{diameter:0.3},scene);mark.parent=outlet;mark.material=markMaterial;
  for(const [name,pos,dir] of [['hull-aft',hullPos,hullDirection],['drive-aft',drivePos,driveDirection]]) {
    const line=MeshBuilder.CreateLines(name,{points:[pos,pos.add(dir.scale(2))]},scene);line.color=new Color3(0.1,1,0.8);
  }
  function setView(){
    if(view.value==='drive'){camera.position.set(17,8,-9);camera.setTarget(new Vector3(12,4,0));}
    else {camera.position.set(24,14,-38);camera.setTarget(new Vector3(0,0,-3));}
  }
  view.addEventListener('change',setView);setView();engine.runRenderLoop(()=>scene.render());
  status.textContent=`WIP hull and staged drive loaded (${backend}).`;
} catch(error) {status.textContent=`Drive diagnostic failed: ${error.message}`;}
