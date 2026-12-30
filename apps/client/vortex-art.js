// Shared spiral art for the jump vortices: the same photograph of an ion spiral, blue for the exit vortex and run through a fire
// gradient for the orange entry vortex (canon colours, from memory: see docs/reviews/canon-jump-imagery-20261126.md).
import vortexUrl from './gate-vortex.jpg?url';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';

export const vortexPalettes = {
  orange: {stream:[255,128,28],streamHi:[255,214,120],filament:[255,196,96],flashEdge:[255,96,12],flashCore:[255,246,214],
    spill:'#ff9440',spillSpecular:'#ffd9a0',spin:1,remap:true},
  blue: {stream:[16,119,241],streamHi:[76,179,241],filament:[28,149,247],flashEdge:[20,92,255],flashCore:[225,240,255],
    spill:'#719bff',spillSpecular:'#a2d3ff',spin:-1,remap:false},
};
const fireStops = [[0,[0,0,0]],[.3,[120,28,4]],[.62,[232,108,22]],[1,[255,200,112]]];
const goldStops = [[0,[0,0,0]],[.3,[114,62,2]],[.62,[242,181,22]],[1,[255,248,152]]];
export function fire(t,stops=fireStops) {
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0,c0] = stops[i-1], [t1,c1] = stops[i], k = (t - t0) / (t1 - t0);
      return [c0[0]+(c1[0]-c0[0])*k, c0[1]+(c1[1]-c0[1])*k, c0[2]+(c1[2]-c0[2])*k];
    }
  }
  return stops.at(-1)[1];
}

// Two dynamic textures, painted once the photograph has loaded. Pass the scene that owns them. The gates and the hyperspace lane ask for the
// same pictures and get the same two; the gold set belongs to the ships' own jump points, which dispose of it themselves.
const shared = new WeakMap();
export function createVortexSpirals(scene, size = 512,{gold=false}={}) {
  const known = gold || size !== 512 ? null : shared.get(scene);
  if (known && Object.values(known).every(texture => texture.getInternalTexture())) return known;
  const textures = {};
  if (!gold && size === 512) shared.set(scene, textures);
  for (const kind of Object.keys(vortexPalettes)) {
    textures[kind] = new DynamicTexture('vortex spiral '+kind,{width:size,height:size},scene,true);
    textures[kind].hasAlpha = true;
  }
  const image = new Image();
  image.onload = () => {
    if (scene.isDisposed) return;
    for (const [kind, palette] of Object.entries(vortexPalettes)) {
      const texture = textures[kind];
      if(!texture.getInternalTexture())continue;
      const ctx = texture.getContext(), {width,height} = texture.getSize(), center = width / 2;
      ctx.drawImage(image,0,0,width,height);
      if (palette.remap) {
        const pixels = ctx.getImageData(0,0,width,height), data = pixels.data;
        for (let i = 0; i < data.length; i += 4) {
          // The blue channel saturates across the bright mouth. Keep the
          // darker veins in the gold remap by using the full source colour.
          const tone=gold ? (.18*data[i]+.55*data[i+1]+.27*data[i+2])/255
            : Math.max(data[i],data[i+1],data[i+2])/255;
          const [r,g,b] = fire(tone,gold?goldStops:fireStops);
          data[i] = r; data[i+1] = g; data[i+2] = b;
        }
        ctx.putImageData(pixels,0,0);
      }
      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      const mask = ctx.createRadialGradient(center,center,center*.76,center,center,center);
      mask.addColorStop(0,'white'); mask.addColorStop(1,'transparent');
      ctx.fillStyle = mask;
      ctx.fillRect(0,0,width,height);
      ctx.restore();
      texture.update();
    }
  };
  image.src = vortexUrl;
  return textures;
}
