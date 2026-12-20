import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';

// The same mipmapped gas feeds the broad upwelling, travelling filaments
// and ragged cooled skin. All three move on the event clock.
const vertexSource=`
  precision highp float;
  attribute vec3 position;
  attribute vec2 uv;
  uniform mat4 worldViewProjection;
  varying vec2 vUV;
  void main(){
    gl_Position=worldViewProjection*vec4(position,1.);
    vUV=uv;
  }
`;
const fragmentSource=`
  precision highp float;
  varying vec2 vUV;
  uniform sampler2D flame;
  uniform vec4 motion;
  void main(){
    vec2 p=vUV-.5;
    float radius=length(p);
    // Four gas flows from the same tile. Vary convection, lobe size and
    // shear without changing the lifetime or sampling extra textures.
    float style=motion.w;
    float phase=motion.x*(2.5+.65*style)+motion.y+style*1.73;
    float heat=clamp(motion.z,0.,1.);
    vec2 drift=vec2(cos(phase),sin(phase));
    vec2 broad=texture2D(flame,.5+p*.38+.125*drift).rg-vec2(.82,.40);
    float roll=sin(radius*(9.+4.*style)-phase*2.+broad.y*(2.+style));
    vec2 q=p*(1.+.12*roll)+(.08+.024*style)*broad;
    q+=vec2(-p.y,p.x)*((style-1.5)*.18*roll);
    vec4 gas=texture2D(flame,clamp(.5+q,.002,.998));
    vec3 skin=texture2D(flame,.5+vec2(-p.y,p.x)*.48-.09*drift+.04*broad).rgb;
    float folds=dot(skin,vec3(.28,.55,.17));
    float shape=gas.a*(1.-smoothstep(.34,.49,radius+.085*(.5-folds)));
    float heatFront=smoothstep(.20,.78,gas.g*.72+folds*.46+.26*heat-.15);
    vec3 shell=mix(vec3(.085,.041,.043),gas.rgb,heatFront*.72+.27*heat);
    vec3 hot=vec3(1.,.49,.115)*gas.r+vec3(.11,.53,.91)*gas.g;
    vec3 colour=mix(shell,hot,heatFront*smoothstep(.02,.72,heat));
    colour+=vec3(.27,.32,.42)*smoothstep(.71,.98,heatFront*heat);
    float holes=smoothstep(.07,.35,gas.g*.5+folds*.8+heat*.32);
    gl_FragColor=vec4(colour,shape*holes*heat);
  }
`;

export function createFlameMaterial(scene,texture){
  const material=new ShaderMaterial('impact incandescent gases',scene,{vertexSource,fragmentSource},{
    attributes:['position','uv'],uniforms:['worldViewProjection','motion'],samplers:['flame'],needAlphaBlending:true,
  });
  material.setTexture('flame',texture);
  material.alphaMode=Constants.ALPHA_COMBINE;
  material.disableDepthWrite=true;
  material.backFaceCulling=false;
  // A breakup or impact owns the event clock, including its child sections.
  // Successive planes share this material but have independent phases and fades.
  material.onBindObservable.add(mesh=>{
    let event=mesh.parent;
    while(event && event.metadata?.flameAge===undefined)event=event.parent;
    material.getEffect().setFloat4('motion',event?.metadata.flameAge??0,mesh.rotation.z,mesh.visibility,event?.metadata.flameStyle??0);
  });
  return material;
}
