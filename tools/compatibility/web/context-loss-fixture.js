import { Engine, Scene, FreeCamera, Vector3, HemisphericLight, SceneLoader, Color4 } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import meridianUrl from '../../../assets/runtime/human/meridian_light_freighter.blockout.v005.glb?url';

const canvas = document.querySelector('#scene');
const status = document.querySelector('#status');
const events = [];
try {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
  if (engine.webGLVersion !== 2) throw new Error('WebGL 2 unavailable');
  // Private GL access is confined to this diagnostic, not a public renderer contract.
  const gl = engine._gl, extension = gl.getExtension('WEBGL_lose_context');
  if (!extension) throw new Error('WEBGL_lose_context unavailable');
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0, 0, 0, 1);
  const fixture = new URLSearchParams(location.search).get('fixture') || 'orientation';
  if (!['orientation', 'meridian-v005'].includes(fixture)) throw new Error('Unknown fixture');
  const meridian = fixture === 'meridian-v005';
  const camera = new FreeCamera('camera', meridian ? new Vector3(0, 18, -55) : new Vector3(0, 0, -3), scene);
  camera.setTarget(Vector3.Zero());
  new HemisphericLight('light', new Vector3(0, 1, 0), scene);
  const imported = await SceneLoader.ImportMeshAsync(null, '', meridian ? meridianUrl : '/orientation_fixture.glb', scene);
  if (!imported.meshes.length) throw new Error('Fixture has no meshes');
  const names = meridian ? ['mount_nose_a', 'mount_rack_a', 'cockpit_view', 'engine_01', 'engine_02'] : ['mount_weapon_01', 'engine_01', 'cockpit_view'];
  const sockets = names.map(name => {
    const node = scene.getNodeByName(name);
    if (!node) throw new Error(`Missing ${name}`);
    return node;
  });
  canvas.addEventListener('webglcontextlost', () => events.push('lost'));
  canvas.addEventListener('webglcontextrestored', () => events.push('restored'));
  engine.runRenderLoop(() => scene.render());
  window.fixtureRecovery = {
    events,
    lose: () => extension.loseContext(), restore: () => extension.restoreContext(),
    isLost: () => gl.isContextLost(),
    sockets: () => Object.fromEntries(sockets.map((node, i) => {
      node.computeWorldMatrix(true);
      return [names[i], node.getAbsolutePosition().asArray()];
    })),
    visiblePixels: () => {
      const pixels = new Uint8Array(256 * 256 * 4);
      gl.readPixels(0, 0, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i] || pixels[i + 1] || pixels[i + 2]) count++;
      return count;
    },
  };
  status.textContent = 'Ready';
} catch (error) { status.textContent = `Unavailable: ${error.message}`; }
