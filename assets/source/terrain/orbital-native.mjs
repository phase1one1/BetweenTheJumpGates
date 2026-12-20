// Original deterministic orbital detail. Existing paintings provide only the
// blurred, seam-reconciled geography and palette; details are evaluated at
// every output pixel on the unit sphere, so they do not tile at a UV seam.
const profiles = {
  desert: {seed: 1.2, scale: 1, gain: 28, relief: 1.0},
  basalt: {seed: 3.8, scale: 1.3, gain: 24, relief: 1.1},
  ice: {seed: 6.1, scale: .8, gain: 20, relief: .85},
  ocean: {seed: 8.4, scale: .9, gain: 15, relief: .65},
};

function noise(x,y,z) {
  const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);
  let fx=x-ix,fy=y-iy,fz=z-iz;
  fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);fz=fz*fz*(3-2*fz);
  function hash(a,b,c) {
    let n=Math.imul(a,374761393)+Math.imul(b,668265263)+Math.imul(c,1442695041);
    n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;
  }
  const mix=(a,b,t)=>a+(b-a)*t;
  const a=mix(hash(ix,iy,iz),hash(ix+1,iy,iz),fx);
  const b=mix(hash(ix,iy+1,iz),hash(ix+1,iy+1,iz),fx);
  const c=mix(hash(ix,iy,iz+1),hash(ix+1,iy,iz+1),fx);
  const d=mix(hash(ix,iy+1,iz+1),hash(ix+1,iy+1,iz+1),fx);
  return mix(mix(a,b,fy),mix(c,d,fy),fz)*2-1;
}

export function makeOrbit(image, biome) {
  const p = profiles[biome], w = 4096, h = 2048;
  if (!p) throw Error('Unknown biome: '+biome);
  // Soften the low-resolution painting before resampling, to keep its JPEG
  // structure from pretending to be newly authored surface detail.
  const low = document.createElement('canvas'); low.width = 1024; low.height = 512;
  const lc = low.getContext('2d', {willReadFrequently:true});
  // Draw an opaque underlay so the blur filter cannot fade the canvas edges.
  lc.drawImage(image, 0, 0, 1024, 512);
  lc.filter = 'blur(.5px)'; lc.drawImage(image, 0, 0, 1024, 512); lc.filter = 'none';
  const base = lc.getImageData(0, 0, 1024, 512), b = base.data;
  // Blend longitude boundary and collapse the painted poles to a single color.
  for (let y=0;y<512;y++) {
    for (let x=0;x<64;x++) {
      const l=(y*1024+x)*4,r=(y*1024+1023-x)*4,t=.5*(1-x/64)**2;
      for(let c=0;c<3;c++){const a=b[l+c],z=b[r+c];b[l+c]=a+(z-a)*t;b[r+c]=z+(a-z)*t;}
    }
  }
  for(const north of [true,false]) {
    const pole=north?0:511, avg=[0,0,0];
    for(let x=0;x<1024;x++)for(let c=0;c<3;c++)avg[c]+=b[(pole*1024+x)*4+c]/1024;
    for(let y=0;y<32;y++) {const row=north?y:511-y,t=(1-y/32)**2;
      for(let x=0;x<1024;x++)for(let c=0;c<3;c++){const i=(row*1024+x)*4+c;b[i]=b[i]*(1-t)+avg[c]*t;}
    }
  }
  // Recover mid-scale painting edges after the deblocking pass without copying
  // the old bake's aggressive 4K-sized JPEG sharpening and periodic grain.
  const unsharp=new Uint8ClampedArray(b);
  for(let y=1;y<511;y++)for(let x=1;x<1023;x++)for(let c=0;c<3;c++) {
    const i=(y*1024+x)*4+c;
    const around=(unsharp[i-4]+unsharp[i+4]+unsharp[i-4096]+unsharp[i+4096])*.25;
    b[i]=unsharp[i]+.65*(unsharp[i]-around);
  }
  lc.putImageData(base,0,0);
  const canvas=document.createElement('canvas'); canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingQuality='high';ctx.drawImage(low,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h), a=pixels.data;
  const heights=new Float32Array((w/2)*(h/2));
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  for(let y=0;y<h;y++) {
    const lat=Math.PI*((y+.5)/h-.5), cl=Math.cos(lat), sy=Math.sin(lat);
    for(let x=0;x<w;x++) {
      const lon=2*Math.PI*(x+.5)/w, sx=cl*Math.cos(lon), sz=cl*Math.sin(lon);
      // Sample nonrepeating three-dimensional value noise on the sphere.
      // Incommensurate domain warps break up lattice-aligned forms.
      const warp=noise(sx*7+p.seed,sy*7,sz*7)*2.4;
      const q=p.scale;
      const v1=noise(sx*36*q+warp,sy*36*q-warp,sz*36*q+p.seed);
      const v2=noise(sx*91*q+warp*2,sy*91*q+p.seed,sz*91*q-warp);
      const v3=noise(sx*205*q+p.seed,sy*205*q+warp,sz*205*q-warp*2);
      const ridge=noise(sx*73*q+warp*2,sy*36*q+v1*2,sz*73*q+p.seed);
      let detail;
      if(biome==='desert') detail=.42*v1+.28*v2+.14*v3+.16*ridge;
      else if(biome==='basalt') detail=.38*v1+.26*v2+.16*v3+.20*(Math.abs(ridge)*2-1);
      else if(biome==='ice') detail=.36*v1+.26*v2+.14*v3+.24*(Math.abs(ridge)*2-1);
      else detail=.38*v1+.29*v2+.18*v3+.15*ridge;
      const i=(y*w+x)*4, r=a[i],g=a[i+1],blue=a[i+2];
      const sea=biome==='ocean'?clamp((blue-r-8)/36,0,1):0;
      const cloud=biome==='ocean'?clamp((Math.min(r,g,blue)-135)/65,0,1):0;
      const amount=p.gain*detail*(1-.55*cloud);
      a[i]=r+amount; a[i+1]=g+amount; a[i+2]=blue+amount; a[i+3]=255;
      if(!(x&1)&&!(y&1)) heights[(y/2)*(w/2)+x/2]=detail*p.relief*(1-.7*cloud)*(1-.45*sea);
    }
  }
  ctx.putImageData(pixels,0,0);
  return {canvas, heights};
}

export function makeDataMaps(canvas, heights, biome) {
  const w=2048,h=1024,c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';ctx.drawImage(canvas,0,0,w,h);
  const colors=ctx.getImageData(0,0,w,h).data, normal=ctx.createImageData(w,h), reflect=ctx.createImageData(w,h);
  const lum=i=>.23*colors[i]+.58*colors[i+1]+.19*colors[i+2];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    const i=(y*w+x)*4, left=y*w+(x+w-1)%w,right=y*w+(x+1)%w,up=Math.max(y-1,0)*w+x,down=Math.min(y+1,h-1)*w+x;
    const r=colors[i],g=colors[i+1],b=colors[i+2];
    const sea=Math.max(0,Math.min(1,(b-r-8)/36));
    const cloud=Math.max(0,Math.min(1,(Math.min(r,g,b)-135)/65));
    const geography=biome==='ocean'?(1-sea)*(1-cloud):1;
    const dx=(heights[left]-heights[right])*.35+(lum(left*4)-lum(right*4))*.003*geography;
    const dy=(heights[up]-heights[down])*.35+(lum(up*4)-lum(down*4))*.003*geography;
    const k=127/Math.hypot(dx,dy,1);
    normal.data.set([128+dx*k,128+dy*k,128+k,255],i);
    const v=12+210*sea*(1-cloud);reflect.data.set([v,v,v,255],i);
  }
  ctx.putImageData(normal,0,0);const relief=c.toDataURL('image/png');
  let gloss;if(biome==='ocean'){ctx.putImageData(reflect,0,0);gloss=c.toDataURL('image/png');}
  return {relief,gloss};
}
