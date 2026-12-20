import { Engine, Scene, FreeCamera, Vector3, HemisphericLight, MeshBuilder, StandardMaterial, RawTexture, Texture, Color3, Color4 } from '@babylonjs/core';

const canvas = document.querySelector('#scene'), status = document.querySelector('#status'), events = [];
try {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
  if (engine.webGLVersion !== 2) throw new Error('WebGL 2 unavailable');
  // Private context access is diagnostic only.
  const gl = engine._gl, extension = gl.getExtension('WEBGL_lose_context');
  if (!extension) throw new Error('WEBGL_lose_context unavailable');
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 1);
  const camera = new FreeCamera('camera', new Vector3(0, 0, -3), scene);
  camera.setTarget(Vector3.Zero());
  new HemisphericLight('light', new Vector3(0, 0, -1), scene);
  const plane = MeshBuilder.CreatePlane('textured-plane', { size: 2, sideOrientation: 2 }, scene);
  const material = new StandardMaterial('material', scene);
  material.diffuseColor = Color3.White();
  material.specularColor = Color3.Black();
  material.emissiveColor = Color3.Black();
  material.diffuseTexture = RawTexture.CreateRGBATexture(new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255]), 2, 1, scene, false, false, Texture.NEAREST_SAMPLINGMODE);
  plane.material = material;
  canvas.addEventListener('webglcontextlost', () => events.push('lost'));
  canvas.addEventListener('webglcontextrestored', () => events.push('restored'));
  engine.runRenderLoop(() => scene.render());
  const sample = x => { const pixel = new Uint8Array(4); gl.readPixels(x, 128, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return Array.from(pixel); };
  window.textureRecovery = { events, lose: () => extension.loseContext(), restore: () => extension.restoreContext(), isLost: () => gl.isContextLost(), sample: () => [sample(96), sample(160)] };
  status.textContent = 'Ready';
} catch (error) { status.textContent = `Unavailable: ${error.message}`; }
