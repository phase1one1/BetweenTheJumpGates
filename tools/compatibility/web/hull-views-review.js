import {Engine,Scene,FreeCamera,Vector3,HemisphericLight,SceneLoader,Color4} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import hullUrl from '../../../assets/runtime/human/meridian_light_freighter.blockout.v005.glb?url';
import hullV006Url from '../../../assets/runtime/human/meridian_light_freighter.blockout.v006.glb?url';
const status=document.querySelector('#status');
try {
  const cameras={front:[[0,0,-50],[0,1,0]],rear:[[0,0,50],[0,1,0]],left:[[-50,0,0],[0,1,0]],right:[[50,0,0],[0,1,0]],top:[[0,50,0],[0,0,1]],bottom:[[0,-50,0],[0,0,1]],front_three_quarter:[[35,25,-40],[0,1,0]],rear_three_quarter:[[-35,25,40],[0,1,0]]};
  const view=new URLSearchParams(location.search).get('view');if(!Object.hasOwn(cameras,view))throw new Error('Unknown view');
  const engine=new Engine(document.querySelector('#scene'),true);if(engine.webGLVersion!==2)throw new Error('WebGL 2 unavailable');
  const scene=new Scene(engine);scene.useRightHandedSystem=true;scene.clearColor=new Color4(0.035,0.05,0.075,1);
  const [position,up]=cameras[view],camera=new FreeCamera('camera',new Vector3(...position),scene);camera.upVector=new Vector3(...up);camera.setTarget(Vector3.Zero());
  camera.mode=1;camera.orthoLeft=-21;camera.orthoRight=21;camera.orthoTop=15.75;camera.orthoBottom=-15.75;
  for(const direction of [[0,1,0],[0,-1,0]]){const light=new HemisphericLight('light',new Vector3(...direction),scene);light.intensity=0.7;}
  const revision=new URLSearchParams(location.search).get('revision')||'v005';if(!['v005','v006'].includes(revision))throw new Error('Unknown revision');
  const asset=await SceneLoader.ImportMeshAsync(null,'',revision==='v006'?hullV006Url:hullUrl,scene);if(!asset.meshes.length)throw new Error('No imported meshes');
  engine.runRenderLoop(()=>scene.render());status.textContent=`Ready: ${view}`;
}catch(error){status.textContent=`Failed: ${error.message}`;}
