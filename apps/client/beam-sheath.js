import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';

// The existing cylindrical sheath follows the true start and end of the beam.
// Project its radius across the view so the outer gas feathers into space
// instead of outlining a solid tube. The narrow core remains a separate mesh.
const vertexSource=`
  precision highp float;
  attribute vec3 position,normal;
  uniform mat4 worldViewProjection,worldView;
  varying vec3 eye,axis,radial;
  varying vec2 along;
  void main(){
    gl_Position=worldViewProjection*vec4(position,1.);
    eye=-(worldView*vec4(position,1.)).xyz;
    axis=normalize(worldView[2].xyz);
    radial=mat3(worldView)*normal;
    along=vec2(position.z+.5,abs(normal.z));
  }
`;
const fragmentSource=`
  precision highp float;
  uniform vec3 tint;
  uniform vec3 flow;
  varying vec3 eye,axis,radial;
  varying vec2 along;
  void main(){
    if(along.y>.8)discard;
    vec3 side=cross(axis,eye);
    float x=dot(normalize(radial),side)*inversesqrt(max(.000001,dot(side,side)));
    float t=flow.x,z=along.x,r=abs(x);
    float veil=smoothstep(0.,.065,min(z,1.-z))*(1.-smoothstep(.76,1.,r));
    float halo=1.-smoothstep(.0,.94,r);
    vec3 energy;
    float absorption=0.;
    if(flow.y<-.5){
      // The cutter winds two asymmetric ribbons through a dark outer skin.
      // Their crossings flare, while the centre line stays on the bore.
      float twist=sin(23.*z-9.*t),ripple=sin(53.*z+13.*t);
      float bend=.46*twist+.15*ripple+.07*sin(101.*z-17.*t);
      float vein=1.-smoothstep(.025,.18,abs(x-bend));
      float strand=1.-smoothstep(.015,.13,abs(x+.77*bend-.13*ripple));
      float hot=1.-smoothstep(.025,.23,r);
      absorption=.76*smoothstep(.13,.33,r)*(1.-.68*max(vein,strand));
      energy=tint*tint*(.18*halo*halo+.82*vein+.54*strand);
      energy+=tint*(.58*hot+.19*vein)+vec3(.49,.38,.52)*vein*strand;
    }else if(flow.y>.5){
      // Two moving membranes open into pearl-like cells along the lance.
      float phase=38.*z-12.*t;
      float cell=.5+.5*cos(phase);
      float crest=.5+.5*cos(phase*2.+.9);
      float rim=.25+.44*cell;
      float membrane=1.-smoothstep(.02,.15,abs(r-rim));
      float pearl=1.-smoothstep(.04,.29+.15*crest,r);
      float inner=1.-smoothstep(.0,.11,abs(r-.56*rim));
      energy=tint*tint*(.24*halo+.51*membrane+.26*inner);
      energy+=tint*pearl*(.41+.47*crest)+vec3(.28,.3,.36)*cell*cell*membrane;
    }else{
      // Coherent Minbari and Ranger beams carry a bright, straight spine
      // flanked by quiet parallel edges and a single travelling glint.
      float surge=.5+.5*cos(10.*z-10.*t);
      float glint=surge*surge;
      glint*=glint;glint*=glint;
      float spine=1.-smoothstep(.025,.24,r);
      float rail=1.-smoothstep(.0,.095,abs(r-.32));
      energy=tint*tint*halo*halo*(.32+.23*glint)+tint*(.65*spine+.29*rail);
      energy+=vec3(.24,.29,.34)*glint*(spine+.53*rail);
    }
    // An ignition collar at the emitter followed by a narrower travelling crest.
    float flash=flow.z*(1.-smoothstep(.0,.14,z));
    float crest=1.-smoothstep(.0,.09,abs(fract(z*.77-t*1.35)-.5));
    energy+=(tint+.24)*halo*(1.75*flash+.48*crest);
    gl_FragColor=vec4(energy*veil,absorption*veil);
  }
`;

// Short pulses have no age field. Project once per vertex, interpolate
// across the bore and skip all animated lighting work in the fragment.
const pulseVertex=`
  precision highp float;
  attribute vec3 position,normal;
  uniform mat4 worldViewProjection,worldView;
  varying vec3 coord;
  void main(){
    gl_Position=worldViewProjection*vec4(position,1.);
    vec3 side=cross(worldView[2].xyz,-worldView[3].xyz);
    coord=vec3(position.z+.5,abs(normal.z),dot(mat3(worldView)*normal,side)*
      inversesqrt(max(.000001,dot(side,side)*dot(worldView[0].xyz,worldView[0].xyz))));
  }
`;
const pulseFragment=`
  precision highp float;
  uniform vec3 tint,flow;
  varying vec3 coord;
  void main(){
    if(coord.y>.8)discard;
    float z=coord.x,r=abs(coord.z),halo=1.-smoothstep(0.,.94,r);
    vec3 energy;
    if(flow.y>3.5){
      // Centauri: fine, perfectly aligned light either side of the bore.
      float wire=1.-smoothstep(.01,.105,abs(r-.51));
      energy=tint*tint*(.72*halo*halo+.59*wire);
    }else if(flow.y>2.5){
      // Narn: pressurised lobes, compressed into a ragged front.
      float front=fract(5.*z);
      float lobe=smoothstep(.0,.73,front)*(1.-smoothstep(.73,1.,front));
      float gas=1.-smoothstep(.05,.38+.4*lobe,r);
      energy=tint*(gas*.34+halo*.11)+tint*tint*gas*(.34+.26*lobe);
    }else{
      // Earth: tightly focused, with hard bands of compression.
      float band=1.-smoothstep(.08,.27,abs(fract(11.*z)-.5));
      energy=tint*tint*(.34*halo+.55*band*halo*halo);
    }
    gl_FragColor=vec4(energy*smoothstep(.0,.065,min(z,1.-z)),0.);
  }
`;

export function createBeamSheath(scene,tint,pulse=false){
  const source=pulse?{vertexSource:pulseVertex,fragmentSource:pulseFragment}:{vertexSource,fragmentSource};
  const material=new ShaderMaterial('flowing beam sheath',scene,source,{
    attributes:['position','normal'],uniforms:['worldViewProjection','worldView','tint','flow'],needAlphaBlending:true,
  });
  material.setColor3('tint',tint);
  material.disableDepthWrite=true;
  // RGB adds light. Only the Shadow skin attenuates the background, in
  // the same draw, without a second shell or reading the scene texture.
  material.alphaMode=Constants.ALPHA_PREMULTIPLIED_PORTERDUFF;
  material.onBindObservable.add(mesh=>{
    const {seconds,style,ignition}=mesh.metadata;
    material.getEffect().setFloat3('flow',seconds,style,ignition);
  });
  return material;
}
