// Decode actual shipped maps, measure seams and poles, and make a 1:1 pilot crop.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {launchEdge} from './lib/edge.mjs';
const dir=new URL('../../apps/client/terrain/',import.meta.url);
const out=new URL('../../.tmp/orbital-bake/',import.meta.url);await mkdir(out,{recursive:true});
const names=process.argv.slice(2);if(!names.length)names.push('desert','basalt','ocean','ice');
const page=await launchEdge({name:'orbital-check',outDir:'.tmp/orbital-bake'});
try {
  for(const biome of names) {
    const inputs={};
    for(const name of [biome+'.jpg',biome+'-normal.webp',biome+'-orbit-4k.webp',biome+'-orbit-2k.webp',biome+'-relief-2k.png',...(biome==='ocean'?['ocean-reflectance-2k.png']:[])]) inputs[name]=(await readFile(new URL(name,dir))).toString('base64');
    const result=await page.js(`(async()=>{
      const inputs=${JSON.stringify(inputs)}, images={};
      for(const [name,data] of Object.entries(inputs)) {const im=new Image();im.src='data:image/'+(name.endsWith('.png')?'png':name.endsWith('.webp')?'webp':'jpeg')+';base64,'+data;await im.decode();images[name]=im;}
      const stats={};
      for(const [name,im] of Object.entries(images)) {
        const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0);
        const d=ctx.getImageData(0,0,c.width,c.height).data;let seam=0, pole=0, maxSeam=0;
        for(let y=0;y<c.height;y++)for(let ch=0;ch<3;ch++){const v=Math.abs(d[(y*c.width)*4+ch]-d[(y*c.width+c.width-1)*4+ch]);seam+=v;maxSeam=Math.max(maxSeam,v);}
        for(const y of [0,c.height-1])for(let x=1;x<c.width;x++)for(let ch=0;ch<3;ch++)pole+=Math.abs(d[(y*c.width+x)*4+ch]-d[(y*c.width)*4+ch]);
        stats[name]={width:c.width,height:c.height,seamMean:seam/(c.height*3),seamMax:maxSeam,poleMean:pole/(2*(c.width-1)*3)};
      }
      const c=document.createElement('canvas');c.width=1024;c.height=1024;const ctx=c.getContext('2d');
      // Compare corresponding 512-pixel regions; old 2k is enlarged to the 4k scale.
      const draw=(name,sx,sy,sw,sh,dx,dy)=>ctx.drawImage(images[name],sx,sy,sw,sh,dx,dy,512,512);
      draw(${JSON.stringify(biome+'.jpg')},768,256,256,256,0,0);draw(${JSON.stringify(biome+'-orbit-4k.webp')},1536,512,512,512,512,0);
      draw(${JSON.stringify(biome+'-normal.webp')},384,128,128,128,0,512);draw(${JSON.stringify(biome+'-relief-2k.png')},768,256,256,256,512,512);
      return {stats,crop:c.toDataURL('image/png')};
    })()`);
    await writeFile(new URL(biome+'-comparison.png',out),Buffer.from(result.crop.split(',')[1],'base64'));
    for(const [name,s] of Object.entries(result.stats)) {
      if(name===biome+'.jpg'||name===biome+'-normal.webp')continue;
      assert.equal(s.width,name.includes('4k')?4096:2048,name+' width');
      assert.equal(s.height,name.includes('4k')?2048:1024,name+' height');
      assert.ok(s.seamMean<4 && s.seamMax<30,name+' seam');
      assert.ok(s.poleMean<4,name+' poles');
    }
    console.log(biome,JSON.stringify(result.stats));
  }
} finally {await page.close();}
