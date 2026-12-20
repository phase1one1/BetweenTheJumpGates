import { Engine, Scene, FreeCamera, Vector3, Quaternion, HemisphericLight, SceneLoader } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { findImportedNode } from '../asset-scope-review.mjs';
import hullUrl from '../../../assets/runtime/human/meridian_light_freighter.blockout.v005.glb?url';
import supportUrl from '../../../assets/runtime/human/light_pulse_support.wip.v001.glb?url';
import cannonUrl from '../../../assets/runtime/human/light_pulse_cannon.blockout.v001.glb?url';

const status = document.querySelector('#status');
try {
  const engine = new Engine(document.querySelector('#scene'),true);
  if(engine.webGLVersion !== 2) throw new Error('WebGL 2 unavailable');
  const scene = new Scene(engine); scene.useRightHandedSystem = true;
  const camera = new FreeCamera('camera',new Vector3(12,7,-30),scene);camera.setTarget(new Vector3(0,0,-11));
  new HemisphericLight('light',new Vector3(0,1,0),scene);
  const hull=await SceneLoader.ImportMeshAsync(null,'',hullUrl,scene);
  const support=await SceneLoader.ImportMeshAsync(null,'',supportUrl,scene);
  const cannon=await SceneLoader.ImportMeshAsync(null,'',cannonUrl,scene);
  const root=findImportedNode(hull,'meridian_root'),socket=findImportedNode(hull,'mount_nose_a');
  const adapter=findImportedNode(support,'support_root'),attach=findImportedNode(support,'weapon_attach');
  const weapon=findImportedNode(cannon,'weapon_root'),mount=findImportedNode(cannon,'mount_interface'),muzzle=findImportedNode(cannon,'muzzle_01');
  if(socket.parent!==root || attach.parent!==adapter || mount.parent!==weapon || muzzle.parent!==weapon) throw new Error('Unexpected imported hierarchy');
  let wrongScopeRejected=false;try {findImportedNode(cannon,'mount_nose_a');} catch {wrongScopeRejected=true;}
  adapter.parent=socket;
  // Deliberately artificial offset and yaw exercise composition, not a fit proposal.
  adapter.position.set(0.5,0,0.25);adapter.rotationQuaternion=Quaternion.RotationAxis(Vector3.Up(),Math.PI/2);
  weapon.parent=attach;
  const sample=()=>{
    for(const node of [root,socket,adapter,attach,weapon,mount,muzzle]) node.computeWorldMatrix(true);
    return {socket:socket.getAbsolutePosition().asArray(),mount:mount.getAbsolutePosition().asArray(),muzzle:muzzle.getAbsolutePosition().asArray(),direction:Vector3.TransformNormal(new Vector3(0,0,-1),muzzle.getWorldMatrix()).normalize().asArray()};
  };
  const identity=sample();root.position.set(10,0,20);root.rotationQuaternion=Quaternion.RotationAxis(Vector3.Up(),Math.PI);const rotated=sample();
  document.querySelector('#metrics').dataset.transforms=JSON.stringify({identity,rotated,wrongScopeRejected});
  engine.runRenderLoop(()=>scene.render());status.textContent='Ready';
} catch(error) {status.textContent=`Failed: ${error.message}`;}
