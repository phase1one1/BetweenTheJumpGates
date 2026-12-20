import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {cloakStrength} from './ancient-optics.mjs';

const width=1480,height=560;

// The sky's own shaders supply the refraction. This one depth-tested plane
// adds the irregular crest around the apparent hull and costs one draw.
export function createCloakView(B,scene,stars){
  let rim,mat;
  const origin=new B.Vector3(),inView=new B.Vector3();
  function build(){
    mat=new ShaderMaterial('cloaked silhouette',scene,{
      vertexSource:`precision highp float;
        attribute vec3 position;
        attribute vec2 uv;
        uniform mat4 worldViewProjection;
        varying vec2 coord;
        void main(){gl_Position=worldViewProjection*vec4(position,1.);coord=uv*2.-1.;}`,
      fragmentSource:`precision highp float;
        uniform float strength,phase;
        varying vec2 coord;
        void main(){
          float angle=atan(coord.y,coord.x);
          float ridge=.79+.07*sin(3.*angle+.6)+.035*sin(7.*angle+.9*phase);
          float ripple=length(coord)-ridge;
          float edge=exp(-abs(ripple)*39.)*.31+exp(-abs(ripple)*12.)*.08;
          float sparks=.42+.58*pow(.5+.5*sin(10.*angle+phase*4.),2.);
          gl_FragColor=vec4(vec3(.39,.63,.72),edge*sparks*strength);
        }`,
    },{attributes:['position','uv'],uniforms:['worldViewProjection','strength','phase'],needAlphaBlending:true},false);
    mat.alphaMode=Constants.ALPHA_ADD;
    mat.disableDepthWrite=true;
    mat.backFaceCulling=false;
    rim=B.MeshBuilder.CreatePlane('cloaked silhouette',{size:2},scene);
    rim.material=mat;
    rim.isPickable=false;
    rim.billboardMode=B.Mesh.BILLBOARDMODE_ALL;
    rim.scaling.set(width,height,1);
    rim.setEnabled(false);
    mat.isReady(rim);
  }
  const hide=()=>{
    stars.setCloakLens(0,0,1,1,0,0);
    rim?.setEnabled(false);
  };
  build();
  return {
    active:()=>rim.isEnabled(),
    frame(rows,camera,seconds,reduced){
      const row=(rows??[]).find(row=>cloakStrength(row)>0);
      if(!row){hide();return;}
      origin.set(...row.from);
      B.Vector3.TransformCoordinatesToRef(origin,camera.getViewMatrix(),inView);
      if(inView.z<=camera.minZ+width||inView.z>camera.maxZ){hide();return;}
      const projection=camera.getProjectionMatrix().m;
      const x=inView.x*projection[0]/inView.z,y=inView.y*projection[5]/inView.z;
      const rx=width*projection[0]/inView.z,ry=height*projection[5]/inView.z;
      if(Math.abs(x)>1+rx||Math.abs(y)>1+ry){hide();return;}
      const strength=cloakStrength(row),phase=reduced?0:seconds%80;
      stars.setCloakLens(x,y,rx,ry,strength,phase);
      rim.position.copyFrom(origin);
      rim.setEnabled(true);
      mat.setFloat('strength',strength).setFloat('phase',phase);
    },
    dispose(){hide();rim?.dispose();mat?.dispose();},
  };
}
