import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Vector2,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {flightStars} from './flight-stars.mjs';
import {FLIGHT_SKY_SCALE} from './flight-sky-depth.mjs';
import {createGalacticSky} from './galactic-sky.js';
import {createNebula} from './nebula.js';
import {skyWarp} from './ancient-optics.mjs';
import {bindDriveWarp,driveWarp,driveWarpUniforms} from './propulsion-refraction.js';

const vertexSource=warp=>`
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 worldViewProjection;
varying vec4 star;
${warp?skyWarp+driveWarp:''}
void main(){
  gl_Position=worldViewProjection*vec4(position,1.0);
  ${warp?`if(gl_Position.w>0.){
    vec2 screen=gl_Position.xy/gl_Position.w;
    gl_Position.xy+=(cloakOffset(screen)+driveOffset(screen))*gl_Position.w;
  }`:''}
  gl_PointSize=color.w;
  star=color;
}`;

const fragmentSource=`
precision highp float;
varying vec4 star;
void main(){
  vec2 pixel=(gl_PointCoord-0.5)*star.w;
  float distance2=dot(pixel,pixel);
  float diameter=min(star.w,5.0);
  float core=exp2(-distance2*16.0/(diameter*diameter));
  if(star.w>5.0)core+=0.18*exp2(-0.22*distance2);
  gl_FragColor=vec4(star.rgb*core,1.0);
}`;

// One point mesh, including the bright stars' soft edges. The flight
// scene centres it on the camera and owns both mesh and material for its lifetime.
export function createFlightStarfield(B,scene){
  const stars=new B.Mesh('stars',scene);
  stars.scaling.setAll(FLIGHT_SKY_SCALE); // The child nebula inherits the same scale.
  stars.alphaIndex=-1; // Draw ahead of translucent foreground effects.
  const data=flightStars();
  Object.assign(new B.VertexData(),data).applyToMesh(stars,true);
  let active='epsilon',clouds,region;
  const belts=[];
  stars.setDetail=high=>{
    if(high && !clouds){
      clouds=createNebula(B,scene,stars);
      clouds.setSystem(active,region);
      belts.push(clouds,createGalacticSky(B,scene,stars));
      for(const belt of belts){
        if(lensActive)belt.setCloakLens(lens,pulse);
        if(driveFrame)belt.setDriveRefraction(driveFrame);
      }
    }
    for(const belt of belts)belt.setEnabled(high);
  };
  stars.setSystem=(systemId,culture)=>{
    region=culture;
    clouds?.setSystem(systemId,culture);
    if(systemId===active)return;
    flightStars(systemId,culture,data);
    stars.updateVerticesData('position',data.positions,true);
    stars.updateVerticesData('color',data.colors);
    active=systemId;
  };
  function buildMaterial(warp){
    const name=warp?'refracted starlight':'starlight';
    const uniforms=warp?['worldViewProjection','cloakLens','cloakPulse',...driveWarpUniforms]:['worldViewProjection'];
    const material=new ShaderMaterial(name,scene,{vertexSource:vertexSource(warp),fragmentSource},{
      attributes:['position','color'],uniforms,needAlphaBlending:true,
    },false); // each material keeps its own program, or the stars blank for a frame at every swap
    material.pointsCloud=true;
    material.alphaMode=Constants.ALPHA_ADD;
    material.disableDepthWrite=true;
    return material;
  }
  const plain=buildMaterial(false),warped=buildMaterial(true);
  let lensActive=false,driveFrame;
  const lens=new Vector4(0,0,1,1),pulse=new Vector2();
  warped.setVector4('cloakLens',lens).setVector2('cloakPulse',pulse);
  bindDriveWarp(warped,null);
  // Compiled ahead of the first swap.
  warped.isReady(stars);
  const refreshMaterial=()=>{
    stars.material=(lensActive||driveFrame) && !warped.getEffect()?.getCompilationError()?warped:plain;
  };
  stars.setCloakLens=(x,y,width,height,strength,time)=>{
    if(!strength&&!lensActive)return;
    lensActive=!!strength;
    lens.set(x,y,width,height);pulse.set(strength,time);
    refreshMaterial();
    for(const belt of belts)belt.setCloakLens(lens,pulse);
  };
  stars.setDriveRefraction=frame=>{
    if(!frame&&!driveFrame)return;
    driveFrame=frame;
    bindDriveWarp(warped,frame);
    refreshMaterial();
    for(const belt of belts)belt.setDriveRefraction(frame);
  };
  stars.material=plain;
  stars.isPickable=false;
  return stars;
}
