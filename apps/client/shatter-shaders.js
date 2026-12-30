// The shaders of a breaking planet (shatter-view.js): the beam, the surface under it, the broken crust, the molten core, what is thrown out and the
// shock front. Everything moves by uniforms, so nothing is built or compiled while the planet dies. Their noise is fetched (shatter-grain.js).
// What is thrown out at the break is shatter-blast-view.js.
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {PIECES} from './shatter-plan.mjs';
import {grainCode} from './shatter-grain.js';
import {ditherNoise} from './dither.mjs';

export const NOISE=`
  float hash(vec3 p){p=fract(p*.3183099+.1)*17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float noise(vec3 p){
    vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1.,0.,0.)),f.x),mix(hash(i+vec3(0.,1.,0.)),hash(i+vec3(1.,1.,0.)),f.x),f.y),
      mix(mix(hash(i+vec3(0.,0.,1.)),hash(i+vec3(1.,0.,1.)),f.x),mix(hash(i+vec3(0.,1.,1.)),hash(i+vec3(1.)),f.x),f.y),f.z);
  }
  float fbm(vec3 p){return .5*noise(p)+.28*noise(p*2.03+3.1)+.15*noise(p*4.1+7.7)+.07*noise(p*8.3+1.9);}
  // The colour of rock at a heat: 0 dark, .3 dull red, .6 orange, 1 white.
  vec3 ember(float h){
    h=clamp(h,0.,1.4);
    return vec3(smoothstep(.02,.5,h)*1.05,smoothstep(.2,.92,h)*.95,smoothstep(.55,1.2,h)*.9)*(.35+.85*h);
  }`;
const MOVED=`
  uniform vec4 turns[${PIECES}];uniform vec4 places[${PIECES}];
  vec3 turned(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}`;
// lift: how far over its own place the layer is drawn, 1 on it.
const crustVertex=`precision highp float;
  attribute vec3 position;attribute vec3 normal;attribute vec2 data;
  uniform mat4 world;uniform mat4 viewProjection;uniform float lift;
  varying vec3 vAt;varying vec3 vNormal;varying vec3 vWorld;varying float vDepth;
  ${MOVED}
  void main(){
    int piece=int(data.x+.5);vec4 q=turns[piece];
    vec4 p=world*vec4(turned(q,position*lift)+places[piece].xyz,1.);
    vAt=position;vDepth=data.y;vNormal=normalize(mat3(world)*turned(q,normal));vWorld=p.xyz;
    gl_Position=viewProjection*p;
  }`;

// The surface: the wound, the fire running out through the air, the cracks and the light under the night side. vDepth is the distance to the nearest parting.
// state: seconds burned, cracks, pieces, beam. detail: 1 on High, .5 on Medium, 0 on Low. (A comment on a declaration's own line must hold no semicolon: Babylon splits there.)
const surfaceFragment=grain=>`precision highp float;
  varying vec3 vAt;varying vec3 vNormal;varying vec3 vWorld;varying float vDepth;
  uniform vec3 wound,sun,eye;uniform vec4 state;uniform float time,heat,flash,detail;
  ${NOISE}
  ${grain}
  void main(){
    vec3 d=normalize(vAt),n=normalize(vNormal);float coarse=coarseness(d);
    vec4 broad=grains(d,9.,coarse),small=grains(d+time*.0016,31.,coarse);
    float burned=state.x,away=acos(clamp(dot(d,wound),-1.,1.)),rough=broad.r,fine=small.r;
    float ragged=away*(1.+.5*(rough-.5)+.22*(fine-.5));
    // The wound: white in the middle, molten to its rim, scorched ground round it.
    float size=.035+.15*(1.-exp(-burned*.42)),open=smoothstep(0.,.25,burned);
    float inside=1.-smoothstep(size*.35,size,ragged);
    float glow=exp(-ragged*ragged/(size*size*2.2));
    float scorch=(1.-smoothstep(size,size*3.1,ragged))*open;
    float cooled=mix(1.,heat,clamp(state.z*1.4,0.,1.)),broken=smoothstep(.02,.3,state.z);
    vec3 light=ember(1.35*inside*cooled+.55*glow*cooled*(.45+.9*fine))*open;
    // The beam's own light on the land round it.
    light+=vec3(1.,.72,.38)*state.w*(.75*exp(-away*away*22.)+.22*exp(-away*away*3.5))*max(0.,1.-away*.7);
    // Fire spreads through the air as a ring, and leaves burnt land.
    float front=.1+1.15*(1.-exp(-burned*.24)),lag=front-away-.09*(rough-.5)-.05*(fine-.5);
    float ring=smoothstep(-.012,.01,lag)*exp(-max(lag,0.)*17.)*smoothstep(.15,1.2,burned)*(1.-smoothstep(.75,1.25,away))*(1.-state.z);
    if(ring>.002){
      float tongues=.3+.85*smoothstep(.32,.72,grains(d+vec3(0.,time*.0105,0.),21.,coarse).r);
      light+=ember(.8*tongues+.16*exp(-max(lag,0.)*60.))*ring*.8;
    }
    float burnt=smoothstep(0.,.05,lag)*(1.-smoothstep(.45,1.2,away))*smoothstep(.2,1.5,burned);
    // Cracks: the partings between the pieces first, then a finer net near them.
    float spread=state.y*3.4,reach=smoothstep(away-.35,away+.12,spread-.35*(rough-.5));
    if(reach>.001){
      float gap=vDepth,uneven=grains(d,13.,coarse).b,wide=(.0035+.017*uneven*uneven+.012*flash)*(.25+state.y)*reach;
      float line=1.-smoothstep(wide*.35,wide,gap),net=0.;
      float heatHere=(.75+.5*small.b)*mix(1.,heat*.75,state.z);
      // (The net is drawn along the noise's level lines, which close into loops: it goes as the crust parts, and the fine cracks below take over.)
      if(broken<.3&&gap<.3){
        vec4 off=grains(d,17.,coarse);vec3 bent=d+.14*(off.rga-.5);
        float veins=min(abs(grains(bent+.3,6.5,coarse).b-.5),abs(grains(bent+1.,9.,coarse).b-.5)*1.3),thick=.017*smoothstep(.3,.75,off.b);
        net=(1.-smoothstep(thick*.3,thick+.002,veins))*smoothstep(.0,.006,thick)*smoothstep(.3,.02,gap)*smoothstep(.25,.9,state.y)*(1.-smoothstep(0.,.3,broken));
      }
      light+=ember(1.15*heatHere)*line+ember(.55*heatHere+.5*flash)*net*(.6+.8*flash);
      light+=vec3(1.,.36,.1)*exp(-gap/(.018+.05*state.y))*.42*reach*mix(1.,heat*.5,state.z);
      light+=vec3(1.,.86,.62)*flash*reach*(1.1*exp(-gap/.022)+.34*exp(-gap/.12))*(.5+.9*smoothstep(1.7,.2,away));
      // Light from below, where no sun drowns it.
      float night=1.-smoothstep(-.25,.2,dot(n,sun));
      light+=vec3(.85,.2,.05)*night*reach*state.y*(.1+.5*smoothstep(.35,.8,rough))*mix(1.,heat*.35,state.z);
    }
    // The ground of a piece after the break: torn relief that catches the sun, burning patches, and cracks that never quite go out.
    vec3 own=vec3(0.);
    if(broken>0.){
      vec4 relief=grains(d,17.,coarse),land=grains(d+1.7,6.3,coarse);
      vec3 slope=1.7*(relief.rga-.5);
      float grit=.5,split=0.;
      if(detail>.75){vec4 stones=grains(d,128.,coarse);slope+=.95*(stones.rga-.5);grit=.45*stones.b+.55*grains(d,260.,coarse).r;}
      if(detail>.25){
        // Fine cracks in the baked ground, each with an ember in it. They go where they would be thinner than a pixel.
        vec3 off=d+.045*(relief.gar-.5);
        split=1.-smoothstep(.0,.042,min(abs(grains(off,31.,coarse).b-.5),abs(grains(off+.17,47.,coarse).b-.5)));
        split*=1.-smoothstep(-5.,-3.2,coarse);
      }
      vec3 torn=normalize(n+slope*1.5);float lit=max(0.,.94*dot(torn,sun)+.06),hollow=smoothstep(.62,.3,rough),kept=mix(.5,1.,clamp((heat-.3)/.7,0.,1.));
      own=mix(vec3(.33,.22,.155),vec3(.185,.13,.105),max(hollow,burnt*.6))*(.35+.6*fine+.75*grit)*(1.-.45*split)*(.11+1.4*lit)*broken;
      float patch_=smoothstep(.54,.72,land.r+.3*(fine-.5)+.14*(grit-.5)),burning=0.;
      if(patch_>0.)burning=patch_*(.2+.95*grains(d+vec3(0.,time*.0031,0.),52.,coarse).r+.35*(grit-.5));
      light+=(ember(burning*(.42+.75*kept))*.85+vec3(.5,.12,.03)*patch_*.2*kept)*broken;
      // Orange where they burn, down to a dark red where they die.
      float alive=(.45+.55*patch_)*smoothstep(.22,.62,land.b)*(.65+.35*kept);
      light+=mix(vec3(.5,.035,.006),vec3(1.15,.36,.05),smoothstep(.12,.6,alive))*alive*split*split*smoothstep(.34,.56,fine)*1.35*broken;
      light+=vec3(.75,.17,.04)*hollow*smoothstep(.45,.8,broad.b)*.22*kept*broken;
    }
    float dark=clamp(max(.86*scorch,.55*burnt*(.6+.6*rough)),0.,.92)*(1.-.3*state.z);
    // Wholly broken, it hides the planet's own ground, and shatter-view.js draws it alone.
    dark=mix(dark,1.,broken);light+=own;
    gl_FragColor=vec4(light+${ditherNoise}/255.,mix(dark*(1.-inside*.4),1.,broken));
  }`;

// Walls and undersides of the pieces: layered rock above, molten below.
const crustFragment=grain=>`precision highp float;
  varying vec3 vAt;varying vec3 vNormal;varying vec3 vWorld;varying float vDepth;
  uniform vec3 sun,eye,rock,coreAt;uniform float heat,time,coreLight,fresh,flash; // fresh: 1 while the walls have only just parted
  ${NOISE}
  ${grain}
  void main(){
    vec3 n=normalize(vNormal);float r=length(vAt),coarse=coarseness(vAt);
    vec4 broad=grains(vAt,8.,coarse),small=grains(vAt,24.,coarse),grit=grains(vAt,90.,coarse);float rough=broad.r,fine=.7*small.r+.3*grit.r;
    // Break the flat facets with the noise's own slope.
    vec3 slope=2.2*(small.gar-.5)+.5*(grit.gar-.5);
    n=normalize(n+slope*.9);
    float strata=.5+.5*sin((r*95.)+rough*9.),lit=max(0.,dot(n,sun));
    vec3 stone=mix(rock,rock*vec3(.42,.36,.34),smoothstep(.04,.5,vDepth))*(.62+.5*strata*fine+.35*rough);
    vec3 toCore=normalize(coreAt-vWorld);
    vec3 colour=stone*(.07+1.05*lit)+stone*vec3(1.,.42,.16)*coreLight*(.25+.75*max(0.,dot(n,toCore)));
    float seams=1.-smoothstep(.0,.11,abs(broad.g-.47));
    float molten=smoothstep(.12,.95,vDepth+.55*(rough-.5));
    float h=molten*(heat*1.12*(.55+.75*fine))+seams*smoothstep(.1,.6,vDepth)*(.28+.6*heat);
    h*=mix(1.,.25+.75*seams,smoothstep(.75,.3,heat));
    h*=.8+.5*grit.b;
    h=max(h,fresh*(1.02+.35*(fine-.5)-.25*smoothstep(.0,.25,vDepth)*(1.-fresh)));
    colour+=ember(h)*(.35+.9*heat)+vec3(1.,.8,.5)*flash*(.35+.6*smoothstep(0.,.4,vDepth));
    gl_FragColor=vec4(colour+${ditherNoise}/255.,1.);
  }`;

const coreVertex=`precision highp float;
  attribute vec3 position;uniform mat4 world;uniform mat4 viewProjection;uniform float lumps;
  varying vec3 vAt;varying vec3 vWorld;varying vec3 vNormal;
  ${NOISE}
  void main(){
    vec3 d=normalize(position);float r=1.+lumps*(fbm(d*2.6+4.)-.5)*1.1;
    vec4 p=world*vec4(d*r,1.);vAt=d;vWorld=p.xyz;vNormal=normalize(mat3(world)*d);gl_Position=viewProjection*p;
  }`;
const coreFragment=grain=>`precision highp float;
  varying vec3 vAt;varying vec3 vWorld;varying vec3 vNormal;uniform vec3 sun,eye;uniform float heat,time,flash;
  ${NOISE}
  ${grain}
  void main(){
    vec3 n=normalize(vNormal),flow=vAt*5.+vec3(0.,time*.012,0.);
    float coarse=coarseness(vAt),a=grains(flow+grains(vAt*3.+time*.01).r*1.6).r,plates=abs(grains(vAt,6.,coarse).b-.5)+.5*abs(grains(vAt,13.,coarse).b-.5);
    float seams=1.-smoothstep(.02,.2,plates);
    float h=mix(.16+.75*seams,1.05*a+.45,smoothstep(.3,.95,heat))*(.45+.75*heat);
    h*=.78+.5*grains(vAt+a*.07,41.,coarse).b;
    vec3 slag=vec3(.105,.085,.075)*(.4+1.1*a)*(.1+1.1*max(0.,dot(n,sun)));
    float face=max(0.,dot(n,normalize(eye-vWorld)));
    gl_FragColor=vec4(slag*(1.-heat)+ember(h)*(.72+.38*face)+vec3(1.,.9,.68)*flash+${ditherNoise}/255.,1.);
  }`;

const beamVertex=`precision highp float;
  attribute vec3 position;uniform mat4 world;uniform mat4 viewProjection;varying vec3 vWorld;
  void main(){vec4 p=world*vec4(position,1.);vWorld=p.xyz;gl_Position=viewProjection*p;}`;
// A round column worked out from how near the line of sight passes its middle: the same from the side, along it and from inside.
const beamFragment=grain=>`precision highp float;
  varying vec3 vWorld;uniform vec3 eye,start,way;uniform float span,radius,power,time;
  ${NOISE}
  ${grain}
  void main(){
    vec3 look=normalize(vWorld-eye),from=eye-start;
    float b=dot(look,way),d=dot(look,from),e=dot(way,from),square=max(1e-4,1.-b*b);
    float along=clamp((e-b*d)/square,0.,span);
    vec3 middle=start+way*along;
    float depth=max(0.,dot(middle-eye,look));
    vec3 off=eye+look*depth-middle;
    float wide=radius*mix(.12,1.,smoothstep(0.,620.,along))*(1.+.05*sin(along*.004-time*9.)),x=length(off)/wide;
    float side=dot(off,normalize(cross(way,look)+1e-5))/wide;
    // Strands twist round the middle and run down to the planet.
    float turn=along/1700.-time*1.5;
    float strands=grains(vec3(side*2.6+.7*sin(turn*2.1),turn*2.2,time*.35)).r+.8*grains(vec3(side*6.-.9*sin(turn*3.3+1.),turn*4.6,3.+time*.5)).g;
    strands=smoothstep(.55,1.25,strands);
    float body=exp(-x*x*2.3),core=exp(-x*x*13.),skirt=exp(-x*2.3)*.34*(1.-smoothstep(1.7,2.5,x));
    float lit=body*(.3+.95*strands)+skirt*(.5+.7*strands);
    vec3 colour=vec3(1.,.46,.13)*skirt*1.4+vec3(1.,.74,.36)*lit+vec3(1.,.97,.88)*(core*1.15+.6*body*strands);
    colour*=power*smoothstep(0.,120.,along+40.);
    gl_FragColor=vec4(colour+${ditherNoise}/255.*power,1.);
  }`;

// Puffs of rock and vapour. Each is a square turned to the eye; its place follows from its age alone.
// info: speed, size, delay, life; look: corner x, y, heat, seed. (No comments beside attributes: Babylon rewrites those lines.)
const puffVertex=`precision highp float;
  attribute vec3 position;
  attribute vec4 info;
  attribute vec4 look;
  uniform mat4 world;uniform mat4 view;uniform mat4 projection;uniform vec3 wound;uniform float since,wide,scale;
  varying vec2 vUV;varying float vAge;varying float vHot;varying float vSeed;varying vec3 vOut;varying float vFade;
  void main(){
    float t=since-info.z,age=t/info.w;
    // One too thin to see is not drawn at all: the oldest are the largest.
    vFade=1.09*smoothstep(0.,.08,age)*(1.-smoothstep(.45,1.,age))-.09;
    vUV=look.xy;vAge=age;vHot=look.z;vSeed=look.w;vOut=position;
    if(t<=0.||age>=1.||vFade<=0.){gl_Position=vec4(0.,0.,2.,1.);return;}
    vec3 p=mix(wound*.985,position*.86,wide)+position*info.x*t*(1.-.18*age*wide);
    p-=normalize(p)*mix(.0062,.0,wide)*t*t; // what does not escape falls back in a slow arc
    vec4 centre=view*world*vec4(p,1.);
    float grown=info.y*scale*(.45+1.6*sqrt(age));
    float spin=look.w*6.28+t*.05*(look.w-.5);vec2 c=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*look.xy;
    centre.xy+=c*grown;gl_Position=projection*centre;
  }`;
const puffFragment=grain=>`precision highp float;
  varying vec2 vUV;varying float vAge;varying float vHot;varying float vSeed;varying vec3 vOut;varying float vFade;uniform vec3 sun;uniform float wide,thin;
  ${NOISE}
  ${grain}
  void main(){
    float r=length(vUV);if(r>1.)discard;
    // Torn at the edges, more so as it thins out: never a round spot.
    float shape=grains(vec3(vUV*2.3,vSeed*40.+vAge*.7)).r,wisps=grains(vec3(vUV*5.5,vSeed*17.-vAge)).g,edge=smoothstep(.02,.42,1.55*shape+.55*wisps-.32-r*(.75+.35*r)-.3*vAge);
    float cover=edge*vFade*mix(.62,.34,wide)*thin;if(cover<.003)discard;
    float h=(.55+.6*vHot)*pow(1.-vAge,3.6)*(.35+1.3*shape)*mix(1.3,.9,wide);
    vec3 dust=vec3(.30,.215,.16)*(.12+.8*max(0.,dot(normalize(vOut),sun)))*(.5+shape);
    gl_FragColor=vec4((dust+ember(h)*1.1)*cover,cover*(1.-.5*clamp(h,0.,1.)));
  }`;

// The shock front: a shell with depth. How much of the line of sight lies in its bright edge and how much in the dust behind it is worked out, so it
// is right from outside, as it passes and from within. The broken planet hides the far half, softly at its edge.
const shockFragment=grain=>`precision highp float;
  varying vec3 vAt;varying vec3 vWorld;varying vec3 vNormal;uniform vec3 eye,sun,centre;uniform float front,radius,power,heat,veil;
  ${NOISE}
  ${grain}
  float within(float r,float mid,float off,float most){
    float h=r*r-off;if(h<=0.)return 0.;h=sqrt(h);return max(0.,min(mid+h,most)-max(mid-h,0.));
  }
  void main(){
    vec3 look=normalize(vWorld-eye),from=eye-centre;float mid=-dot(look,from),off=dot(from,from)-mid*mid,most=1e9;
    float past=smoothstep(.55,1.35,sqrt(off)/radius);if(mid>0.)most=mid+past*front;
    float whole=within(front,mid,off,most),edge=(whole-within(front-.016*radius,mid,off,most))/radius;
    float dust=(within(front-.02*radius,mid,off,most)-within(front-.42*radius,mid,off,most))/radius;
    float torn=grains(vAt*5.+2.).r,rays=.55*grains(vAt*19.).g+.45*grains(vAt*47.).a,day=.25+.75*max(0.,dot(vAt,sun));
    float thick=(1.-exp(-dust*.42*veil*smoothstep(.28,.7,torn)*(.35+1.3*rays)))*power;
    float rim=(1.-exp(-edge*2.1))*(.08+1.7*smoothstep(.36,.7,torn)*smoothstep(.2,.75,rays))*power*veil;
    vec3 colour=vec3(.36,.25,.18)*thick*day+vec3(1.,.36,.1)*thick*heat*heat*.5+vec3(1.,.77,.5)*rim*1.15;
    gl_FragColor=vec4(colour+${ditherNoise}/255.*power,thick*.55);
  }`;

/** grain: the baked noise (shatter-grain.js), or null to work it out for every pixel. */
export function createShatterMaterials(scene,grain=null){
  const noise=grainCode(!!grain);
  const make=(name,vertexSource,fragmentSource,attributes,uniforms,options={})=>{
    const material=new ShaderMaterial(name,scene,{vertexSource,fragmentSource:fragmentSource(noise)},{attributes,samplers:grain?['grain']:[],uniforms:['world','viewProjection',...uniforms],needAlphaBlending:options.blend!==undefined});
    material.backFaceCulling=options.cull??true;
    if(options.blend!==undefined){material.alphaMode=options.blend;material.disableDepthWrite=true;material.needDepthPrePass=false;}
    if(grain)material.setTexture('grain',grain);
    if(options.lift)material.zOffset=options.lift;
    return material;
  };
  const {ALPHA_ADD,ALPHA_PREMULTIPLIED}=Constants;
  return {
    surface:make('breaking surface',crustVertex,surfaceFragment,['position','normal','data'],['turns','places','lift','wound','sun','eye','state','time','heat','flash','detail'],{blend:ALPHA_PREMULTIPLIED,lift:-2}),
    ground:make('broken ground',crustVertex,surfaceFragment,['position','normal','data'],['turns','places','lift','wound','sun','eye','state','time','heat','flash','detail']),
    crust:make('broken crust',crustVertex,crustFragment,['position','normal','data'],['turns','places','lift','sun','eye','rock','coreAt','heat','time','coreLight','fresh','flash'],{cull:false}),
    core:make('molten core',coreVertex,coreFragment,['position'],['sun','eye','heat','time','lumps','flash']),
    beam:make('planet-killing beam',beamVertex,beamFragment,['position'],['eye','start','way','span','radius','power','time'],{blend:ALPHA_ADD}),
    plume:make('thrown rock',puffVertex,puffFragment,['position','info','look'],['view','projection','wound','since','wide','scale','sun','thin'],{blend:ALPHA_PREMULTIPLIED,cull:false}),
    dust:make('dust of the break',puffVertex,puffFragment,['position','info','look'],['view','projection','wound','since','wide','scale','sun','thin'],{blend:ALPHA_PREMULTIPLIED,cull:false}),
    shock:make('shock front',coreVertex,shockFragment,['position'],['eye','sun','centre','front','radius','power','heat','veil','lumps'],{blend:ALPHA_PREMULTIPLIED}),
  };
}
