import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';

export function finishTexture(scene,name,width,height) {
  const texture=new DynamicTexture(name,{width,height},scene,true,Texture.TRILINEAR_SAMPLINGMODE);
  texture.anisotropicFilteringLevel=Math.min(8,scene.getEngine().getCaps().maxAnisotropy || 1);
  return texture;
}

function seededRandom(seed) {
  return ()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
}

function drawPanelTile(ctx,style) {
  const size=512,random=seededRandom(3387);
  ctx.fillStyle='#85878a';
  ctx.fillRect(0,0,size,size);
  for(let row=0;row<4;row++)for(let column=0;column<4;column++){
    const x=column*128-(row%2)*64,y=row*128;
    const tint=188+Math.floor(random()*29);
    const bevel=ctx.createLinearGradient(0,y,0,y+128);
    bevel.addColorStop(0,'#f5f5f5');
    bevel.addColorStop(.065,`rgb(${tint},${tint},${tint})`);
    bevel.addColorStop(1,`rgb(${tint-21},${tint-21},${tint-21})`);
    for(const wrap of [x,x+size]) {
      if(wrap+128<=0 || wrap>=size)continue;
      ctx.fillStyle=bevel;
      ctx.fillRect(wrap+2,y+2,124,124);
      ctx.fillStyle='rgba(27,29,37,.26)';
      ctx.fillRect(wrap+10,y+112,108,2);
      ctx.fillStyle='rgba(255,255,255,.43)';
      ctx.fillRect(wrap+10,y+114,108,1);
      if(style==='laminate') {
        ctx.strokeStyle='rgba(247,252,255,.37)';
        ctx.lineWidth=3;
        ctx.beginPath();ctx.moveTo(wrap+12,y+95);ctx.lineTo(wrap+48,y+28);
        ctx.lineTo(wrap+114,y+28);ctx.stroke();
      } else {
        ctx.fillStyle='rgba(37,41,45,.55)';
        ctx.fillRect(wrap+12,y+15,5,5);
        ctx.fillRect(wrap+112,y+15,5,5);
        const slots=style==='alloy'?5:style==='ceramic'?3:7;
        for(let i=0;i<slots;i++)ctx.fillRect(wrap+15+i*7,y+29,3,style==='ceramic'?37:11);
        if(style==='alloy') {
          ctx.strokeStyle='rgba(252,244,222,.5)';
          ctx.strokeRect(wrap+24,y+55,78,47);
        }
      }
    }
  }
  const wear=ctx.getImageData(0,0,size,size);
  for(let i=0;i<wear.data.length;i+=4){
    const grain=Math.floor(random()*16)-8;
    for(let channel=0;channel<3;channel++)wear.data[i+channel]+=grain;
  }
  ctx.putImageData(wear,0,0);
}

// Generate a tangent-space light response for recessed panels and service bays.
export function panelRelief(scene, source, name) {
  const {width,height}=source.getSize();
  const pixels=source.getContext().getImageData(0,0,width,height).data;
  const relief=finishTexture(scene,name,width,height);
  const ctx=relief.getContext(),out=ctx.createImageData(width,height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
    const i=(y*width+x)*4;
    const left=4*(y*width+(x+width-1)%width)+1,right=4*(y*width+(x+1)%width)+1;
    const up=4*(((y+height-1)%height)*width+x)+1,down=4*(((y+1)%height)*width+x)+1;
    const dx=(pixels[left]-pixels[right])*.0035,dy=(pixels[up]-pixels[down])*.0035;
    const k=127/Math.hypot(dx,dy,1);
    out.data[i]=128+dx*k;out.data[i+1]=128+dy*k;out.data[i+2]=128+k;out.data[i+3]=255;
  }
  ctx.putImageData(out,0,0);relief.update();
  return relief;
}

// Culture and industrial trims share tile data, with their own diffuse tints.
export function createStationFinishes(scene,material) {
  const tiles=new Map();
  return (name,color,style='plate')=>{
    if(!tiles.has(style)) {
      const tile=finishTexture(scene,style+' station tile',512,512);
      drawPanelTile(tile.getContext(),style);
      tile.update();
      const normal=panelRelief(scene,tile,style+' recessed seams');
      for(const texture of [tile,normal]) {texture.uScale=3;texture.vScale=3;}
      tiles.set(style,{diffuse:tile,normal});
    }
    const finish=material(name,color);
    finish.diffuseTexture=tiles.get(style).diffuse;
    finish.bumpTexture=tiles.get(style).normal;
    return finish;
  };
}

