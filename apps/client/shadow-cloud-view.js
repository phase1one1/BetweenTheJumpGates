import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';

function smokeTexture(scene){
  const size=128,side=16;
  let seed=2261;
  const grid=Float32Array.from({length:side*side},()=>
    (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const values=new Uint8Array(size*size*4);
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j;
    const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    const at=(i,j)=>grid[(j&(side-1))*side+(i&(side-1))];
    return (1-v)*((1-u)*at(i,j)+u*at(i+1,j))+v*((1-u)*at(i,j+1)+u*at(i+1,j+1));
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x*side/size,v=y*side/size,k=(y*size+x)*4;
    const curl=noise(u*2+7,v*2)-.5;
    values[k]=255*(.68*noise(u+curl,v+curl)+.22*noise(2*u+1,2*v+11)+.1*noise(4*u,4*v));
    values[k+1]=255*noise(3*u+7,3*v+3);
    values[k+3]=255;
  }
  const texture=RawTexture.CreateRGBATexture(values,size,size,scene,true,false,Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
  texture.wrapU=texture.wrapV=Constants.TEXTURE_WRAP_ADDRESSMODE;
  return texture;
}

// A porous front shell, depth-tested against the scene. It replaces layers
// of large smoke sprites with a single alpha draw per visible planet-killer.
export function createShadowCloudView(B,scene,modelFor){
  const shells=new Map();
  let mat,texture;
  function build(){
    texture=smokeTexture(scene);
    mat=new ShaderMaterial('Death Cloud smoke',scene,{
      vertexSource:`precision highp float;
        attribute vec3 position,normal;
        uniform mat4 worldView,worldViewProjection;
        varying vec3 local,normalView,pointView;
        void main(){
          gl_Position=worldViewProjection*vec4(position,1.);
          local=normalize(position);
          normalView=mat3(worldView)*normal;
          pointView=(worldView*vec4(position,1.)).xyz;
        }`,
      fragmentSource:`precision highp float;
        uniform sampler2D smoke;
        uniform float drift;
        varying vec3 local,normalView,pointView;
        void main(){
          vec3 p=normalize(local);
          vec2 swirl=vec2(sin(drift),cos(drift))*.024;
          vec2 a=texture2D(smoke,p.xy*.30+p.z*.19+swirl).rg;
          vec2 b=texture2D(smoke,p.zy*.36-p.x*.13-swirl).rg;
          float facing=abs(dot(normalize(normalView),normalize(pointView)));
          float cloud=.6*a.r+.4*b.r;
          float holes=smoothstep(.31,.64,cloud);
          float alpha=holes*smoothstep(.02,.34,facing)*(.86-.39*facing);
          float ridges=pow(max(0.,1.-abs(a.r-b.r)*8.),3.);
          float glow=ridges*smoothstep(.47,.74,a.g*b.g+.2*cloud);
          vec3 dark=vec3(.024,.017,.036)+vec3(.083,.061,.104)*cloud;
          vec3 light=mix(vec3(.18,.092,.22),vec3(.21,.097,.058),b.g);
          gl_FragColor=vec4(dark+light*glow*.55,alpha);
        }`,
    },{attributes:['position','normal'],uniforms:['worldView','worldViewProjection','drift'],samplers:['smoke'],needAlphaBlending:true});
    mat.setTexture('smoke',texture);
    mat.disableDepthWrite=true;
  }
  return {
    sync(traffic){
      const live=new Set();
      for(const row of traffic??[]){
        if(row.hullId!=='shadow-planet-killer'||live.size>=2)continue;
        const root=modelFor(row.id);
        if(!root)continue;
        live.add(row.id);
        const known=shells.get(row.id);
        if(known?.parent===root)continue;
        known?.dispose();
        if(!mat)build();
        const shell=B.MeshBuilder.CreateSphere('Death Cloud shell',{diameter:3300,segments:24},scene);
        shell.material=mat;shell.parent=root;shell.isPickable=false;
        shells.set(row.id,shell);
      }
      for(const [id,shell] of shells)if(!live.has(id)){shell.dispose();shells.delete(id);}
    },
    active:()=>shells.size>0,
    frame(seconds,reduced){if(shells.size)mat.setFloat('drift',reduced?0:seconds*.22);},
    dispose(){for(const shell of shells.values())shell.dispose();shells.clear();mat?.dispose();texture?.dispose();},
  };
}
