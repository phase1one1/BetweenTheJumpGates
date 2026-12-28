import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {wrapOffset} from './space-dust-model.mjs';

// Banks of thin mist that stand still in hyperspace and wrap around the camera, so a ship that flies sees them come up and pass, and a ship
// that has stopped sees them hang there. One mesh and one draw call, like the space dust (space-dust.js): the shader places every bank.
export const MIST_BOX=3200;
export const mistCount=quality=>quality==='low'?10:quality==='medium'?20:30;

const vertexSource=`precision highp float;
  attribute vec3 position;  // the bank's seed in its box, 0..1
  attribute vec4 bank;      // corner x, corner y (-1, 1), size (m), turn
  uniform mat4 view;
  uniform mat4 projection;
  uniform vec3 offset;      // where the camera is, in box lengths
  uniform float box;
  varying vec2 uv;
  varying float fade;
  varying float tone;
  void main() {
    vec3 rel = (fract(position - offset + .5) - .5) * box;
    vec3 at = (view * vec4(rel, 0.)).xyz;
    float size = bank.z, far = length(rel) / (box * .5);
    float c = cos(bank.w), s = sin(bank.w);
    fade = (1. - smoothstep(.55, .98, far)) * smoothstep(size * .30, size * 1.5, at.z);
    tone = fract(bank.w * 7.13);
    uv = bank.xy * .5 + .5;
    vec2 corner = mat2(c, s, -s, c) * (bank.xy * vec2(1.5, .8)) * size;
    gl_Position = fade <= .002 ? vec4(2., 2., 2., 1.) : projection * vec4(at + vec3(corner, 0.), 1.);
  }`;
const fragmentSource=`precision mediump float;
  varying vec2 uv;
  varying float fade;
  varying float tone;
  uniform sampler2D puff;
  uniform float strength, flash;
  void main() {
    float body = texture2D(puff, uv).a;
    vec3 lit = mix(vec3(.050, .004, .007), vec3(.60, .085, .085), tone) + flash * vec3(.16, .06, .045);
    gl_FragColor = vec4(lit, body * fade * strength * mix(.62, .36, tone));
  }`;

/** A soft, torn puff of cloud: many small blots inside a round, on a clear ground. Shared by the mist and the storm cells. */
export function puffTexture(scene,name,seed=4177,size=256,rgb='255,255,255'){
  const texture=new DynamicTexture(name,{width:size,height:size},scene,true),ctx=texture.getContext();
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  ctx.clearRect(0,0,size,size);
  for(let i=0;i<190;i++){
    const angle=random()*Math.PI*2,out=Math.sqrt(random())*.33*size,r=size*(.035+.115*random())*(1-out/size);
    const x=size/2+Math.cos(angle)*out,y=size/2+Math.sin(angle)*out,g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba('+rgb+','+(.05+.10*random()).toFixed(3)+')');g.addColorStop(1,'rgba('+rgb+',0)');
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  texture.update();texture.hasAlpha=true;
  return texture;
}

export function createHyperspaceMist(scene,{quality='high'}={}){
  const mesh=new Mesh('hyper mist',scene),puff=puffTexture(scene,'hyper mist puff'),offset=new Vector3();
  const material=new ShaderMaterial('hyper mist',scene,{vertexSource,fragmentSource},{
    attributes:['position','bank'],uniforms:['view','projection','offset','box','strength','flash'],samplers:['puff'],needAlphaBlending:true});
  material.alphaMode=Constants.ALPHA_COMBINE;material.disableDepthWrite=true;material.backFaceCulling=false;
  material.setTexture('puff',puff).setFloat('box',MIST_BOX).setFloat('strength',1).setFloat('flash',0).setVector3('offset',offset);
  mesh.material=material;mesh.doNotSyncBoundingInfo=true;
  let built;
  function build(count){
    if(count===built)return;
    built=count;
    let state=9091;
    const random=()=>(state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
    const positions=[],banks=[],indices=[];
    for(let i=0;i<count;i++){
      const seed=[random(),random(),random()],size=190+330*random(),turn=random()*Math.PI*2;
      for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){positions.push(...seed);banks.push(x,y,size,turn);}
      indices.push(...[0,1,2,0,2,3].map(n=>i*4+n));
    }
    const data=new VertexData();data.positions=positions;data.indices=indices;data.applyToMesh(mesh);
    mesh.setVerticesData('bank',banks,false,4);
  }
  build(mistCount(quality));
  mesh.onDisposeObservable.add(()=>puff.dispose());
  return {
    mesh,setQuality:next=>build(mistCount(next)),
    // at: the camera in lane metres (the ship is drawn at lane z 0, so the caller adds where it is along the beam).
    frame(at,{strength=1,flash=0}={}){
      offset.set(wrapOffset(at.x,MIST_BOX)/MIST_BOX,wrapOffset(at.y,MIST_BOX)/MIST_BOX,wrapOffset(at.z,MIST_BOX)/MIST_BOX);
      material.setVector3('offset',offset).setFloat('strength',strength).setFloat('flash',flash);
    },
  };
}
