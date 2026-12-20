import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

const folder=new URL('../../apps/client/fleet-materials/',import.meta.url);
const original=await readFile(new URL('earth.jpg',folder));
const browser=await chromium.launch({executablePath:process.env.B5_BROWSER_EXECUTABLE});
try {
  const page=await browser.newPage();
  for(const kind of ['cargo','jackal','ceramic']){
    const url=await page.evaluate(async ({kind,bytes})=>{
      const source=new Image();source.src='data:image/jpeg;base64,'+bytes;await source.decode();
      const size=512,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
      const ctx=canvas.getContext('2d'),prize=kind==='jackal';
      // Different crop origins preserve distinct panel arrangements on the two ships.
      ctx.drawImage(source,prize?53:4,prize?6:85,512,512,0,0,size,size);
      const frame=ctx.getImageData(0,0,size,size),pixels=frame.data;
      const luminance=new Float32Array(size*size);
      for(let i=0;i<luminance.length;i++)luminance[i]=.28*pixels[i*4]+.58*pixels[i*4+1]+.14*pixels[i*4+2];
      let seed=9741;
      const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        const i=y*size+x,l=luminance[i],noise=random();
        const hardEdge=Math.abs(l-luminance[y*size+(x+1)%size])+Math.abs(l-luminance[((y+1)%size)*size+x]);
        const chip=l<53||hardEdge>24+noise*25||noise>.993;
        if(kind==='ceramic'){
          // Pale EarthForce armor preserves vents and open panel joints.
          const value=l<49 ? l*1.27 : 94+l*.98;
          for(let c=0;c<3;c++)pixels[i*4+c]=value+(c-1)*3;
          continue;
        }
        const bands=prize ? (x>266 && x<319 && y>205 && y<465 && (x+y)%48<24) :
          (y>83 && y<110 || y>417 && y<431);
        const hue=bands ? (prize?[182,111,40]:[213,178,107]) :
          prize ? [72,100,95] : [158,108,67];
        const light=.22+l/117,paint=chip?.12:.72+noise*.16;
        for(let c=0;c<3;c++)pixels[i*4+c]=pixels[i*4+c]*(1-paint)+hue[c]*light*paint;
      }
      ctx.putImageData(frame,0,0);
      if(kind==='ceramic')return canvas.toDataURL('image/jpeg',.92);
      ctx.globalAlpha=.65;ctx.fillStyle=prize?'#edd49d':'#ebe6d5';
      ctx.font='bold 12px monospace';ctx.fillText(prize?'J–07':'SVC 042',45,191);
      for(let i=0;i<12;i++)ctx.fillRect(46+i*3,195,1+i%2,5);
      return canvas.toDataURL('image/jpeg',.92);
    },{kind,bytes:original.toString('base64')});
    await writeFile(new URL(kind+'.jpg',folder),Buffer.from(url.split(',')[1],'base64'));
  }
} finally {await browser.close();}
