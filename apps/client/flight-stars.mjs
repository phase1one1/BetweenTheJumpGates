// Generate a 40 km dome before flight-starfield.js applies the sky scale.
// A broad scatter leaves room for irregular concentrations without adding stars.
const count=1700,warm=[1,.87,.72],neutral=[.97,.98,1],cool=[.79,.9,1];
// The local populations share the same budget. More stars in the band or
// knots means more open space between them, rather than a brighter backdrop.
const standard={};
const regions=new Map([
  ['earth',{patchSize:38,width:1.25,warmChance:.11,coolChance:.49,blue:[.72,.83,1]}],
  ['centauri',{patchSize:70,width:.63,warmChance:.67,coolChance:.09,amber:[1,.74,.47]}],
  ['minbari',{band:true,patchSize:58,warmChance:.05,coolChance:.78,blue:[.59,.84,1],gain:.87}],
  ['shadow',{patchSize:38,width:.42,warmChance:.31,coolChance:.48,amber:[1,.52,.43],blue:[.72,.59,1],gain:.78,backgroundGain:.42}],
  ['vorlon',{band:true,patchSize:42,warmChance:.54,coolChance:.22,amber:[.89,1,.65]}],
  ['narn',{patchSize:54,width:1.2,warmChance:.53,coolChance:.14,amber:[1,.66,.51]}],
  ['drazi',{patchSize:52,width:.81,warmChance:.36,coolChance:.23,amber:[.93,1,.74]}],
  ['league',{patchSize:33,warmChance:.22,coolChance:.42,blue:[.68,.96,1]}],
  ['frontier',{patchSize:26,gain:.82}],
  ['haven',{patchSize:56,width:.65,coolChance:.57,blue:[.78,.73,1]}],
]);

function buffers(){
  const indices=new Uint16Array(count);
  for(let i=0;i<count;i++)indices[i]=i;
  return {positions:new Float32Array(count*3),colors:new Float32Array(count*4),indices};
}

export function flightStars(systemId='epsilon',culture,data=buffers()){
  const {positions,colors}=data;
  const profile=systemId==='epsilon'?standard:regions.get(culture)??standard;
  const {patchSize=45,width=1,warmChance=.18,coolChance=.32,amber=warm,blue=cool,gain=1,backgroundGain=1,band=false}=profile;
  const patchStart=count-12*patchSize;
  let seed=93871;
  // Preserve Epsilon exactly; neighbouring systems share a palette but no constellations.
  if(systemId!=='epsilon')for(const c of systemId)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const scatter=()=>random()+random()-1;
  const tilt=band ? (random()>.5?1:-1)*(.19+.27*random()) : 0;
  let x,y,z,spread;
  for(let i=0;i<count;i++){
    const clustered=i>=patchStart;
    if(clustered && band){
      // Scatter across an inclined great circle. The thickness breaks up along its length.
      const angle=random()*Math.PI*2;
      x=Math.cos(angle);z=Math.sin(angle);
      y=tilt*x+.08*z+scatter()*(.12+.16*random());
      spread=0;
    }else if(!clustered||(i-patchStart)%patchSize===0){
      y=random()*2-1;
      let angle=random()*Math.PI*2;
      // Space narrow knots apart in longitude so they do not pile up behind one gate.
      if(clustered&&width<.7){
        const patch=(i-patchStart)/patchSize;
        angle=Math.PI/2+patch*2.4+.08*(angle-Math.PI);
        if(patch%2===0)y*=.37;
      }
      const r=Math.sqrt(1-y*y);
      x=Math.cos(angle)*r;z=Math.sin(angle)*r;
      spread=clustered ? width*(.32+random()*.31) : 0;
    }
    const dx=spread?x+scatter()*spread:x,dy=spread?y+scatter()*spread:y,dz=spread?z+scatter()*spread:z;
    const scale=40000/Math.hypot(dx,dy,dz);
    positions[i*3]=dx*scale;positions[i*3+1]=dy*scale;positions[i*3+2]=dz*scale;
    const light=random(),tint=random(),offset=i*4;
    const brightness=(.32+.68*light*light)*gain*(clustered ? 1 : backgroundGain);
    const rgb=tint<warmChance ? amber : tint<1-coolChance ? neutral : blue;
    for(let c=0;c<3;c++)colors[offset+c]=brightness*rgb[c];
    // The fourth component carries sprite diameter in pixels, not opacity.
    const size=light*gain;
    colors[offset+3]=size<.54?3:size<.88?4:size<.97?5:9;
  }
  return data;
}
