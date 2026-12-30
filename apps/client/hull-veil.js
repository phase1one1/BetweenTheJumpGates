// Light laid over a very large hull: the star's rim round its outline while it covers the star, and a weapon's charge that runs from its stern
// along the hull to the bow and gathers there. The hull's own meshes are drawn once more with one shader over them, only while there is such light.
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {hullAxes} from './stellar-eclipse.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {compileSteps,sceneBuilds} from './build-queue.js';
import {transitPlane} from './transit-plane.mjs';
import {ditherNoise} from './dither.mjs';

const vertexSource=`precision highp float;
  attribute vec3 position;attribute vec3 normal;uniform mat4 world;uniform mat4 viewProjection;
  varying vec3 vWorld;varying vec3 vNormal;varying vec3 vAt;
  void main(){vec4 p=world*vec4(position,1.);vWorld=p.xyz;vAt=position;vNormal=normalize(mat3(world)*normal);gl_Position=viewProjection*p;}`;
const fragmentSource=`precision highp float;
  varying vec3 vWorld;varying vec3 vNormal;varying vec3 vAt;
  uniform vec3 eye,sun,star,middle,bow,right,up,half_;uniform vec4 cut;uniform vec2 ends;uniform float rim,flow,charge,time;
  float hash(vec3 p){p=fract(p*.3183099+.1)*17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1.,0.,0.)),f.x),mix(hash(i+vec3(0.,1.,0.)),hash(i+vec3(1.,1.,0.)),f.x),f.y),
      mix(mix(hash(i+vec3(0.,0.,1.)),hash(i+vec3(1.,0.,1.)),f.x),mix(hash(i+vec3(0.,1.,1.)),hash(i+vec3(1.)),f.x),f.y),f.z);}
  void main(){
    if(dot(vWorld,cut.xyz)+cut.w>0.)discard;
    vec3 look=normalize(vWorld-eye);float edge=1.-abs(dot(normalize(vNormal),look));
    // Against the star the hull is a dark shape. Light bends round its outer edge, most where the star is just behind; edges that lie inside the outline get little.
    float behind=smoothstep(.80,.998,dot(look,sun));
    vec3 from=vWorld-middle,at=vec3(dot(from,right),dot(from,up),dot(from,bow)-.5*(ends.x+ends.y))/half_;
    vec3 way=normalize(vec3(dot(look,right),dot(look,up),dot(look,bow))/half_);
    float outer=smoothstep(.55,.95,length(at-way*dot(at,way)));
    vec3 light=star*rim*(pow(edge,2.2)*(.25+1.5*behind)+pow(edge,7.)*2.2*behind)*mix(.05,1.,outer);
    float shade=.82*rim*smoothstep(.55,.95,dot(look,sun))*(1.-.6*pow(edge,3.)*outer);
    float s=clamp((dot(vWorld-middle,bow)-ends.x)/(ends.y-ends.x),0.,1.);
    if(charge>0.){
      vec3 bent=vAt+45.*vec3(noise(vAt*.011)-.5,noise(vAt*.011+3.)-.5,0.);
      float vein=min(abs(noise(bent*vec3(.0085,.0085,.0024))-.5),1.4*abs(noise(bent*vec3(.013,.013,.0037)+7.)-.5));
      float veins=1.-smoothstep(.006,.022+.05*noise(vAt*.009+11.),vein);
      float reached=1.-smoothstep(flow*1.12-.14,flow*1.12,s);
      float wave=pow(.5+.5*sin(6.2832*(s*3.2-time*.55)),5.);
      float front=exp(-pow((s-flow*1.06)*13.,2.))*step(.001,1.-flow);
      float gather=smoothstep(.35,1.,s)*charge;
      float lit=reached*(veins*(.3+.9*wave)+.10*edge*edge)*(.45+.9*charge)+front*(.35+.8*veins)+gather*gather*(.28+.8*pow(edge,2.));
      light+=mix(vec3(1.,.52,.16),vec3(1.,.90,.66),clamp(.35*wave+gather,0.,1.))*lit*min(1.,charge*4.);
    }
    gl_FragColor=vec4(light+${ditherNoise}/255.,shade);
  }`;

export function createHullVeil(scene){
  let material=null,root=null,veils=[],under=[],ends={x:0,y:1},half={x:1,y:1,z:1},sun=null;
  function drop(){for(const mesh of veils)mesh.dispose(true,false);veils=[];under=[];root=null;}
  // The model may still be on its way, or may have been swapped for a better one.
  const stale=()=>!veils.length||under.some(mesh=>mesh.isDisposed());
  function dress(next){
    drop();root=next;
    if(!material){
      material=new ShaderMaterial('light over a great hull',scene,{vertexSource,fragmentSource},{attributes:['position','normal'],
        uniforms:['world','viewProjection','eye','sun','star','middle','bow','right','up','half_','cut','ends','rim','flow','charge','time'],needAlphaBlending:true});
      material.alphaMode=Constants.ALPHA_PREMULTIPLIED;material.disableDepthWrite=true;material.zOffset=-2;
    }
    const focus=root.metadata?.weaponFocus;
    for(const mesh of root.getChildMeshes(false,part=>part.getTotalVertices()>0&&part!==focus)){
      // A copy drawn as an instance has no material of its own: its source is cloned into its place.
      const veil=(mesh.sourceMesh??mesh).clone('light over '+mesh.name,mesh.parent,true,false);
      if(!veil)continue;
      if(mesh.sourceMesh){
        veil.position.copyFrom(mesh.position);veil.scaling.copyFrom(mesh.scaling);veil.rotation.copyFrom(mesh.rotation);
        veil.rotationQuaternion=mesh.rotationQuaternion?.clone()??null;
      }
      under.push(mesh);veil.material=material;veil.isPickable=false;veil.setEnabled(false);veils.push(veil);
    }
    const boxes=shipBoxes({hullId:root.metadata?.hullId});
    ends={x:Math.min(...boxes.map(box=>box.z-box.hz)),y:Math.max(...boxes.map(box=>box.z+box.hz))};
    half={x:Math.max(...boxes.map(box=>Math.abs(box.x)+box.hx)),y:Math.max(...boxes.map(box=>Math.abs(box.y)+box.hy)),z:(ends.y-ends.x)/2};
  }
  return {
    /** Dress a hull ahead of need, its shader compiled. */
    prepare(next){
      if(!next||next.isDisposed()||next===root&&!stale())return;
      dress(next);
      if(veils.length)sceneBuilds(scene).add('light over a great hull',compileSteps(veils.slice(0,1)),{rank:3});
    },
    /** key: the star's light; rim: how much of the star the hull hides from the eye; charge, flow: shatter-plan.mjs. */
    frame(next,{eye,key,rim=0,charge=0,flow=0,seconds}){
      if(root&&root.isDisposed())drop();
      const wanted=!!next&&(rim>.01||charge>.001);
      if(!wanted){for(const veil of veils)veil.setEnabled(false);return;}
      if(next!==root||stale())dress(next);
      if(!veils.length)return;
      const {x:tilt,y:yaw,z:bank}=root.rotation,axes=hullAxes(yaw,-tilt,-bank);
      for(const veil of veils)veil.setEnabled(true);
      material.setVector3('eye',eye);material.setVector3('sun',sun=(sun??key.direction.clone()).copyFrom(key.direction).scaleInPlace(-1).normalize());material.setColor3('star',key.diffuse);material.setVector3('middle',root.position);
      for(const [i,name] of ['right','up','bow'].entries()){const [x,y,z]=axes[i];material.setVector3(name,{x,y,z});}
      material.setVector3('half_',half);
      const [a,b,c,d]=transitPlane(root);material.setVector4('cut',{x:a,y:b,z:c,w:d});material.setVector2('ends',ends);
      material.setFloat('rim',rim);material.setFloat('charge',charge);material.setFloat('flow',flow);material.setFloat('time',seconds);
    },
    stats:()=>({hull:root?.name??null,meshes:veils.length,shown:veils.filter(veil=>veil.isEnabled()).length}),
    dispose(){drop();material?.dispose();material=null;},
  };
}
