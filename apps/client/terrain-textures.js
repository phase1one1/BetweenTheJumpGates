import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';

// The planets' terrain images: which files a terrain needs, how they are loaded, and the sets held ready for the next system.
// Babylon shares the GPU image between textures of one address, so holding a set makes a planet's own load of it immediate.
export const TERRAINS=['desert','ocean','basalt','ice'];

/** The images of one terrain in the order albedo, relief, ground, reflectance; each lists its fallbacks. */
export function terrainFiles(terrain,largeOrbit) {
  const orbit=[terrain+'-orbit-2k.webp',terrain+'.jpg'];
  if(largeOrbit)orbit.unshift(terrain+'-orbit-4k.webp');
  return [{names:orbit},{names:[terrain+'-relief-2k.png',terrain+'-normal.webp'],linear:true},{names:[terrain+'-ground.png'],linear:true},
    ...(terrain==='ocean'?[{names:['ocean-reflectance-2k.png','ocean-gloss.webp'],linear:true}]:[])];
}

// Decode off the main thread, already flipped, with the settings Babylon uses for an <img>: the same texels without the decode in a frame.
async function decode(url) {
  const response=await fetch(url);
  if(!response.ok)throw new Error('terrain image '+response.status);
  return createImageBitmap(await response.blob(),{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'});
}

export function createTerrainTextures(scene,urls,read=decode) {
  const engine=scene.getEngine(),{maxTextureSize,maxAnisotropy}=engine.getCaps(),largeOrbit=maxTextureSize>=4096;
  const held=new Map(); // terrain -> its files, each with the texture that keeps the image on the GPU
  const arriving=new Map(); // address -> the held image being loaded, so a planet that needs it now waits for it instead of decoding it twice
  const urlOf=name=>urls['./terrain/'+name];
  const onGpu=url=>engine.getLoadedTexturesCache().some(image=>image.url===url&&image.isReady&&image.generateMipMaps&&image.invertY);
  function dress(texture,linear) {
    texture.gammaSpace=!linear;
    texture.anisotropicFilteringLevel=Math.min(8,maxAnisotropy||1);
    return texture;
  }
  async function fromBitmap(url) {
    let bitmap,texture;
    try {
      bitmap=await read(url);
      if(scene.isDisposed)return;
      texture=new Texture(url,scene,{buffer:bitmap,deleteBuffer:true});
      const image=texture.getInternalTexture();
      if(!image?.isReady)throw new Error('terrain image not uploaded');
      image._buffer=null; // a restored graphics context reads the file again
      return texture;
    } catch {texture?.dispose();} // the plain loader below tries the same file
    finally {bitmap?.close?.();}
  }
  async function fromImage(url) {
    let texture;
    try {
      await new Promise((resolve,reject)=>{texture=new Texture(url,scene,{onLoad:resolve,onError:reject});});
      return texture;
    } catch {texture?.dispose();}
  }
  /** One texture of the first file in `names` that loads, or undefined. The caller owns it. */
  async function load({names,linear=false}) {
    for(const name of names) {
      const url=urlOf(name);
      if(!url)continue;
      await arriving.get(url)?.catch(()=>{});
      if(scene.isDisposed)return;
      const texture=onGpu(url)?new Texture(url,scene):await fromBitmap(url)??(scene.isDisposed?undefined:await fromImage(url));
      if(texture)return dress(texture,linear);
    }
  }
  /** The whole set at once when every image is already on the GPU, else null. */
  function ready(terrain) {
    const files=terrainFiles(terrain,largeOrbit),found=files.map(({names})=>names.map(urlOf).find(url=>url&&onGpu(url)));
    return found.every(Boolean)?files.map(({linear},i)=>dress(new Texture(found[i],scene),linear)):null;
  }
  /** Keep exactly these terrains; the images of any other are let go. */
  function hold(terrains) {
    for(const [terrain,files] of held)if(!terrains.includes(terrain)) {
      held.delete(terrain);
      for(const file of files)file.texture?.dispose();
    }
    for(const terrain of terrains)if(TERRAINS.includes(terrain)&&!held.has(terrain))held.set(terrain,terrainFiles(terrain,largeOrbit));
  }
  /** Load the next image of the held terrains. Resolves when it is on the GPU, has failed or is no longer wanted; false when none is left. */
  function loadNext() {
    for(const [terrain,files] of held) {
      const file=files.find(entry=>!entry.asked);
      if(!file)continue;
      file.asked=true;
      const url=urlOf(file.names[0]);
      const job=load(file).then(texture=>{
        if(scene.isDisposed||held.get(terrain)!==files)texture?.dispose();
        else file.texture=texture;
      }).finally(()=>arriving.delete(url));
      arriving.set(url,job);
      return job;
    }
    return false;
  }
  return {load,ready,hold,loadNext,
    /** Bytes include the mip chain. The images are shared with any planet showing the same terrain. */
    stats:()=>({terrains:[...held.keys()],images:[...held.values()].flat().filter(file=>file.texture).length,
      bytes:[...held.values()].flat().reduce((sum,{texture})=>{const {width=0,height=0}=texture?.getSize()??{};return sum+Math.round(width*height*16/3);},0)})};
}
