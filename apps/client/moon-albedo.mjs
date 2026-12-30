import {stepped} from './steps.mjs';

// Paint once into the moon's existing greyscale orbital map. Mark the darker
// basin and brighter ejecta, leaving the direction of the light to the scene.
export const paintMoon=stepped(function*(ctx,random){
  const {width,height}=ctx.canvas;
  const basin=ctx.createRadialGradient(0,0,0,0,0,1);
  basin.addColorStop(0,'rgba(14,15,18,.52)');
  basin.addColorStop(.56,'rgba(22,23,26,.32)');
  basin.addColorStop(1,'rgba(22,23,26,0)');
  const crater=ctx.createRadialGradient(0,0,0,0,0,1);
  crater.addColorStop(0,'rgba(40,40,42,.19)');
  crater.addColorStop(.48,'rgba(18,18,20,.50)');
  crater.addColorStop(.64,'rgba(214,214,215,.34)');
  crater.addColorStop(.78,'rgba(192,192,195,.07)');
  crater.addColorStop(1,'rgba(192,192,195,0)');
  for(let i=0;i<112;i++){
    if(i<8||i%16===0)yield;
    const large=i<8,latitude=Math.asin(random()*1.8-.9);
    const x=random()*width,y=height*(.5+latitude/Math.PI);
    const ry=height*(large ? .06+.065*random() : .005+.047*random()**4);
    // Correct the stretch of the longitude map, and repeat marks crossing its seam.
    const rx=ry/Math.cos(latitude)*(large ? .85+.8*random() : 1);
    const opacity=.58+.42*random();
    function stamp(cx){
      ctx.save();
      ctx.translate(cx,y);ctx.scale(rx,ry);
      ctx.fillStyle=large?basin:crater;ctx.globalAlpha=opacity;
      ctx.fillRect(-1,-1,2,2);
      ctx.restore();
    }
    stamp(x);
    if(x<rx)stamp(x+width);
    if(x+rx>width)stamp(x-width);
  }
});
