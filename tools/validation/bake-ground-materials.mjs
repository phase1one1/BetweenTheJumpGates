import {writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

// Original, periodic surface fields. Compute slopes before quantizing the
// height field so very close views don't expose 8-bit steps in the lighting.
function bake(biome) {
  const size=512,canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(size,size);
  let seed=217+biome.length;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const wrap=(i,n)=>(i%n+n)%n;
  const mix=(a,b,t)=>a+(b-a)*t;
  const clamp=v=>Math.min(1,Math.max(0,v));
  const smooth=t=>t*t*(3-2*t);
  const tau=Math.PI*2;
  function field(n){
    const values=Float32Array.from({length:n*n},random);
    return (u,v)=>{
      const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y);
      const a=wrap(i,n),b=wrap(j,n),c=(a+1)%n,d=(b+1)%n;
      const f=smooth(x-i),g=smooth(y-j);
      return mix(mix(values[b*n+a],values[b*n+c],f),mix(values[d*n+a],values[d*n+c],f),g);
    };
  }
  function fractures(n){
    const sites=Array.from({length:n*n},()=>[.12+.76*random(),.12+.76*random(),random()]);
    return (u,v)=>{
      const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y);
      let first=Infinity,second=Infinity,shade=0;
      for(let row=j-1;row<=j+1;row++)for(let col=i-1;col<=i+1;col++){
        const [px,py,tint]=sites[wrap(row,n)*n+wrap(col,n)];
        const d=(col+px-x)**2+(row+py-y)**2;
        if(d<first){second=first;first=d;shade=tint;}
        else if(d<second)second=d;
      }
      return [Math.sqrt(second)-Math.sqrt(first),shade];
    };
  }
  const drift=field(3),warp=field(7),bed=field(12),grain=field(37),chips=field(89),dust=field(191);
  const plates=fractures(biome==='ice'?7:17);
  const heights=new Float32Array(size*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size;
    const dx=warp(u,v)-.5,dy=warp(v,-u)-.5;
    const a=u+.052*dx,b=v+.052*dy;
    const terrain=bed(a,b),mid=grain(a,b)-.5,fine=chips(a,b)-.5,silt=dust(u,v)-.5;
    let height,tone,mineral;
    if(biome==='ocean'){
      const swell=Math.sin(tau*(4*u+7*v+.64*dx+.43*dy));
      const chop=Math.sin(tau*(6*u+13*v+1.2*dx+.45*dy+.85*terrain));
      const wind=Math.sin(tau*(14*u+32*v+1.6*terrain+.44*mid));
      height=.48+.22*swell+(.085+.095*terrain)*chop+.042*wind+.08*mid+.035*fine;
      mineral=clamp((swell*.45+chop*.37+wind*.12-.49)*2.8)*terrain;
      tone=.39+.26*terrain+.22*mineral+.13*mid;
    }else if(biome==='desert'){
      const wave=.5+.5*Math.sin(tau*(2*u+7*v+1.5*dx+drift(v,u)));
      const dunes=wave**1.8;
      const layers=.5+.5*Math.sin(tau*(4*u+21*v+2.1*dx+.47*terrain));
      mineral=smooth(clamp((terrain+.34*mid-.39)*3))*layers;
      height=.16+.35*dunes+.22*terrain+.12*mineral+.14*mid+.04*fine;
      tone=.25+.35*dunes+.21*terrain+.16*mineral+.24*mid+.17*fine+.085*silt;
    }else{
      const [gap,plate]=plates(a+.014*mid,b-.012*mid);
      const crack=1-smooth(clamp(gap/(biome==='ice'?.058:.19)));
      const coarse=drift(a,b),edge=Math.exp(-((gap-.08)**2)/.0018);
      if(biome==='ice'){
        mineral=clamp(.76*crack+.32*(1-Math.abs(2*terrain-1))**9);
        height=.42+.17*plate+.18*coarse+.11*edge-.30*mineral+.12*mid+.055*fine;
        tone=.46+.24*coarse+.16*plate-.34*mineral+.16*mid+.07*fine+.05*silt;
      }else{
        mineral=clamp(.8*edge+.23*coarse+.22*fine);
        const exposed=smooth(clamp((terrain-.19)*2));
        height=.29+.18*plate*exposed+.23*terrain+.16*mid+.065*fine+.05*mineral-.16*crack*exposed;
        tone=.23+.24*plate*exposed+.31*terrain+.21*mid+.21*fine+.12*mineral+.08*silt-.16*crack*exposed;
      }
    }
    const p=(y*size+x)*4;
    heights[y*size+x]=height;
    image.data[p+2]=Math.round(clamp(tone)*255);
    image.data[p+3]=128+Math.round(clamp(mineral)*127);
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const gradientX=heights[y*size+wrap(x+1,size)]-heights[y*size+wrap(x-1,size)];
    const gradientY=heights[wrap(y+1,size)*size+x]-heights[wrap(y-1,size)*size+x];
    const p=(y*size+x)*4;
    image.data[p]=Math.round(255*clamp(.5+4*gradientX));
    image.data[p+1]=Math.round(255*clamp(.5-4*gradientY));
  }
  ctx.putImageData(image,0,0);
  return canvas.toDataURL('image/png').split(',')[1];
}

const browser=await chromium.launch({executablePath:process.env.B5_BROWSER_EXECUTABLE});
try{
  const page=await browser.newPage();
  for(const name of ['desert','ocean','basalt','ice']){
    const png=Buffer.from(await page.evaluate(bake,name),'base64');
    await writeFile(new URL('../../apps/client/terrain/'+name+'-ground.png',import.meta.url),png);
    console.log(name,png.length);
  }
}finally{await browser.close();}
