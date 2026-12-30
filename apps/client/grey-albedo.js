import {canvasTexture,paintLater,paintSteps} from './hull-canvas.js';
import {paintMoon} from './moon-albedo.mjs';
import {terrainFiles} from './terrain-textures.js';
import {AHEAD,sceneBuilds} from './build-queue.js';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';

// The albedo of a grey moon: a terrain's albedo without its colour, with basins and craters of its own. Painted once for each name, in slices
// (build-queue.js), and kept for the next visit. The game has three; no more than KEEP stay when no moon wears them.
const KEEP=4,W=1024,H=512;
const stores=new WeakMap();

function seeded(label) {
  let s=[...label].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,7);
  return ()=>((s=(s*1664525+1013904223)>>>0)/4294967296);
}
/** The steps that paint it from the terrain's picture. */
export function* paintGrey(scene,name,image) {
  const drained=paintLater([],()=>canvasTexture(scene,name+' grey albedo',W,H,function*(ctx) {
    ctx.filter='grayscale(1) brightness(1.15)';ctx.drawImage(image,0,0,W,H);
    ctx.filter='none';
    yield* paintMoon.steps(ctx,seeded(name));
  },false));
  drained.gammaSpace=true;
  yield* paintSteps(drained);
  return drained;
}
// Decoded off the main thread: an image element would be decoded when the canvas is first read, 90 ms in one step.
const decoded=async url=>createImageBitmap(await (await fetch(url)).blob());

/** The grey moons of a system by name; `terrains` are those of its bodies besides the primary (system-sky.js), where basalt is the grey one. */
export const greyMoons=(systemId,terrains)=>systemBodies(systemId).filter(body=>!body.primary).filter((body,i)=>terrains[i]==='basalt').map(body=>body.name);

/** The scene's grey albedos. @param images its terrain images (terrain-textures.js) */
export function greyAlbedos(scene,images,read=decoded) {
  if(stores.has(scene))return stores.get(scene);
  const kept=new Map(),making=new Map(); // name -> {texture, users}, longest unused first; name -> {job, want}
  function trim() {
    for(const [name,row] of kept)if(kept.size>KEEP&&!row.users){row.texture.dispose();kept.delete(name);}
  }
  // Paints it from the albedo at `url`, unless it is there.
  function make(name,url,want) {
    if(kept.has(name))return Promise.resolve();
    const begun=making.get(name);
    if(begun){Object.assign(begun.want,want);sceneBuilds(scene).want('moon '+name,want);return begun.job;} // its picture may still be on the way
    const row={want:{...want}};
    row.job=(async()=>{
      const image=await read(url);
      if(scene.isDisposed)return image.close();
      await sceneBuilds(scene).add('moon '+name,paintGrey(scene,name,image),{...row.want,done(texture){kept.set(name,{texture,users:0});trim();}}).finally(()=>image.close());
    })().catch(()=>{}).finally(()=>making.delete(name)); // without it the moon keeps the terrain's own colour
    making.set(name,row);
    return row.job;
  }
  const store={
    has:name=>kept.has(name),
    /** The albedo for one moon, or undefined. Give it back with `release`. */
    take(name) {
      const row=kept.get(name);
      if(!row)return;
      row.users++;kept.delete(name);kept.set(name,row);
      return row.texture;
    },
    /** True when the texture is one of these: it is no longer worn, but stays. */
    release(texture) {
      for(const row of kept.values())if(row.texture===texture){row.users--;trim();return true;}
      return false;
    },
    make,
    /** Paint a moon the pilot has not reached. A promise, or false when it is painted. */
    prepare(name) {
      if(kept.has(name))return false;
      return images.load(terrainFiles('basalt',scene.getEngine().getCaps().maxTextureSize>=4096)[0])
        .then(albedo=>albedo&&make(name,albedo.url,{rank:AHEAD}).finally(()=>albedo.dispose()));
    },
  };
  stores.set(scene,store);
  return store;
}
