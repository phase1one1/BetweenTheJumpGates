// node tools/validation/bake-galactic-sky.mjs
// Original procedural sky, baked offline to avoid a startup cost in flight.
// The belt is sampled in spherical coordinates with the approved composition
// projected into its central sector. The far side blends across the UV seam.
import {writeFile} from 'node:fs/promises';
import {galacticDirection} from '../../apps/client/galactic-sky.mjs';
import {launchEdge} from './lib/edge.mjs';

function bake(direction){
  const canvas=document.createElement('canvas');
  canvas.width=4096;canvas.height=512;
  const small=document.createElement('canvas');
  small.width=512;small.height=512;
  spiral(small);
  const spiralData=small.getContext('2d').getImageData(0,0,512,512).data;
  const {width:w,height:h}=canvas, ctx=canvas.getContext('2d');
  const image=ctx.createImageData(w,h), pixels=image.data;
  let seed=1231677;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const grid=Float32Array.from({length:65536},()=>rand()*2-1);
  const at=(x,y)=>grid[(x&255)+((y&255)<<8)];
  const smooth=t=>t*t*(3-2*t);
  function noise(x,y) {
    const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j);
    return (1-v)*((1-u)*at(i,j)+u*at(i+1,j))+v*((1-u)*at(i,j+1)+u*at(i+1,j+1));
  }
  const {sin,exp,max,min,sqrt}=Math;
  const bell=x=>exp(-x*x);
  function dust(x,y){
    const bulge=bell((x-320)/196);
    const p=noise(x/119,y/69),q=noise(x/57,y/37),s=noise(x/21,y/19);
    const f=noise(x/10,y/9),g=noise(x/4,y/4),grain=rand()-.5;
    const fine=4*f+2.2*g+1.3*noise(x/2,y/2)+1.5*grain;
    const warp=29*p+16*q+8*s+fine;
    const z=y+warp*.41;
    const rift=y+warp+12*sin(x*.018);
    const branch=y-32*sin(x*.011+1)-.46*warp+7*s;
    const depth=bell(rift/17)*(2.3+q)+bell(branch/8)*(1.2+p)
      +bell(z/76)*max(0,.4+1.15*noise(x/45,y/26)+s*.63+fine*.12);
    const field=exp(.33*p+.24*q+.23*s+.06*fine+.35*grain);
    const halo=(14+12*bulge)*bell(z/112);
    const stream=(22+15*bulge)*bell(z/52);
    const core=bulge*(67*bell((z-5)/57)+32*bell((z+13)/28));
    const density=field*(halo+stream+core)*exp(-depth);
    const spark=rand()**24*sqrt(density)*5+rand()**430*min(1,density/30)*130;
    return [
      field*(.6*halo+.82*stream+core)*exp(-depth*.84)+spark*.91,
      field*(.78*halo+.94*stream+.86*core)*exp(-depth)+spark,
      field*(1.17*halo+1.22*stream+.68*core)*exp(-depth*1.21)+spark*1.1,
    ];
  }
  const focal=360/Math.tan(.44);
  for(let j=0,k=0;j<h;j++) for(let i=0;i<w;i++,k+=4){
    const u=(i+.5)/w,v=(j+.5)/h;
    const [dx,dy,dz]=direction(u,v),angle=(u-.5)*Math.PI*2;
    const sx=640+focal*dx/max(.2,dz),sy=360-focal*dy/max(.2,dz);
    const blend=smooth(min(1,max(0,(dz-.54)/.24)));
    const x=320+angle*920,y=(v-.5)*720;
    const rgb=dust(x+(sx-x)*blend,y+(sy-315+sx*.384+sx*(820-sx)*.00018-y)*blend);
    if(u<.08){
      const other=dust(x+2*Math.PI*920,y),mix=smooth(u/.08);
      for(let c=0;c<3;c++)rgb[c]=mix*rgb[c]+(1-mix)*other[c];
    }
    const fade=smooth(min(1,min(v,1-v)*8));
    for(let c=0;c<3;c++)pixels[k+c]=rgb[c]*.68*fade;
    pixels[k+3]=255;
    if(dz>.8 && Math.abs(sx-713)<52 && Math.abs(sy-165)<52){
      // Box filter the fine spiral knots into a single distant landmark.
      const cx=Math.round((sx-661)*511/104),cy=Math.round((sy-113)*511/104);
      for(let c=0;c<3;c++){
        let sum=0;
        for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
          sum+=spiralData[4*(512*min(511,max(0,cy+a))+min(511,max(0,cx+b)))+c];
        }
        pixels[k+c]+=.28*sum/25;
      }
    }
  }
  ctx.putImageData(image,0,0);
  return canvas.toDataURL('image/webp',.97).split(',')[1];
}

// Procedural additive sky texture. All intensity is in RGB.
function spiral(canvas) {
  const {width:w,height:h}=canvas, ctx=canvas.getContext('2d');
  const image=ctx.createImageData(w,h), pixels=image.data;
  let seed=190337;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const grid=Float32Array.from({length:65536},()=>rand()*2-1);
  const at=(x,y)=>grid[(x&255)+((y&255)<<8)];
  const smooth=t=>t*t*(3-2*t);
  function noise(x,y) {
    const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j);
    return (1-v)*((1-u)*at(i,j)+u*at(i+1,j))+v*((1-u)*at(i,j+1)+u*at(i+1,j+1));
  }
  const {cos,sin,exp,hypot,atan2,log,max,min}=Math;
  const bell=x=>exp(-x*x);
  for(let j=0,k=0;j<h;j++) for(let i=0;i<w;i++,k+=4){
    pixels[k+3]=255;
    const u=(i+.5)/w-.5,v=(j+.5)/h-.5;
    const x=(.9063*u-.4226*v)/.455,y=(.4226*u+.9063*v)/.237;
    const r=hypot(x,y);
    if(r>=1.13) continue;
    const a=atan2(y,x), b=hypot(x,y*.69);
    const m=noise(x*7,y*7), f=noise(x*21,y*21), g=noise(x*55,y*55);
    const grain=rand()-.5, cloud=m*.44+f*.48+g*.42+noise(x*108,y*108)*.38+grain*.61;
    const fade=smooth(min(1,max(0,(1.09-r+.05*m)/.38)));
    const phase=a+4.35*log(.115+r)+.16*sin(3*a+4*r)+.21*m+.09*f+.048*g;
    const ridge=.74*bell(3.3*sin(phase))+.32*bell(1.5*sin(phase))
      +.47*bell(3*sin(phase*2+.6+.8*m+2*r))*(.72+.6*noise(x*4,y*4));
    const dust=bell(7*sin(phase+.32+.065*f))*min(1,r*9)*exp(-r)*(.69+.32*cloud);
    const disc=fade*exp(-2.55*r)*(1+.39*cloud);
    const arms=fade*min(1,r*6)*exp(-1.32*r)*ridge*exp(1.14*cloud);
    const knots=arms*(max(0,g+grain+.36*f-.65)**2)*3;
    const core=bell(b/.044)*192+exp(-b*10)*161+bell(b/.013)*96;
    const glow=core*(1+.07*cloud);
    const stars=arms*rand()**36*360;
    pixels[k]=(glow+disc*86+arms*75+knots*186+stars)*(1-.83*dust);
    pixels[k+1]=(.86*glow+disc*83+arms*133+knots*26+stars)*(1-.96*dust);
    pixels[k+2]=(.65*glow+disc*98+arms*215+knots*79+stars)*(1-1.04*dust);
  }
  ctx.putImageData(image,0,0);
}

const page=await launchEdge({name:'galactic-sky',outDir:'.tmp/galaxy',width:1280,height:720});
try{
  const result=await page.js(`(()=>{${spiral}\nreturn (${bake})(${galacticDirection})})()`);
  const bytes=Buffer.from(result,'base64');
  if(bytes.toString('ascii',8,12)!=='WEBP')throw Error('WebP encoding failed');
  await writeFile(new URL('../../apps/client/galactic-sky.webp',import.meta.url),bytes);
  console.log('Baked galactic sky',bytes.length,'bytes');
}finally{
  await page.close();
}
