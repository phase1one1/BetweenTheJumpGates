import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';

const art=import.meta.glob('./fleet-materials/*.jpg',{eager:true,query:'?url',import:'default'});

const palettes={
  earth:['#626c77','#99a0a5','#3a424c','#c9a063'],
  narn:['#6e332e','#ad5741','#282827','#eee4c9'],
  centauri:['#593960','#805b84','#372a43','#c0a174'],
  minbari:['#385d80','#7495aa','#25415a','#b5ccd2'],
  cargo:['#9b7654','#d6b481','#394858','#d7a049'],
  jackal:['#596a69','#929e91','#303d46','#d18b4e'],
  shadow:['#262130','#494057','#151720','#725063'],
};
const caches=new WeakMap();
function cache(scene) {
  if(!caches.has(scene)) caches.set(scene,new Map());
  return caches.get(scene);
}

// A periodic, branching vein pattern gives the Shadow skin a different finish
// from shipyard plating. All its sections reuse one small mipmapped texture.
function shadowSkin(scene) {
  // Not 'shadow membrane': fleetMaterial caches the membrane material under that key in the same map.
  const entries=cache(scene),key='shadow skin texture';
  if(entries.has(key))return entries.get(key);
  const size=256,texture=new DynamicTexture(key,size,scene,true);
  const ctx=texture.getContext(),pixels=ctx.createImageData(size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x*2*Math.PI/size,v=y*2*Math.PI/size;
    const warp=1.4*Math.sin(u+2*v)+.71*Math.sin(4*u-v);
    const rib=Math.abs(Math.sin(4*u+2*v+warp));
    const branch=Math.abs(Math.sin(8*v-2*u+2.2*Math.sin(3*u+v)+warp));
    const veins=Math.exp(-12*rib)+.55*Math.exp(-13*branch);
    const tone=138+27*Math.sin(u-v+warp)+40*veins+9*Math.sin(15*u+11*v+warp);
    const i=4*(x+y*size);
    pixels.data[i]=tone+8*veins;pixels.data[i+1]=tone-6*veins;
    pixels.data[i+2]=tone+15*veins;pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);texture.update(false);
  texture.wrapU=texture.wrapV=Texture.WRAP_ADDRESSMODE;
  entries.set(key,texture);return texture;
}

// Tileable cell boundaries form the battlecrab's fine silver-black lace.
function battlecrabMembrane(scene){
  const size=256,cells=24,texture=new DynamicTexture('battlecrab reticulation',size,scene,true);
  const ctx=texture.getContext(),pixels=ctx.createImageData(size,size);
  let seed=831;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const sites=Array.from({length:cells*cells},()=>[random(),random()]);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x*cells/size+.26*Math.sin(y*6*Math.PI/size),v=y*cells/size+.22*Math.sin(x*8*Math.PI/size);
    const col=Math.floor(u),row=Math.floor(v);
    let first=Infinity,second=Infinity;
    for(let j=row-1;j<=row+1;j++)for(let i=col-1;i<=col+1;i++){
      const [sx,sy]=sites[((j+cells)%cells)*cells+(i+cells)%cells];
      const d=(i+sx-u)**2+(j+sy-v)**2;
      if(d<first){second=first;first=d;}else if(d<second)second=d;
    }
    const wall=Math.exp(-18*(second-first)),tone=21+random()*13+wall*52;
    const k=(y*size+x)*4;
    pixels.data.set([tone*.89,tone*.94,tone+5,255],k);
  }
  ctx.putImageData(pixels,0,0);texture.update(false);
  texture.wrapU=texture.wrapV=Texture.WRAP_ADDRESSMODE;return texture;
}

export function fleetPaint(scene,group) {
  const key='paint '+group, entries=cache(scene);
  if(entries.has(key))return entries.get(key);
  if(group==='drazi'){
    // Staggered olive armor panels with dark seams and a dull brass leading edge.
    const tile=new DynamicTexture(key,256,scene,true),ctx=tile.getContext();
    ctx.fillStyle='#35392c';ctx.fillRect(0,0,256,256);
    for(let row=-1;row<8;row++)for(let col=-1;col<5;col++){
      const x=64*col+(row%2)*32,y=32*row,light=(row*19+col*13+128)%25;
      ctx.fillStyle='rgb('+(95+light)+','+(99+light)+','+(60+light)+')';
      ctx.beginPath();ctx.moveTo(x+1,y+1);ctx.lineTo(x+63,y+1);ctx.lineTo(x+62,y+20);
      ctx.lineTo(x+51,y+30);ctx.lineTo(x+13,y+30);ctx.lineTo(x+2,y+20);ctx.closePath();ctx.fill();
      ctx.strokeStyle='#aba372';ctx.beginPath();ctx.moveTo(x+3,y+3);ctx.lineTo(x+60,y+3);ctx.stroke();
      ctx.fillStyle='#454839';ctx.fillRect(x+13,y+8,3,3);ctx.fillRect(x+46,y+8,3,3);
    }
    tile.update(false);tile.wrapU=tile.wrapV=Texture.WRAP_ADDRESSMODE;entries.set(key,tile);return tile;
  }
  const url=art['./fleet-materials/'+group+'.jpg'];
  if(!url)throw new Error('Missing fleet paint for '+group);
  const tile=new Texture(url,scene);
  tile.name=key; // Stable LOD paint key across hashed and inline asset URLs.
  tile.wrapU=tile.wrapV=Texture.MIRROR_ADDRESSMODE;
  tile.anisotropicFilteringLevel=Math.min(8,scene.getEngine().getCaps().maxAnisotropy || 1);
  entries.set(key,tile);
  return tile;
}

export function fleetMaterial(scene,group,role){
  const entries=cache(scene),key=group+' '+role;
  if(entries.has(key))return entries.get(key);
  const m=new StandardMaterial(key,scene), palette=palettes[group];
  m.diffuseColor=Color3.FromHexString(({armor:'#ffffff',trim:palette[3],structure:palette[2],machined:'#acada9',hatch:'#3d776f',ceramic:'#b5bec4',navy:'#274d91',coupling:'#864d3e',axle:'#596775',beacon:'#71ffe1',light:'#b1e5f3',glow:'#83bcf4',freightBlue:'#728f96',oxidized:'#bb643d',carapace:'#282834',chitin:'#453749',sensory:'#7a4657',membrane:'#ffffff',slicer:'#6b325e'})[role]);
  if(role==='freightBlue'||role==='oxidized')m.diffuseTexture=fleetPaint(scene,'ceramic');
  if(role==='armor'||(role==='structure'&&['jackal','cargo'].includes(group))){
    m.diffuseTexture=fleetPaint(scene,group);
    if(role==='structure')m.diffuseColor=Color3.FromHexString('#7e9096');
  }
  if(role==='ceramic'||role==='navy'){
    m.diffuseTexture=fleetPaint(scene,role==='ceramic'?'ceramic':'earth');
    m.emissiveColor=m.diffuseColor.scale(role==='ceramic'?.38:.13);
  }
  if(role==='machined')m.diffuseTexture=fleetPaint(scene,'ceramic');
  if(role==='armor' && group==='minbari'){
    m.diffuseColor=Color3.FromHexString('#9ac8ff');
    m.emissiveColor=Color3.FromHexString('#121d39');
  }
  m.specularColor=Color3.FromHexString('#343949');
  if(role==='membrane'){
    m.diffuseTexture=battlecrabMembrane(scene);
    m.specularTexture=m.diffuseTexture;m.specularColor=Color3.FromHexString('#454554');m.specularPower=28;
  }else if(role==='slicer'){
    m.emissiveColor=Color3.FromHexString('#bd74a9');
  }else if(group==='shadow'){
    m.diffuseTexture=shadowSkin(scene);
    m.specularTexture=m.diffuseTexture;
    m.specularColor=Color3.FromHexString('#766c82');m.specularPower=42;
    m.emissiveColor=m.diffuseColor.scale(role==='sensory'?.65:.18);
  }
  if(role==='beacon'){m.disableLighting=true;m.emissiveColor=m.diffuseColor;}
  if(role==='light'||role==='glow')m.emissiveColor=m.diffuseColor.scale(.8);
  m.backFaceCulling=false;
  entries.set(key,m);return m;
}
