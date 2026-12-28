import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {Matrix,Vector2} from '@babylonjs/core/Maths/math.vector.js';

// The hyperspace sky, after the series: a crimson, clotted space with black holes in it, swirls of finer grain, and light that flares
// somewhere deep inside the clouds. It is seen from the camera's own direction, pixel by pixel, so it stands still in space: turn the ship and the
// clouds turn past, stop it and they stop. The clouds churn slowly in place and never slide one way.
export const SKY_FLASHES=4; // the last one is the glow behind a Shadow vessel (hyperspace-scene.js)

// One 256 x 256 texture holds two slices of a 3D noise lattice (the slice z and z + 1, 37 and 239 texels apart), so 3D noise costs one fetch.
export function noisePixels(size=256){
  const base=new Uint8Array(size*size),pixels=new Uint8Array(size*size*4);
  let seed=71731;
  for(let i=0;i<base.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;base[i]=seed>>>24;}
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    pixels[i]=base[y*size+x];
    pixels[i+1]=base[((y+239)%size)*size+(x+37)%size];
    pixels[i+3]=255;
  }
  return pixels;
}

const fragmentSource=`precision highp float;
  varying vec2 screen;
  uniform sampler2D noiseMap;
  uniform mat4 facing;       // camera to world, turned back by the bend of the beam
  uniform vec2 lens;         // tangent of the half angles
  uniform float phase, dark, detail;
  uniform vec4 flashes[${SKY_FLASHES}]; // direction, strength
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    vec2 uv = (i.xy + vec2(37., 239.) * i.z) + f.xy;
    vec2 pair = texture2D(noiseMap, (uv + .5) / 256.).rg;
    return mix(pair.x, pair.y, f.z);
  }
  vec3 swirl(vec3 d, vec3 axis, float turn, float reach) {
    float near = max(0., dot(d, axis)), a = turn * exp((near - 1.) * reach);
    float c = cos(a), s = sin(a);
    return d * c + cross(axis, d) * s + axis * dot(axis, d) * (1. - c);
  }
  void main() {
    vec3 d = normalize((facing * vec4(screen * lens, 1., 0.)).xyz);
    vec3 s = swirl(d, vec3(.48, .16, .863), 1.7, 7.);
    s = swirl(s, vec3(-.80, -.24, .549), -1.5, 9.);
    s = swirl(s, vec3(.12, .42, -.900), 1.9, 6.);
    // Two layers churn against each other: neither has a direction the eye can follow.
    vec3 p = s * 2.1 + vec3(31.4, 17.2, 8.6);
    vec3 warp = vec3(noise(p + vec3(0., phase, 0.)), noise(p.yzx + vec3(9.2, 0., -phase)), noise(p.zxy + vec3(-phase, 4.1, 0.))) - .5;
    vec3 q = p * 1.45 + warp * 1.7;
    float body = noise(q) * .55 + noise(q * 2.07 + 11.3) * .28 + noise(q * 4.3 - phase * .7) * .17;
    float grain = detail > 0. ? noise(q * 9.1 + warp * 5.) * .6 + noise(q * vec3(21., 17., 24.)) * .4 : .5; // skipped at Low quality
    float holes = smoothstep(.34, .60, noise(p * .92 + warp * 1.3 + 5.7));
    float cloud = smoothstep(.27, .74, body + (grain - .5) * .17 * detail) * mix(.10, 1., holes);
    vec3 red = vec3(.020, .002, .004);
    red = mix(red, vec3(.250, .012, .022), smoothstep(0., .34, cloud));
    red = mix(red, vec3(.560, .062, .064), smoothstep(.26, .74, cloud));
    red = mix(red, vec3(.800, .215, .175), smoothstep(.70, 1., cloud));
    red *= .84 + .32 * (grain - .5) * detail + .16;
    // Light flaring inside the clouds: it shows the cloud in front of it, and is lost in the holes.
    for (int i = 0; i < ${SKY_FLASHES}; i++) {
      if (flashes[i].w < .004) continue;
      float near = max(0., dot(d, flashes[i].xyz));
      float glow = pow(near, 26.) * .55 + pow(near, 150.) * .75;
      red += flashes[i].w * glow * (.12 + cloud * (.55 + .9 * grain)) * vec3(1., .47, .36);
    }
    gl_FragColor = vec4(red * (1. - .82 * dark), 1.);
  }`;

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
    fragmentSource,
  }, {attributes: ['position'], uniforms: ['phase', 'dark', 'detail', 'facing', 'lens', 'flashes'], samplers: ['noiseMap']});
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.fogEnabled = false;
  const noise = RawTexture.CreateRGBATexture(noisePixels(), 256, 256, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
  noise.anisotropicFilteringLevel = 1; // the lattice jumps between cells: anisotropic sampling draws hairlines along the jumps
  noise.wrapU = noise.wrapV = Texture.WRAP_ADDRESSMODE;
  material.setTexture('noiseMap', noise);
  const facing = new Matrix(), turn = new Matrix(), lens = new Vector2(), flashes = new Array(SKY_FLASHES * 4).fill(0);
  material.setMatrix('facing', facing).setVector2('lens', lens).setArray4('flashes', flashes);
  material.setFloat('phase', 0).setFloat('dark', 0).setFloat('detail', 1);
  mesh.material = material;
  mesh.onDisposeObservable.add(() => noise.dispose());
  return {
    mesh, material,
    // camera: whichever one draws this frame; yaw: how far the beam has turned the ship since the ride began.
    frame({camera, aspect, phase, dark, yaw = 0, detail = 1, lights}) {
      camera.computeWorldMatrix();
      camera.getWorldMatrix().getRotationMatrixToRef(facing);
      if (yaw) { Matrix.RotationYToRef(yaw, turn); facing.multiplyToRef(turn, facing); }
      const tall = Math.tan(camera.fov / 2);
      lens.set(tall * aspect, tall);
      lights.forEach((light, i) => { flashes[i * 4] = light.x; flashes[i * 4 + 1] = light.y; flashes[i * 4 + 2] = light.z; flashes[i * 4 + 3] = light.level; });
      material.setMatrix('facing', facing).setVector2('lens', lens).setArray4('flashes', flashes);
      material.setFloat('phase', phase).setFloat('dark', dark).setFloat('detail', detail);
    },
  };
}
