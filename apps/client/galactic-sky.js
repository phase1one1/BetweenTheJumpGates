import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {galacticDirection} from './galactic-sky.mjs';
import {createSkyBelt} from './sky-belt.js';
import {dithered} from './dither.mjs';

// The same distant landmarks remain fixed as local gas changes between systems.
// Baked by tools/validation/bake-galactic-sky.mjs with the north edge at v=0.
export function createGalacticSky(B,scene,stars){
  const texture=new Texture(new URL('./galactic-sky.webp',import.meta.url).href,scene,false,false);
  texture.wrapU=Constants.TEXTURE_WRAP_ADDRESSMODE;
  texture.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
  return createSkyBelt(B,scene,stars,{
    name:'galactic plane',alphaIndex:-3,texture,direction:galacticDirection,
    fragment:'gl_FragColor=vec4(texture2D(sky,sampleAt).rgb,1.);'+dithered('gl_FragColor.rgb'),
  });
}
