function seededRandom(seed) {
  return ()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
}

const surfaceGrain={
  ocean:{bands:[6,12,24,48],ratio:2,strength:20},
  desert:{bands:[4,8,16,32,64],ratio:3,strength:44},
  ice:{bands:[6,12,24,48],ratio:1,strength:38},
  basalt:{bands:[5,10,20,40,80],ratio:1,strength:48},
};

function noiseLayer(size,ratio,random) {
  const rows=size*ratio;
  const samples=Float32Array.from({length:size*rows},random);
  return (u,v)=>{
    const x=u*size,y=v*rows;
    const bx=Math.floor(x),by=Math.floor(y);
    const i=(bx+size)%size,j=(by+rows)%rows;
    const nextX=(i+1)%size,nextY=(j+1)%rows;
    const dx=x-bx,dy=y-by;
    const sx=dx*dx*(3-2*dx),sy=dy*dy*(3-2*dy);
    const a=samples[j*size+i]*(1-sx)+samples[j*size+nextX]*sx;
    const b=samples[nextY*size+i]*(1-sx)+samples[nextY*size+nextX]*sx;
    return a*(1-sy)+b*sy;
  };
}

export function refineSurface(ctx,image,name,width,height) {
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,0,0,width,height);
  const base=ctx.getImageData(0,0,width,height);
  const output=ctx.createImageData(width,height);
  const seamWidth=width/32;
  for(let y=0;y<height;y++)for(let x=0;x<seamWidth;x++){
    const left=(y*width+x)*4,right=(y*width+width-1-x)*4;
    const blend=.5*(1-x/seamWidth)**2;
    for(let channel=0;channel<3;channel++){
      const a=base.data[left+channel],b=base.data[right+channel];
      base.data[left+channel]=a+(b-a)*blend;
      base.data[right+channel]=b+(a-b)*blend;
    }
  }
  const size=256,profile=surfaceGrain[name];
  const grain=new Float32Array(size*size);
  const random=seededRandom(1709+name.length);
  const warp=noiseLayer(3,1,random);
  const layers=profile.bands.map(band=>noiseLayer(band,profile.ratio,random));
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,warpedV=v+.085*(warp(u,v)-.5);
    let variation=0;
    for(let i=0;i<layers.length;i++) {
      const noise=layers[i](u,warpedV)-.5;
      variation+=name==='ice' ? (Math.abs(noise)-.2)*.55**i : noise*.59**i;
    }
    grain[y*size+x]=variation*profile.strength;
  }
  for(let y=0;y<height;y++){
    const row=y*width,above=Math.max(y-3,0)*width,below=Math.min(y+3,height-1)*width;
    const grainRow=(y%size)*size;
    for(let x=0;x<width;x++){
      const center=(row+x)*4,left=(row+Math.max(x-3,0))*4,right=(row+Math.min(x+3,width-1))*4;
      const upper=(above+x)*4,lower=(below+x)*4;
      const detail=grain[grainRow+x%size];
      for(let channel=0;channel<3;channel++){
        const value=base.data[center+channel];
        const around=(base.data[left+channel]+base.data[right+channel]+base.data[upper+channel]+base.data[lower+channel])*.25;
        output.data[center+channel]=value+(value-around)*.9+detail;
      }
      output.data[center+3]=255;
    }
  }
  ctx.putImageData(output,0,0);
}


