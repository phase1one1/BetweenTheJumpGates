import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';

// Shared texture painting for the ship modules.
// A DynamicTexture canvas is GPU-backed: thousands of small fills, and above all fills made while ctx.filter is set,
// are replayed (each one blurred) at the first render, which takes minutes under software GL and stalls the first
// frame on weak GPUs. So painters draw on a CPU-backed scratch canvas, which is copied into the texture in one
// drawImage. Never set ctx.filter around many fills: draw the layer unfiltered with scratchLayer(), then blur it
// once with blurLayer(). Soft gradients need no filter.

// A CPU-backed canvas (and its 2D context) of the given size, for painting and for unfiltered layers.
export function scratchLayer(w,h){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  return {canvas,ctx:canvas.getContext('2d',{willReadFrequently:true})};
}

// Draws a layer onto ctx through one blur (a single filtered drawImage), then clears the filter.
export function blurLayer(ctx,layer,px){
  ctx.filter='blur('+px+'px)';ctx.drawImage(layer.canvas||layer,0,0);ctx.filter='none';
}

// A wave that repeats across a tile of `size` pixels (a power of two), as wave(a*x+b*y) with whole-number frequencies a and b.
// Tiling mottle and rib fields sum many of these per pixel: a lookup replaces the sine.
export function tileWave(size,phase){
  const table=Float64Array.from({length:size},(_,i)=>Math.sin(2*Math.PI*i/size+phase)),mask=size-1;
  return i=>table[i&mask];
}

// Paint that waits. A build in slices (build-queue.js) makes its textures at once and paints them in later steps. Whatever asks for
// such a texture sooner (a material about to be drawn, another painter) gets it painted on the spot, so an empty one is never seen.
const waiting=new WeakMap(); // texture -> the rest of its painting
let later=null; // the list that takes the textures of the build now running
/** Run `build`; the textures it makes with canvasTexture go into `list` unpainted. */
export function paintLater(list,build){
  const outer=later;later=list;
  try{return build();}finally{later=outer;}
}
/** What is left of a texture's painting, in steps. */
export function* paintSteps(texture){while(paintOn(texture))yield;}
function paintOn(texture){
  const steps=waiting.get(texture);
  if(!steps)return false;
  if(!steps.next().done)return true;
  waiting.delete(texture);delete texture.isReady;delete texture.getContext;
  return false;
}
function* painting(tex,w,h,paint,invertY){
  const scratch=scratchLayer(w,h),steps=paint(scratch.ctx,w,h);
  if(steps?.next)while(!steps.next().done)yield;
  yield;
  const ctx=DynamicTexture.prototype.getContext.call(tex);ctx.clearRect(0,0,w,h);ctx.drawImage(scratch.canvas,0,0);tex.update(invertY);
}

// paint(ctx,w,h) runs on a scratch canvas; the result is copied into a new DynamicTexture. A long paint can be a generator that yields
// between its parts. invertY is the flag passed to tex.update (the default, true, is the right one for every wrapped or clamped hull
// texture so far).
export function canvasTexture(scene,label,w,h,paint,wrap,invertY=true){
  const tex=new DynamicTexture(label,{width:w,height:h},scene,true);
  tex.wrapU=tex.wrapV=wrap?Texture.WRAP_ADDRESSMODE:Texture.CLAMP_ADDRESSMODE;
  waiting.set(tex,painting(tex,w,h,paint,invertY));
  const now=()=>{while(paintOn(tex));};
  if(!later){now();return tex;}
  tex.isReady=()=>{now();return tex.isReady();};
  tex.getContext=()=>{now();return tex.getContext();};
  later.push(tex);
  return tex;
}
