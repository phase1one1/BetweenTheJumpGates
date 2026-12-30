import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import { dithered } from './dither.mjs';

// Integrate the visible shell thickness on each camera ray. A ray grazing
// the solid globe crosses more air than one looking straight at the ground.
export function atmosphereMaterial(scene, camera, sunlight, shellHeight) {
  // The title's stylised sunrise uses its own thicker globe. Flight shells
  // use the actual tangent angle so the light peaks right at the solid limb.
  const scattering=shellHeight ? `
        float scaled = mu * ${(1/Math.sqrt(1-(1+shellHeight)**-2)).toFixed(6)};
        float column = scaled - sqrt(max(0.,scaled*scaled-1.));
        float haze = column*(.48+.52*column);
        float altitude = dot(normal,sun);
        float day = smoothstep(-.19,.36,altitude);
        vec3 air = mix(tint,vec3(1.,.64,.42),1.8*day*(1.-day));
        float light = haze*(.04+.88*day);
        if(detail>.5){
          // The long path near dawn reddens the lower air. A thinner,
          // cooler sunlit rim sits above it and fades around the night side.
          float dawn = 1.-smoothstep(.0,.24,abs(altitude-.035));
          float line = column*column;
          air = mix(tint,vec3(1.,.46,.18),dawn*.84);
          air += line*mix(vec3(.29,.44,.56),vec3(.6,.4,.15),dawn);
          light += haze*(.43*dawn+.12*day);
        }
        gl_FragColor = vec4(air,density*light);` : `
        float intercept = mu*mu - .022;
        float path = intercept > 0. ? .022 / (mu + sqrt(intercept)) : 2.*mu;
        float light = smoothstep(-.36,.65,dot(normal,sun));
        gl_FragColor = vec4(tint,(.13+.87*light)*min(1.,4.*path))*density;`;
  const shader = new ShaderMaterial('sunlit atmospheric limb', scene, {
    vertexSource: `precision highp float;
      attribute vec3 position, normal;
      uniform mat4 world, worldViewProjection;
      varying vec3 p, n;
      void main() {
        p = (world * vec4(position,1.)).xyz;
        n = normalize(mat3(world) * normal);
        gl_Position = worldViewProjection * vec4(position,1.);
      }`,
    fragmentSource: `precision highp float;
      uniform vec3 eye, sun, tint;
      uniform float density,detail;
      varying vec3 p, n;
      void main() {
        vec3 normal = normalize(n);
        float mu = clamp(dot(normal,normalize(eye-p)),0.,1.);
        ${scattering}
        ${dithered('gl_FragColor.a')}
      }`
  }, {attributes:['position','normal'],uniforms:['world','worldViewProjection','eye','sun','tint','density','detail'],needAlphaBlending:true});
  shader.alphaMode = Constants.ALPHA_ADD;
  shader.disableDepthWrite = true;
  shader.setFloat('density',1);
  // The key light is the system's star and changes with the system, so the lit side follows it.
  const sun=sunlight.direction.clone();
  shader.onBindObservable.add(()=>{
    sun.copyFrom(sunlight.direction).normalize().scaleInPlace(-1);
    shader.setVector3('sun',sun);shader.setVector3('eye',camera.globalPosition);
    if(shellHeight)shader.setFloat('detail',scene.metadata?.celestialDetail?1:0);
  });
  return shader;
}
