import { Engine, Scene, FreeCamera, Vector3, MeshBuilder, StandardMaterial, Color3, Color4 } from '@babylonjs/core';

// Deliberately isolated: private GL access is diagnostic-only, not a renderer contract.
const canvas = document.querySelector('#scene');
const status = document.querySelector('#status');
const events = [];
try {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
  if (engine.webGLVersion !== 2) throw new Error('WebGL 2 unavailable');
  const gl = engine._gl;
  const extension = gl.getExtension('WEBGL_lose_context');
  if (!extension) throw new Error('WEBGL_lose_context unavailable');
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 1);
  const camera = new FreeCamera('camera', new Vector3(0, 0, -5), scene);
  camera.setTarget(Vector3.Zero());
  const box = MeshBuilder.CreateBox('box', { size: 2 }, scene);
  const material = new StandardMaterial('material', scene);
  material.emissiveColor = new Color3(1, 0.2, 0.1);
  box.material = material;
  canvas.addEventListener('webglcontextlost', () => events.push('lost'));
  canvas.addEventListener('webglcontextrestored', () => events.push('restored'));
  engine.runRenderLoop(() => scene.render());
  window.contextDiagnostic = {
    events,
    lose: () => extension.loseContext(),
    restore: () => extension.restoreContext(),
    isLost: () => gl.isContextLost(),
    sample: () => {
      const pixel = new Uint8Array(4);
      gl.readPixels(128, 128, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return Array.from(pixel);
    },
  };
  status.textContent = 'Ready';
} catch (error) { status.textContent = `Unavailable: ${error.message}`; }
