// Bake once from the game's basalt terrain. No procedural texture work runs during flight.
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

const directory='apps/client/terrain';
const original=(await readFile(directory+'/basalt.jpg')).toString('base64');
const browser=await chromium.launch({executablePath:process.env.B5_BROWSER_EXECUTABLE});
try {
  const page=await browser.newPage();
  const maps=await page.evaluate(async original=>{
    const image=new Image();
    image.src='data:image/jpeg;base64,'+original;
    await image.decode();
    const canvas=document.createElement('canvas'),width=2048,height=1024;
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(image,0,0,width,height);
    const source=ctx.getImageData(0,0,width,height).data;
    const diffuse=ctx.createImageData(width,height),normal=ctx.createImageData(width,height);
    const relief=new Float32Array(width*height);
    function random(x,y,salt){
      let n=Math.imul(x+salt,73856093)^Math.imul(y+311,19349663);
      n=Math.imul(n^(n>>>16),0x21f0aaad);
      return ((n^(n>>>15))>>>0)/4294967296;
    }
    const cells=18,rows=12;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
      const i=y*width+x,j=i*4,u=x/width,v=y/height;
      const luminance=.30*source[j]+.57*source[j+1]+.13*source[j+2];
      const grit=random(x,y,1);
      // Fractures run between grains. Distort the grain boundaries to avoid straight grid lines.
      const sx=u*cells+.18*Math.sin(6*Math.PI*u+13*v)+.08*Math.sin(28*Math.PI*u+4*v);
      const sy=v*rows+.16*Math.sin(4*Math.PI*u+16*v);
      const col=Math.floor(sx),row=Math.floor(sy);
      let first=10,second=10,oxide=0;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) {
        const cx=col+dx,cy=row+dy,wrapped=(cx+cells)%cells;
        const gx=cx+.08+.84*random(wrapped,cy,23),gy=cy+.08+.84*random(wrapped,cy,71);
        const d=(gx-sx)**2+(gy-sy)**2;
        if(d<first){second=first;first=d;oxide=random(wrapped,cy,7);}
        else if(d<second)second=d;
      }
      const fissure=Math.max(0,1-(Math.sqrt(second)-Math.sqrt(first))*23);
      const mineral=oxide>.78 && grit>.91 ? 21 : 0;
      const tone=55+.49*luminance+9*grit+8*oxide-18*fissure+mineral;
      diffuse.data[j]=tone+13*oxide;
      diffuse.data[j+1]=tone+2*oxide;
      diffuse.data[j+2]=tone+4-8*oxide;
      diffuse.data[j+3]=255;
      relief[i]=luminance*.075+2.8*grit-5*fissure+mineral*.12;
    }
    function at(x,y){return relief[Math.max(0,Math.min(height-1,y))*width+((x+width)%width)];}
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const j=4*(y*width+x),dx=.23*(at(x-1,y)-at(x+1,y)),dy=.23*(at(x,y+1)-at(x,y-1));
      const scale=127/Math.hypot(dx,dy,1);
      normal.data[j]=128+dx*scale;normal.data[j+1]=128+dy*scale;
      normal.data[j+2]=128+scale;normal.data[j+3]=255;
    }
    ctx.putImageData(diffuse,0,0);
    const albedo=canvas.toDataURL('image/webp',.90).split(',')[1];
    ctx.putImageData(normal,0,0);
    const reliefCanvas=document.createElement('canvas');
    reliefCanvas.width=width/2;reliefCanvas.height=height/2;
    reliefCanvas.getContext('2d').drawImage(canvas,0,0,reliefCanvas.width,reliefCanvas.height);
    return [albedo,reliefCanvas.toDataURL('image/webp',.86).split(',')[1]];
  },original);
  for(const [i,name] of ['asteroid-crust.webp','asteroid-crust-normal.webp'].entries()){
    const data=Buffer.from(maps[i],'base64');
    await writeFile(directory+'/'+name,data);
    console.log(name,data.length);
  }
}finally{await browser.close();}
