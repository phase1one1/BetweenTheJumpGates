// The noise of a breaking planet, baked once into a small block that repeats on every side, so that the shaders fetch it instead of working it out for every
// pixel: one fetch gives three clouds of four octaves (red, green, alpha) and one smooth noise (blue). grainSteps bakes it a slice at a time, ahead of
// the strike. On WebGL 1, which has no such blocks, the shaders work the same noise out themselves.
import {RawTexture3D} from '@babylonjs/core/Materials/Textures/rawTexture3D.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {seeded} from './body-strike-layout.js';

export const SIZE=64,CELLS=8; // texels along a side; cells of the coarsest octave
const OCTAVES=[[1,.5],[2,.28],[4,.15],[8,.07]];

/** Bakes the block in steps: SIZE x SIZE x SIZE texels of four bytes. */
export function* bakeGrain(){
  const random=seeded(50231),data=new Uint8Array(SIZE**3*4),sum=new Float32Array(SIZE*SIZE*4),lattices=[];
  for(const [channel,octaves] of [[0,OCTAVES],[1,OCTAVES],[2,[[1,1]]],[3,OCTAVES]])for(const [times,share] of octaves){
    const n=CELLS*times,values=new Float32Array(n**3);for(let i=0;i<values.length;i++){values[i]=random();if(i%32768===32767)yield;}
    const at=Array.from({length:SIZE},(_,i)=>{const x=(i+.5)/SIZE*n,low=Math.floor(x),f=x-low;return [low%n,(low+1)%n,f*f*(3-2*f)];});
    lattices.push({channel,share,n,values,at,plane:new Float32Array(n*n),row:new Float32Array(n)});
  }
  yield;
  for(let z=0;z<SIZE;z++){
    sum.fill(0);
    for(const {channel,share,n,values,at,plane,row} of lattices){
      const [z0,z1,fz]=at[z];
      for(let i=0;i<n*n;i++){const a=values[z0*n*n+i];plane[i]=a+(values[z1*n*n+i]-a)*fz;}
      for(let y=0;y<SIZE;y++){
        const [y0,y1,fy]=at[y];
        for(let i=0;i<n;i++){const a=plane[y0*n+i];row[i]=a+(plane[y1*n+i]-a)*fy;}
        for(let x=0;x<SIZE;x++){const [x0,x1,fx]=at[x],a=row[x0];sum[(y*SIZE+x)*4+channel]+=share*(a+(row[x1]-a)*fx);}
      }
    }
    for(let i=0;i<sum.length;i++)data[z*SIZE*SIZE*4+i]=Math.round(255*sum[i]);
    if(z%2===1)yield;
  }
  return data;
}
/** The block as a texture, or null where the shaders must do without. */
export function* grainSteps(scene){
  if(!(scene.getEngine().webGLVersion>1))return null;
  const data=yield* bakeGrain(),texture=new RawTexture3D(data,SIZE,SIZE,SIZE,Constants.TEXTUREFORMAT_RGBA,scene,true,false,Constants.TEXTURE_LINEAR_LINEAR_MIPNEAREST); // one level at a time: in noise the step between them does not show, and it halves the work
  texture.name='strike grain';texture.wrapU=texture.wrapV=texture.wrapR=Constants.TEXTURE_WRAP_ADDRESSMODE;return texture;
}
/**
 * For the fragment shaders. grains(p): the noise at p. grains(p,f,coarse): at p*f, where `coarse` is coarseness(p), taken once for each pixel; it may stand
 * inside a branch. NOISE (shatter-shaders.js) goes before it.
 */
export const grainCode=baked=>baked?`
  precision highp sampler3D;
  uniform sampler3D grain;
  float coarseness(vec3 p){vec3 a=dFdx(p),b=dFdy(p);return .5*log2(max(max(dot(a,a),dot(b,b)),1e-14))+${Math.log2(SIZE/CELLS).toFixed(1)};}
  vec4 grains(vec3 p){return texture(grain,p*${1/CELLS});}
  vec4 grains(vec3 p,float f,float coarse){return textureLod(grain,p*(f*${1/CELLS}),coarse+log2(f));}`:`
  float coarseness(vec3 p){return -9.;}
  vec4 grains(vec3 p){return vec4(fbm(p),fbm(p+17.3),noise(p),fbm(p+41.7));}
  vec4 grains(vec3 p,float f,float coarse){return grains(p*f);}`;
