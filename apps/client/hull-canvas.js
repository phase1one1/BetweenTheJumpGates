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

// paint(ctx,w,h) runs on a scratch canvas; the result is copied into a new DynamicTexture. invertY is the flag
// passed to tex.update (the default, true, is the right one for every wrapped or clamped hull texture so far).
export function canvasTexture(scene,label,w,h,paint,wrap,invertY=true){
  const tex=new DynamicTexture(label,{width:w,height:h},scene,true);
  const scratch=scratchLayer(w,h);
  paint(scratch.ctx,w,h);
  const ctx=tex.getContext();ctx.clearRect(0,0,w,h);ctx.drawImage(scratch.canvas,0,0);tex.update(invertY);
  tex.wrapU=tex.wrapV=wrap?Texture.WRAP_ADDRESSMODE:Texture.CLAMP_ADDRESSMODE;
  return tex;
}
