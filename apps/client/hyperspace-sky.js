import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';

function nebulaTexture(scene) {
  const size = 256;
  const texture = new DynamicTexture('hyper nebula', {width: size, height: size}, scene, true);
  const context = texture.getContext();
  const pixels = context.createImageData(size, size);
  // Periodic grids keep the drifting texture seamless. Bake the warped cloud
  // shapes and the finer wisps once, outside the frame loop.
  let seed = 71731;
  const grids = [4, 8, 16, 32, 64].map(n => ({
    n, values: Float32Array.from({length: n * n}, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }),
  }));
  function noise({n, values}, x, y) {
    const i = Math.floor(x *= n), j = Math.floor(y *= n), mask = n - 1;
    let u = x - i, v = y - j;
    u *= u * (3 - 2 * u); v *= v * (3 - 2 * v);
    const a = values[(j & mask) * n + (i & mask)], b = values[(j & mask) * n + ((i + 1) & mask)];
    const c = values[((j + 1) & mask) * n + (i & mask)], d = values[((j + 1) & mask) * n + ((i + 1) & mask)];
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const px = u + .29 * noise(grids[0], u, v), py = v + .23 * noise(grids[1], u + .36, v + .43);
    const field = .67 * noise(grids[0], px, py) + .23 * noise(grids[1], px, py) + .1 * noise(grids[2], px, py);
    const fine = .55 * noise(grids[2], px, py) + .3 * noise(grids[3], px, py) + .15 * noise(grids[4], px, py);
    const i = (y * size + x) * 4;
    pixels.data[i] = 255 * Math.max(0, Math.min(1, (field - .31) * 2.25));
    pixels.data[i + 1] = 255 * fine;
    pixels.data[i + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
  texture.update();
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
  return texture;
}

export function createHyperspaceSky(scene) {
  const mesh = new Mesh('hyper red sky', scene);
  const data = new VertexData();
  // A full-screen triangle at the far plane. Depth testing protects opaque
  // hulls regardless of draw order, and transparent effects draw over the sky.
  data.positions = [-1, -1, 0, 3, -1, 0, -1, 3, 0];
  data.indices = [0, 1, 2];
  data.applyToMesh(mesh);
  const material = new ShaderMaterial('hyper red sky', scene, {
    vertexSource: `precision highp float;
      attribute vec3 position;
      varying vec2 screen;
      void main() {
        screen = position.xy;
        #ifdef USE_REVERSE_DEPTHBUFFER
          gl_Position = vec4(screen, -1., 1.);
        #else
          gl_Position = vec4(screen, 1., 1.);
        #endif
      }`,
    fragmentSource: `precision mediump float;
      varying vec2 screen;
      uniform sampler2D nebula;
      uniform float phase, flash, dark;
      void main() {
        vec2 uv = screen * .5 + .5;
        vec2 clouds = texture2D(nebula, vec2(.23, .19) + uv * vec2(.85, .62) + vec2(phase * .014, phase * .009)).rg;
        vec2 wisps = texture2D(nebula, vec2(.67, .44) + uv * vec2(1.06, .76) - vec2(phase * .019, phase * .012)).rg;
        float light = smoothstep(.15, .87, .69 * clouds.r + .31 * wisps.r);
        float veins = light * (.38 + .48 * clouds.g + .31 * wisps.g);
        float horizon = 1. - smoothstep(.05, 1.65, length(vec2(screen.x * .74, screen.y + .17)));
        vec3 red = vec3(.045, .005, .011) + vec3(.18, .023, .018) * horizon;
        red += veins * vec3(.52, .108, .056) * (.62 + .38 * horizon);
        red += flash * (.03 + veins * .20) * vec3(1., .51, .36);
        gl_FragColor = vec4(red * (1. - .85 * dark), 1.);
      }`,
  }, {attributes: ['position'], uniforms: ['phase', 'flash', 'dark'], samplers: ['nebula']});
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.fogEnabled = false;
  material.setTexture('nebula', nebulaTexture(scene));
  material.setFloat('phase', 0);
  material.setFloat('flash', 0);
  material.setFloat('dark', 0);
  mesh.material = material;
  return mesh;
}
