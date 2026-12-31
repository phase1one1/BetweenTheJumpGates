// The blast of a breaking planet, drawn (shatter-view.js builds and shows it with the rest; where everything goes is shatter-blast.mjs):
// rays of light and fire that stand up out of the cracks, fans of glowing rock, fire and smoke, slabs of crust that tumble away, and the dust that
// sweeps past the pilot with the shock front. Five meshes, one draw each, moved by uniforms alone.
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {BRAKE,blastVents,layoutEmbers,layoutFires,layoutRays,layoutSlabs,slabFacets} from './shatter-blast.mjs';
import {NOISE} from './shatter-shaders.js';
import {grainCode} from './shatter-grain.js';
import {seeded} from './body-strike-layout.js';
import {ditherNoise} from './dither.mjs';

const SWEEP=300,SWEEP_BOX=1500; // streaks; metres
const RAY_LIFE=2,EMBER_LIFE=11.6,FIRE_LIFE=10;

// A ray is a square stretched along its own way and turned to the eye about it. It fades to nothing at both sides and both ends, so that only light
// is seen and never the square. data: across -1..1, along 0..1, half its width, seed.
const curtainVertex=`precision highp float;
  attribute vec3 position;
  attribute vec3 way;
  attribute vec4 data;
  uniform mat4 world;uniform mat4 view;uniform mat4 projection;varying vec3 vAt;varying vec2 vUV;varying float vSeed;varying float vClear;
  void main(){
    vec4 from=view*world*vec4(position*.95,1.),to=view*world*vec4(position*.95+way,1.);
    float scale=length(world[0].xyz);vec3 run=normalize(to.xyz-from.xyz),at=mix(from.xyz,to.xyz,data.y),side=cross(run,normalize(at));
    float open=length(side);
    // Gone where it points at the eye, and close to the eye.
    vClear=smoothstep(.08,.4,open)*smoothstep(.03,.4,length(at)/scale);
    vAt=position;vUV=data.xy;vSeed=data.w;gl_Position=projection*vec4(at+side/max(open,.001)*data.x*data.z*scale,1.);
  }`;
const curtainFragment=grain=>`precision highp float;
  varying vec3 vAt;varying vec2 vUV;varying float vSeed;varying float vClear;uniform vec3 wound;uniform float since,flash,fewer;
  ${NOISE}
  ${grain}
  void main(){
    float up=vUV.y;if(vClear<.01||abs(vUV.x)>mix(.45,1.,up)*(1.+.2*up))discard;
    float near=.4+.8*smoothstep(-.1,.95,dot(vAt,wound))+.35*smoothstep(.75,1.,-dot(vAt,wound));
    float torn=grains(vec3(vUV.x*1.3+vSeed*41.,up*4.5-since*2.2,vSeed*17.)).r,x=vUV.x/mix(.45,1.,up)+(torn-.5)*.5*up;
    float across=max(0.,1.-x*x);across*=across*max(0.,1.-vUV.x*vUV.x);
    float soft=across*smoothstep(0.,.1,up)*pow(1.-up,1.7)*vClear*(.25+1.5*smoothstep(.25,.7,torn));
    vec3 light=mix(vec3(1.,.55,.2),vec3(1.,.93,.78),clamp(flash*(1.25-up),0.,1.))*flash*.6;
    // What stays for a moment after the light is fire.
    float left=exp(-since*2.3);
    light+=ember((.4+.75*left)*(1.1-.6*up))*left*smoothstep(0.,.12,since)*smoothstep(.4,.62,torn+.12*left)*.45;
    gl_FragColor=vec4(light*soft*near*fewer,1.);
  }`;

const FLIGHT=`
  uniform float since,scale;
  vec3 thrown(vec3 from,vec3 way,float speed,float t){return from+way*speed*(1.-exp(-${BRAKE}*t))/${BRAKE};}`;
// Stones of the fans: each is a square drawn out along its way across the picture.
const emberVertex=`precision highp float;
  attribute vec3 position;
  attribute vec3 way;
  attribute vec4 info;
  attribute vec4 look;
  uniform mat4 world;uniform mat4 view;uniform mat4 projection;varying vec2 vUV;varying float vHeat;
  ${FLIGHT}
  void main(){
    float t=since-info.z,age=t/info.w;vUV=look.xy;
    if(t<=0.||age>=1.){gl_Position=vec4(0.,0.,2.,1.);return;}
    vec4 now=view*world*vec4(thrown(position,way,info.x,t),1.),then=view*world*vec4(thrown(position,way,info.x,max(0.,t-.11)),1.);
    vec2 run=now.xy-then.xy;float far=length(run),size=info.y*scale*min(1.,abs(now.z)/(.45*scale));vec2 on=far>.01?run/far:vec2(1.,0.);
    now.xy+=on*look.x*(size+far*.5)-on*far*.5+vec2(-on.y,on.x)*look.y*size*.55;
    vHeat=(1.05+.35*look.z)*pow(1.-age,1.9);
    gl_Position=projection*now;
  }`;
const emberFragment=()=>`precision highp float;
  varying vec2 vUV;varying float vHeat;
  ${NOISE}
  void main(){
    float r=dot(vUV,vUV);if(r>1.)discard;
    gl_FragColor=vec4(ember(vHeat)*1.6*(1.-r)*(1.-.5*r)*smoothstep(.03,.2,vHeat)+vec3(.05,.035,.03)*(1.-r),(1.-r*r)*smoothstep(1.,.35,vHeat));
  }`;
const fireVertex=`precision highp float;
  attribute vec3 position;
  attribute vec3 way;
  attribute vec4 info;
  attribute vec4 look;
  uniform mat4 world;uniform mat4 view;uniform mat4 projection;
  varying vec2 vUV;varying float vAge;varying float vHot;varying float vSeed;varying vec3 vOut;varying float vClear;varying float vFade;
  ${FLIGHT}
  void main(){
    float t=since-info.z,age=t/info.w;vUV=look.xy;vAge=age;vHot=look.z;vSeed=look.w;vOut=way;vClear=0.;
    vFade=1.09*smoothstep(0.,.04,age)*(1.-smoothstep(.35,1.,age))-.09;
    if(t<=0.||age>=1.||vFade<=0.){gl_Position=vec4(0.,0.,2.,1.);return;}
    vec4 centre=view*world*vec4(thrown(position,way,info.x,t),1.);
    // A cloud that would wrap the pilot thins out instead.
    vClear=smoothstep(.1,.45,length(centre.xyz)/scale);
    float spin=look.w*6.28+t*.12*(look.w-.5);vec2 c=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*look.xy;
    centre.xy+=c*info.y*scale*(.35+1.75*sqrt(age));gl_Position=projection*centre;
  }`;
const fireFragment=grain=>`precision highp float;
  varying vec2 vUV;varying float vAge;varying float vHot;varying float vSeed;varying vec3 vOut;varying float vClear;varying float vFade;uniform vec3 sun;uniform float flash;
  ${NOISE}
  ${grain}
  void main(){
    float r=length(vUV);if(r>1.)discard;
    float shape=grains(vec3(vUV*2.6,vSeed*40.+vAge*1.3)).r,wisps=grains(vec3(vUV*8.,vSeed*17.-vAge*2.)).b;
    float edge=smoothstep(.02,.5,1.6*shape+.4*wisps-.3-r*(.7+.4*r)-.35*vAge);
    float cover=edge*vFade*.7*vClear;if(cover<.003)discard;
    float h=(.68+.5*vHot)*pow(1.-vAge,4.)*(.15+1.75*shape*shape*(.8+1.1*wisps));
    vec3 dust=vec3(.27,.19,.14)*(.1+.85*max(0.,dot(normalize(vOut),sun))+vec3(1.,.6,.3)*flash)*(.45+shape);
    gl_FragColor=vec4((dust+ember(h)*1.25)*cover,cover*(1.-.55*clamp(h,0.,1.)));
  }`;

const slabVertex=`precision highp float;
  attribute vec3 position;
  attribute vec3 normal;
  attribute vec4 spot;
  attribute vec4 course;
  attribute vec4 tumble;
  uniform mat4 world;uniform mat4 viewProjection;uniform float gone;
  varying vec3 vAt;varying vec3 vNormal;varying vec3 vWorld;varying float vTop;varying float vSeed;
  vec3 about(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
  void main(){
    float turn=course.w*gone;
    vec4 p=world*vec4(spot.xyz+course.xyz*spot.w*gone+about(position,tumble.xyz,turn)*min(1.,.3+gone*9.),1.);
    vAt=spot.xyz*3.+position;vTop=dot(normal,normalize(spot.xyz));vSeed=tumble.w;vWorld=p.xyz;
    vNormal=normalize(mat3(world)*about(normal,tumble.xyz,turn));gl_Position=viewProjection*p;
  }`;
const slabFragment=grain=>`precision highp float;
  varying vec3 vAt;varying vec3 vNormal;varying vec3 vWorld;varying float vTop;varying float vSeed;
  uniform vec3 sun,rock,coreAt;uniform float heat,flash,time;
  ${NOISE}
  ${grain}
  void main(){
    vec4 grit=grains(vAt*70.);float rough=grains(vAt*21.).r,fine=grit.r;
    vec3 n=normalize(normalize(vNormal)+1.5*(grit.gar-.5));
    float lit=max(0.,dot(n,sun)),toCore=max(0.,dot(n,normalize(coreAt-vWorld))),top=smoothstep(.45,.75,vTop);
    vec3 stone=rock*mix(vec3(.5,.44,.42),vec3(.85,.72,.62),top)*(.45+.7*rough+.3*fine);
    // Broken faces were in the molten depth a moment ago; the old ground on top only glows in its cracks.
    float seams=1.-smoothstep(.0,.07,abs(rough-.48)),deep=1.-top,left=clamp((heat-.3)/.7,0.,1.);
    float h=deep*left*(.35+1.1*rough)+seams*(.34+.62*left)*(.6+.4*deep);
    vec3 colour=stone*(.06+1.15*lit)+stone*vec3(1.,.42,.16)*(.15+1.1*left*toCore)+stone*vec3(1.,.8,.55)*flash*(.3+1.4*toCore);
    gl_FragColor=vec4(colour+ember(h)*(.45+.8*left)+${ditherNoise}/255.,1.);
  }`;

// Dust and grit that go past the pilot with the front. It fills a box round the eye and lies still in space, but for the way it runs.
const sweepVertex=`precision highp float;
  attribute vec3 position;
  attribute vec4 look;
  uniform mat4 view;uniform mat4 projection;uniform vec3 eye,way;uniform float run,power;varying vec2 vUV;varying float vPower;varying float vSoft;
  void main(){
    vec3 p=(fract(position+(way*run-eye)/${SWEEP_BOX}.)-.5);float edge=max(abs(p.x),max(abs(p.y),abs(p.z)));p*=${SWEEP_BOX}.;
    vSoft=step(.9,look.z);vUV=look.xy;
    vec4 now=view*vec4(eye+p,1.);vec3 flow=mat3(view)*way;
    vPower=power*smoothstep(.5,.36,edge)*smoothstep(40.,220.,now.z)*mix(1.,.16,vSoft)*(.4+.6*look.w);
    vec2 on=length(flow.xy)>.05?normalize(flow.xy):vec2(1.,0.);
    float wide=mix(.6+2.6*look.w*look.w,70.+80.*look.w,vSoft),far=mix(18.+75.*length(flow.xy),wide*1.7,vSoft);
    now.xy+=on*look.x*far+vec2(-on.y,on.x)*look.y*wide;gl_Position=projection*now;
  }`;
const sweepFragment=()=>`precision highp float;
  varying vec2 vUV;varying float vPower;varying float vSoft;
  void main(){
    float r=dot(vUV,vUV);if(r>1.)discard;
    float body=mix((1.-abs(vUV.x))*(1.-vUV.y*vUV.y),exp(-r*3.2)*(1.-r),vSoft)*vPower;
    gl_FragColor=vec4(mix(vec3(1.,.72,.44),vec3(.62,.44,.32),vSoft)*body,body*mix(.3,.55,vSoft));
  }`;

/** Built in steps ahead of the strike. {meshes, materials, show(...)}: shatter-view.js places the meshes, compiles and disposes them with its own. */
export function* buildBlast(B,scene,{seams,way,centre,radius,grain=null}){
  const {ALPHA_ADD,ALPHA_PREMULTIPLIED}=Constants,noise=grainCode(!!grain);
  const make=(name,vertexSource,fragmentSource,attributes,uniforms,blend)=>{
    const material=new ShaderMaterial(name,scene,{vertexSource,fragmentSource:fragmentSource(noise)},{attributes,samplers:grain?['grain']:[],uniforms:['world','view','projection','viewProjection',...uniforms],needAlphaBlending:blend!==undefined});
    material.backFaceCulling=blend===undefined;
    if(grain)material.setTexture('grain',grain);
    if(blend!==undefined){material.alphaMode=blend;material.disableDepthWrite=true;material.needDepthPrePass=false;}
    return material;
  };
  const materials={
    curtain:make('light of the cracks',curtainVertex,curtainFragment,['position','way','data'],['wound','since','flash','fewer'],ALPHA_ADD),
    embers:make('glowing stones',emberVertex,emberFragment,['position','way','info','look'],['since','scale'],ALPHA_PREMULTIPLIED),
    fires:make('fire of the break',fireVertex,fireFragment,['position','way','info','look'],['since','scale','sun','flash'],ALPHA_PREMULTIPLIED),
    slabs:make('torn crust',slabVertex,slabFragment,['position','normal','spot','course','tumble'],['gone','sun','rock','coreAt','heat','flash','time']),
    sweep:make('dust of the front',sweepVertex,sweepFragment,['position','look'],['eye','way','run','power'],ALPHA_PREMULTIPLIED),
  };
  const meshes={},counts={},out={materials,meshes:[],dispose(){for(const mesh of Object.values(meshes))mesh.dispose(true,false);for(const material of Object.values(materials))material.dispose();}};
  const mesh=(key,data,indices)=>{
    const item=new B.Mesh(materials[key].name,scene);
    for(const [kind,size] of Object.entries({position:3,normal:3,way:3,data:4,info:4,look:4,spot:4,course:4,tumble:4}))if(data[kind])item.setVerticesData(kind,data[kind],false,size);
    item.setIndices(indices);item.material=materials[key];meshes[key]=item;counts[key]=indices.length;out.meshes.push(item);
  };
  let done=false;
  try{
    // Light of the cracks: soft rays side by side along every parting.
    {
      const position=[],ways=[],data=[],indices=[];
      // Mixed, so that the first of them, however many, stand all round the planet.
      const rays=layoutRays(seams).map((ray,i)=>[i*.618034%1,ray]).sort((a,b)=>a[0]-b[0]).map(([,ray])=>ray);
      for(const [i,ray] of rays.entries()){
        for(const [x,y] of [[-1,0],[1,0],[1,1],[-1,1]]){position.push(...ray.from);ways.push(...ray.way.map(v=>v*ray.long));data.push(x,y,ray.wide,ray.seed);}
        indices.push(4*i,4*i+1,4*i+2,4*i,4*i+2,4*i+3);
      }
      mesh('curtain',{position,way:ways,data},indices);yield;
    }
    const vents=blastVents(seams,way);
    const squares=(key,list)=>{
      const position=[],ways=[],info=[],look=[],indices=[];
      for(const [i,item] of list.entries()){
        for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){position.push(...item.from);ways.push(...item.way);info.push(item.speed,item.size,item.delay,item.life);look.push(x,y,item.hot,item.seed);}
        indices.push(4*i,4*i+1,4*i+2,4*i,4*i+2,4*i+3);
      }
      mesh(key,{position,way:ways,info,look},indices);
    };
    squares('embers',layoutEmbers(vents));yield;
    squares('fires',layoutFires(vents));yield;
    {
      const position=[],normal=[],spot=[],course=[],tumble=[],indices=[];
      for(const [i,slab] of layoutSlabs(seams,way).entries()){
        for(const facet of slabFacets(slab,slab.size>.055?2:slab.size>.018?1:0))for(const corner of facet.corners){
          indices.push(position.length/3);position.push(...corner);normal.push(...facet.normal);
          spot.push(...slab.from,slab.far);course.push(...slab.way,slab.turn);tumble.push(...slab.axis,slab.seed);
        }
        if(i%24===23)yield;
      }
      mesh('slabs',{position,normal,spot,course,tumble},indices);yield;
    }
    {
      const random=seeded(3313),position=[],look=[],indices=[];
      for(let i=0;i<SWEEP;i++){
        const at=[random(),random(),random()],soft=random(),weight=random();
        for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){position.push(...at);look.push(x,y,soft,weight);}
        indices.push(4*i,4*i+1,4*i+2,4*i,4*i+2,4*i+3);
      }
      mesh('sweep',{position,look},indices);
    }
    for(const [key,item] of Object.entries(meshes)){
      item.isPickable=false;item.alwaysSelectAsActiveMesh=true;
      if(key!=='sweep'){item.position.copyFrom(centre);item.scaling.setAll(radius);}
    }
    materials.curtain.setVector3('wound',B.Vector3.FromArray(way));
    for(const key of ['embers','fires'])materials[key].setFloat('scale',radius);
    // Behind each other in this order, between the ground (1) and the front (shatter-view.js).
    meshes.curtain.alphaIndex=2;meshes.fires.alphaIndex=3;meshes.embers.alphaIndex=4;meshes.sweep.alphaIndex=8;
    done=true;
  }finally{if(!done)out.dispose();}

  const outward=new B.Vector3();
  /** since: seconds since the break (null before it, Infinity in the field that stays); front: metres from the planet's centre to the shock front, or null.
   * grade: 1 on High, .5 on Medium, 0 on Low. */
  out.show=({since,flash,gone,heat,front,spin,time},{eye,sun,rock,grade,reduced})=>{
    const on=(key,wanted,share=1)=>{ // share: of its squares or triangles
      meshes[key].setEnabled(wanted);if(wanted){const whole=key==='slabs'?3:6;meshes[key].subMeshes[0].indexCount=whole*Math.round(counts[key]*share/whole);}return wanted;};
    const live=since!==null&&since>=0;
    // As the flash dies fewer rays carry what is left of it.
    const many=live&&since>.1?Math.max(.35,flash):1,rays=many*(.4+.6*grade);
    if(on('curtain',flash>.004||live&&since<RAY_LIFE,rays)){materials.curtain.setFloat('fewer',1/Math.sqrt(many*rays));materials.curtain.setFloat('since',Math.max(0,since??0));materials.curtain.setFloat('flash',flash);}
    if(on('embers',live&&since<EMBER_LIFE,.5+.5*grade))materials.embers.setFloat('since',since);
    if(on('fires',live&&since<FIRE_LIFE,.45+.55*grade)){materials.fires.setFloat('since',since);materials.fires.setVector3('sun',sun);materials.fires.setFloat('flash',flash);}
    if(on('slabs',live,1)){ // all of them, at every quality: they are solid
      const m=materials.slabs;meshes.slabs.rotation.y=spin;
      m.setFloat('gone',gone);m.setFloat('heat',heat);m.setFloat('flash',flash);m.setFloat('time',time);m.setVector3('sun',sun);m.setVector3('coreAt',centre);m.setColor3('rock',rock);
    }
    let power=0;
    if(front!==null&&!reduced){
      eye.subtractToRef(centre,outward);const behind=(front-outward.length())/radius;
      if(behind>0&&behind<1)power=Math.min(1,behind/.03)*Math.exp(-behind*4.2)*Math.min(1,2.2*radius/outward.length());
    }
    if(on('sweep',power>.02,.5+.5*grade)){
      outward.normalize();const m=materials.sweep;
      m.setVector3('eye',eye);m.setVector3('way',outward);m.setFloat('run',front%(SWEEP_BOX*64));m.setFloat('power',power);
    }
  };
  return out;
}
