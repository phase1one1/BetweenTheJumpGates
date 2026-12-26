import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {skyWarp} from './ancient-optics.mjs';
import {bindDriveWarp,driveWarp,driveWarpUniforms} from './propulsion-refraction.js';

// Share camera anchoring, transparent draw order and the two optical effects.
// The empty polar regions cost no fragments.
export function createSkyBelt(B,scene,stars,{name,texture,direction,fragment,colors=[],alphaIndex=-2}){
  const belt=new B.Mesh(name,scene);
  belt.parent=stars;
  belt.isPickable=false;
  belt.layerMask=stars.layerMask;
  belt.alphaIndex=alphaIndex;
  const cols=72,rows=12,radius=47000;
  const positions=new Float32Array((cols+1)*(rows+1)*3),uvs=[],indices=[];
  function fillPositions(){
    let offset=0;
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const [x,y,z]=direction(i/cols,j/rows);
      positions[offset++]=radius*x;
      positions[offset++]=radius*y;
      positions[offset++]=radius*z;
    }
  }
  fillPositions();
  for(let j=0;j<=rows;j++){
    for(let i=0;i<=cols;i++){
      uvs.push(i/cols,j/rows);
      const a=j*(cols+1)+i,b=a+cols+1;
      if(i<cols&&j<rows)indices.push(a,b,a+1,b,b+1,a+1);
    }
  }
  Object.assign(new B.VertexData(),{positions,uvs,indices}).applyToMesh(belt,true);
  function buildMaterial(warp){
    const label=warp?'refracted '+name:name;
    const uniforms=['worldViewProjection',...colors];
    if(warp)uniforms.push('cloakLens','cloakPulse',...driveWarpUniforms);
    const material=new ShaderMaterial(label,scene,{
    vertexSource:`precision highp float;
      attribute vec3 position;
      attribute vec2 uv;
      uniform mat4 worldViewProjection;
      varying vec2 coord;
      ${warp?'varying vec4 clip;':''}
      void main(){
        gl_Position=worldViewProjection*vec4(position,1.);
        ${warp?'clip=gl_Position;':''}
        coord=uv;
      }`,
    fragmentSource:`precision highp float;
      uniform sampler2D sky;
      ${colors.length?'uniform vec3 '+colors.join(',')+';':''}
      varying vec2 coord;
      ${warp?`varying vec4 clip;${skyWarp}${driveWarp}`:''}
      void main(){
        vec2 sampleAt=coord;
        ${warp?`vec2 screen=clip.xy/clip.w,shift=cloakOffset(screen)+driveOffset(screen);
        sampleAt-=dFdx(coord)*(shift.x/max(.000001,dFdx(screen.x)))+
                  dFdy(coord)*(shift.y/max(.000001,dFdy(screen.y)));`:''}
        ${fragment}
      }`
    },{attributes:['position','uv'],uniforms,samplers:['sky'],needAlphaBlending:true},false); // each material keeps its own program: one stored on the mesh is thrown away at every swap, and the sky blanks
    material.backFaceCulling=false;
    material.disableDepthWrite=true;
    material.alphaMode=Constants.ALPHA_ADD;
    material.setTexture('sky',texture);
    return material;
  }
  const plain=buildMaterial(false),warped=buildMaterial(true);
  bindDriveWarp(warped,null);
  // Compiled ahead of the first swap. The program is only requested once the image is in.
  const warm=()=>warped.isReady(belt);
  if(!warm())texture.onLoadObservable?.addOnce(warm);
  belt.material=plain;
  belt.onDisposeObservable.addOnce(()=>{
    plain.dispose();
    warped.dispose();
    texture.dispose();
  });
  let lensActive=false,driveActive=false;
  const refreshMaterial=()=>{
    belt.material=(lensActive||driveActive) && !warped.getEffect()?.getCompilationError()?warped:plain;
  };
  return {
    belt,plain,warped,
    refreshGeometry(){
      fillPositions();
      belt.updateVerticesData('position',positions,true);
    },
    setEnabled:on=>belt.setEnabled(on),
    setCloakLens(lens,pulse){
      lensActive=!!pulse.x;
      warped.setVector4('cloakLens',lens).setVector2('cloakPulse',pulse);
      refreshMaterial();
    },
    setDriveRefraction(frame){
      driveActive=!!frame;
      bindDriveWarp(warped,frame);
      refreshMaterial();
    },
  };
}
