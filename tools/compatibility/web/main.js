import { Engine, WebGPUEngine, Scene, FreeCamera, Vector3, Quaternion, HemisphericLight, SceneLoader, MeshBuilder, StandardMaterial, Color3 } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { Client } from '@colyseus/sdk';
import { constrainSpikeEndpoint, spikeFetch } from './endpoint-guard.mjs';
import meridianUrl from '../../../assets/runtime/human/meridian_light_freighter.blockout.v003.glb?url';
import meridianV004Url from '../../../assets/runtime/human/meridian_light_freighter.blockout.v004.glb?url';
import meridianV005Url from '../../../assets/runtime/human/meridian_light_freighter.blockout.v005.glb?url';
import rotatedUrl from '../../../assets/fixtures/rotated_socket_fixture.glb?url';

// SDK compatibility experiment: reject advertised room destinations even if
// they appear same-origin. This is not a substitute for server authentication.
class SpikeClient extends Client {
  async consumeSeatReservation(reservation, ...args) {
    if (reservation.publicAddress !== undefined && reservation.publicAddress !== null && reservation.publicAddress !== '') {
      throw new Error('Invalid spike endpoint');
    }
    return super.consumeSeatReservation(reservation, ...args);
  }
}

const status = document.querySelector('#status');
try {
  let canvas = document.querySelector('#scene');
  const requested = new URLSearchParams(location.search).get('renderer') || 'auto';
  if (!['auto', 'webgpu', 'webgl2'].includes(requested)) throw new Error('Unknown renderer');
  let engine;
  let backend;
  if (requested !== 'webgl2') {
    try {
      if (!(await WebGPUEngine.IsSupportedAsync)) throw new Error('WebGPU unavailable');
      engine = new WebGPUEngine(canvas);
      await engine.initAsync();
      backend = 'WebGPU';
    } catch (error) {
      engine?.dispose();
      engine = undefined;
      if (requested === 'webgpu') throw error;
      const replacement = canvas.cloneNode(false);
      canvas.replaceWith(replacement);
      canvas = replacement;
    }
  }
  if (!engine) {
    engine = new Engine(canvas, true);
    if (engine.webGLVersion !== 2) { engine.dispose(); throw new Error('WebGL 2 unavailable'); }
    backend = 'WebGL 2';
  }
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const fixture = new URLSearchParams(location.search).get('fixture');
  const meridian = ['meridian', 'meridian-v004', 'meridian-v005'].includes(fixture);
  const rotated = new URLSearchParams(location.search).get('fixture') === 'rotated';
  const camera = new FreeCamera('camera', new Vector3(0, meridian ? 18 : 0, meridian ? -55 : -6), scene);
  camera.setTarget(Vector3.Zero());
  new HemisphericLight('light', new Vector3(0, 1, 0), scene);
  const modelUrl = fixture === 'meridian-v005' ? meridianV005Url : fixture === 'meridian-v004' ? meridianV004Url : meridianUrl;
  const result = await SceneLoader.ImportMeshAsync(null, '', meridian ? modelUrl : rotated ? rotatedUrl : '/orientation_fixture.glb', scene);
  if (!result.meshes.length) throw new Error('Fixture imported no meshes');
  if (rotated) {
    const root=scene.getNodeByName('ship_root'), mount=scene.getNodeByName('mount_weapon_01');
    const adapter=scene.getNodeByName('outfit_adapter'), muzzle=scene.getNodeByName('muzzle_01');
    if (!root || !mount || !adapter || !muzzle || mount.parent!==root || adapter.parent!==mount || muzzle.parent!==adapter) throw new Error('Rotated fixture hierarchy mismatch');
    const sample=()=>{
      root.computeWorldMatrix(true); mount.computeWorldMatrix(true); adapter.computeWorldMatrix(true); muzzle.computeWorldMatrix(true);
      const point=muzzle.getAbsolutePosition(), direction=Vector3.TransformNormal(new Vector3(0,0,-1),muzzle.getWorldMatrix()).normalize();
      return {point:point.asArray(),direction:direction.asArray()};
    };
    const identity=sample();
    root.position.set(10,0,20); root.rotationQuaternion=Quaternion.RotationAxis(Vector3.Up(),Math.PI);
    const rotatedWorld=sample();
    document.querySelector('#sockets').dataset.rotatedTransforms=JSON.stringify({identity,rotatedWorld});
    document.querySelector('#sockets').textContent='Rotated socket/muzzle transforms sampled';
  } else {
  const expectedSockets = meridian ? {
    mount_nose_a: new Vector3(0, -1, -15), mount_rack_a: new Vector3(4.5, -1, -4),
    cockpit_view: new Vector3(0, 2, -14), engine_01: new Vector3(-3.2, 0, 14), engine_02: new Vector3(3.2, 0, 14),
  } : {
    mount_weapon_01: new Vector3(0.3, 0, -0.2),
    engine_01: new Vector3(0, 0, 0.35),
    cockpit_view: new Vector3(0, 0.2, -0.15),
  };
  const socketNames = Object.keys(expectedSockets);
  const markerMaterial = new StandardMaterial('socket-marker-material', scene);
  markerMaterial.emissiveColor = new Color3(1, 0.8, 0);
  for (const name of socketNames) {
    const node = scene.getNodeByName(name);
    if (!node) throw new Error(`Missing fixture socket: ${name}`);
    node.computeWorldMatrix(true);
    if (Vector3.Distance(node.getAbsolutePosition(), expectedSockets[name]) > 1e-5) throw new Error(`Incorrect fixture socket transform: ${name}`);
    const marker = MeshBuilder.CreateSphere(`marker:${name}`, { diameter: 0.07 }, scene);
    marker.parent = node;
    marker.material = markerMaterial;
  }
  if (meridian && new URLSearchParams(location.search).get('view') === 'cockpit') {
    camera.position.copyFrom(scene.getNodeByName('cockpit_view').getAbsolutePosition());
    camera.setTarget(camera.position.add(new Vector3(0, 0, -1)));
  }
  document.querySelector('#sockets').textContent = `Found sockets: ${socketNames.join(', ')}`;
  }
  engine.runRenderLoop(() => scene.render());
  status.textContent = `Fixture loaded (${backend}).`;
} catch (error) { status.textContent = `Renderer failed: ${error.message}`; }
document.querySelector('#join').addEventListener('click', async event => {
  event.currentTarget.disabled = true;
  try {
    const room = await new SpikeClient(`${window.location.origin}/game`, {
      urlBuilder: candidate => constrainSpikeEndpoint(window.location.origin, candidate),
      fetchFn: spikeFetch,
    }).joinOrCreate('proof');
    room.onMessage('proof', message => { status.textContent = `Room ${room.roomId}; received: ${message.text}`; });
    status.textContent = `Joined room ${room.roomId}.`;
    room.send('proof', { text: `connection works ${room.sessionId}` });
  } catch (error) { status.textContent = `Connection failed: ${error.message}`; event.currentTarget.disabled = false; }
});
