import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

// Derive low-amplitude optical relief from the existing painted albedos.
// These are art-directed normals, not topographic measurements.
const dir=new URL('../../apps/client/terrain/',import.meta.url);
const browser=await chromium.launch({executablePath:process.env.B5_BROWSER_EXECUTABLE});
try {
  const page=await browser.newPage();
  for(const biome of ['desert','basalt','ice','ocean']) {
    const jpeg=await readFile(new URL(biome+'.jpg',dir),'base64');
    const maps=await page.evaluate(async ({jpeg,biome})=>{
      const image=new Image();
      image.src='data:image/jpeg;base64,'+jpeg;
      await image.decode();
      const canvas=document.createElement('canvas');
      const w=canvas.width=1024,h=canvas.height=512;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0,w,h);
      const source=ctx.getImageData(0,0,w,h).data;
      const height=new Float32Array(w*h);
      const gloss=ctx.createImageData(w,h);
      for(let p=0;p<height.length;p++) {
        const i=p*4,[r,g,b]=source.subarray(i,i+3);
        const sea=biome==='ocean'?Math.min(1,Math.max(0,(b-r-8)/36)):0;
        const cloud=biome==='ocean'?Math.min(1,Math.max(0,(Math.min(r,g,b)-135)/65)):0;
        height[p]=(.23*r+.58*g+.19*b)*(1-sea)*(1-cloud);
        const reflectance=12+210*sea*(1-cloud);
        gloss.data.set([reflectance,reflectance,reflectance,255],i);
      }
      const out=ctx.createImageData(w,h);
      const relief={basalt:.017,desert:.015,ocean:.008,ice:.012}[biome];
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const dx=(height[y*w+(x+w-1)%w]-height[y*w+(x+1)%w])*relief;
        const dy=(height[Math.max(0,y-1)*w+x]-height[Math.min(h-1,y+1)*w+x])*relief;
        const k=127/Math.hypot(dx,dy,1);
        out.data.set([128+dx*k,128+dy*k,128+k,255],4*(y*w+x));
      }
      const encode=data=>{ctx.putImageData(data,0,0);return canvas.toDataURL('image/webp',.90).split(',')[1];};
      const maps={normal:encode(out)};
      if(biome==='ocean')maps.gloss=encode(gloss);
      return maps;
    },{jpeg,biome});
    for(const [channel,encoded] of Object.entries(maps))
      await writeFile(new URL(biome+'-'+channel+'.webp',dir),Buffer.from(encoded,'base64'));
  }
} finally {await browser.close();}
