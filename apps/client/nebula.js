import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {gasStrip,nebulaLook,WIDTH,HEIGHT} from './nebula.mjs';
import {createSkyBelt} from './sky-belt.js';
import {dithered} from './dither.mjs';

export function createNebula(B,scene,stars){
  const texture=RawTexture.CreateRGBATexture(gasStrip(),WIDTH,HEIGHT,scene,false,false,Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
  texture.wrapU=Constants.TEXTURE_WRAP_ADDRESSMODE;
  texture.wrapV=Constants.TEXTURE_MIRROR_ADDRESSMODE;
  let height=nebulaLook('epsilon').height;
  const sky=createSkyBelt(B,scene,stars,{
    name:'interstellar clouds',texture,colors:['cloud','edge'],
    direction(u,v){
      const angle=(u-.5)*Math.PI*2,latitude=(v-.5)*height,r=Math.cos(latitude);
      return [r*Math.sin(angle),Math.sin(latitude),r*Math.cos(angle)];
    },
    fragment:`
        vec4 density=texture2D(sky,sampleAt);
        // Sample the strip's own turbulence at a closer scale so even
        // narrow filaments stay crisp. The weave wraps around the same seam.
        float grain=texture2D(sky,sampleAt*vec2(6.,5.)+.07*density.aa).a;
        vec3 gasLight=cloud*density.r*(.56+.88*grain);
        gasLight+=edge*density.g*(.2+1.6*grain);
        gasLight+=vec3(.45,.40,.32)*density.b*grain;
        gl_FragColor=vec4(gasLight,1.);
        ${dithered('gl_FragColor.rgb')}
    `,
  });
  const {belt,plain,warped}=sky;
  return {
    ...sky,
    setSystem(id,culture){
      const look=nebulaLook(id,culture);
      if(look.height!==height){
        height=look.height;
        sky.refreshGeometry();
      }
      belt.rotation.set(look.pitch,look.heading,look.tilt);
      const cloud=B.Color3.FromHexString(look.cloud).scale(.55),edge=B.Color3.FromHexString(look.edge).scale(.43);
      plain.setColor3('cloud',cloud).setColor3('edge',edge);
      warped.setColor3('cloud',cloud).setColor3('edge',edge);
    },
  };
}
