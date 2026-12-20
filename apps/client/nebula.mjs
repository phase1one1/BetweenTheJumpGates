// RGB stores diffuse gas, ionised edges and hot knots. Bake one
// strip for the entire flight session. Its ends wrap and the poles stay black.
export const WIDTH=1024,HEIGHT=256;

export function gasStrip(){
  let seed=813557;
  const noise=Float32Array.from({length:256*256},()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1);
  const clamp=x=>Math.max(0,Math.min(x,1));
  const smooth=x=>x*x*(3-2*x);
  function sample(x,y,width){
    const i=Math.floor(x),j=Math.floor(y),a=smooth(x-i),b=smooth(y-j);
    const left=i&(width-1),right=(i+1)&(width-1),top=(j&255)*256,bot=((j+1)&255)*256;
    return (1-b)*((1-a)*noise[top+left]+a*noise[top+right])+b*((1-a)*noise[bot+left]+a*noise[bot+right]);
  }
  const data=new Uint8Array(WIDTH*HEIGHT*4);
  for(let j=0;j<HEIGHT;j++){
    const v=(j+.5)/HEIGHT,y=v*4,fade=smooth(clamp(5*Math.min(v,1-v)));
    for(let i=0;i<WIDTH;i++){
      const x=(i+.5)*16/WIDTH;
      const curl=sample(x*2,y*2+47,32)+.36*sample(x*8,y*8,128);
      const u=x+.32*sample(x,y+16,16)+.07*curl;
      const h=y-2+.5*sample(x*.5,1,8)+.34*sample(x,y+32,16)+.12*curl;
      const fold=h+.27*sample(u*2,h*2+21,32)+.13*sample(u*4,h*5+7,64);
      const dust=sample(u*4,fold*6,64)+.45*sample(u*8,fold*12,128)+.25*sample(x*16,h*24,256);
      const cloud=sample(u,h+37,16);
      const veil=clamp(.66+.34*sample(x*.5,y+80,8)+.29*cloud+.18*dust);
      // Broad, intermittently clear bands cut along the belt. Whole noise
      // periods around the longitude keep both bands continuous at the seam.
      const drift=.26*sample(x*.5,110,8)+.11*sample(x,124,16);
      const upperGap=1-smooth(clamp(Math.abs(h-.26-drift)/.26));
      const lowerGap=1-smooth(clamp(Math.abs(h+.42+.8*drift)/.30));
      const exposure=clamp(.45+.8*sample(x*.5,118,8)+.35*sample(x,109,16));
      const gap=Math.max(upperGap*exposure,lowerGap*clamp(.78-exposure));
      const glow=fade*veil*veil*(1-.89*gap)/(1+fold*fold*2.1);
      // Secondary turbulence breaks the midplane into irregular filaments.
      // Dense pockets glow where multiple sheets of gas overlap.
      const edge=fold+.23*dust+.23*curl;
      const ridge=1/(1+290*(edge-.13)**2);
      const wisp=1/(1+130*(dust+.5*h-.35)**2);
      const lane=clamp(.46+.4*curl-.27*cloud)/(1+160*edge*edge);
      const core=clamp(.1+.6*cloud+.45*dust-.25*curl),hot=core*core;
      const k=(j*WIDTH+i)*4;
      data[k]=255*.85*glow*(1-lane)+.5;
      data[k+1]=255*clamp(glow*(.72*ridge+.51*wisp+.37*core))+.5;
      data[k+2]=255*glow*hot*hot+.5;
      data[k+3]=255*clamp(.5+.31*dust+.19*curl)+.5;
    }
  }
  return data;
}

const colours=new Map([
  ['neutral',['#282266','#ec5349']],['frontier',['#182c4e','#be8ae2']],
  ['earth',['#113967','#4bc9dc']],['centauri',['#542251','#ce8641']],
  ['minbari',['#144480','#54bdbb']],['narn',['#602534','#c3774b']],
  ['shadow',['#331f46','#a43b44']],['vorlon',['#204545','#bdaf55']],
  ['drazi',['#34254c','#74a98e']],['league',['#18365c','#69b9a9']],
  ['haven',['#383171','#ab80a9']],
]);

export function nebulaLook(id,culture){
  let seed=2166136261;
  for(const c of id)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
  // Mix the system seed so height does not track the existing heading.
  const heightRoll=(Math.imul(seed^(seed>>>16),0x85ebca6b)>>>0)/4294967296;
  let heightDegrees=45+10*(heightRoll-.125)/.75;
  if(heightRoll<.125)heightDegrees=35+10*heightRoll/.125;
  if(heightRoll>=.875)heightDegrees=55+7*(heightRoll-.875)/.125;
  const [cloud,edge]=colours.get(culture)??['#202d64','#987498'];
  return {cloud,edge,height:heightDegrees*Math.PI/180,heading:seed/4294967296*Math.PI*2,
    tilt:((seed&1)?1:-1)*(.16+.26*((seed>>>1)&255)/255),
    pitch:((seed>>>9&255)/255-.5)*.35};
}
