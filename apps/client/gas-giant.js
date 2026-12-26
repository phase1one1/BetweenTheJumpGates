import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {atmosphereMaterial} from './planet-atmosphere.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

// Drawn faces for the worlds of Jupiter, for a mission sky (mission-sky.js). The cloud is worked out per pixel on the sphere itself, so it
// has no seam, no pinched pole and no stretched texture up close. The belts come from one colour ramp by latitude; stretched, folded noise
// moves the latitude that is looked up, so every belt edge curls the way the real ones do.
const vertexSource=`precision highp float;
  attribute vec3 position;
  uniform mat4 world, worldViewProjection;
  varying vec3 vLocal, vWorld;
  void main(){vLocal=normalize(position);vWorld=(world*vec4(position,1.)).xyz;gl_Position=worldViewProjection*vec4(position,1.);}`;
const noise=`
  float hash(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float vnoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.07+vec3(3.1,1.7,5.3);a*=.5;}return s/.9375;}`;
const head=`precision highp float;
  uniform vec3 eye, sun, axis, face, side;
  varying vec3 vLocal, vWorld;${noise}
  vec3 frameOf(vec3 n){return vec3(dot(n,side),dot(n,axis),dot(n,face));}`;

// Latitude in degrees and the colour there (display values): cream zones, the two rust equatorial belts, blue-grey poles.
const ramp=[[-90,.40,.42,.45],[-66,.47,.47,.47],[-55,.60,.56,.51],[-50,.52,.46,.41],[-45,.70,.63,.55],[-39,.58,.48,.39],[-34,.80,.73,.64],[-28,.71,.59,.46],
  [-24,.90,.84,.75],[-20.5,.84,.74,.61],[-18.5,.52,.33,.22],[-14,.63,.42,.28],[-10.5,.47,.29,.19],[-7.5,.70,.52,.36],[-5,.93,.87,.76],[0,.90,.80,.63],
  [4.5,.94,.88,.77],[7,.66,.50,.38],[9.5,.45,.26,.17],[13.5,.56,.34,.22],[17,.49,.32,.23],[19.5,.86,.78,.68],[23,.92,.86,.77],[25.5,.67,.48,.33],
  [28.5,.80,.70,.58],[34,.86,.79,.70],[39,.62,.54,.47],[45,.74,.68,.60],[52,.55,.52,.49],[63,.50,.50,.51],[90,.38,.41,.46]];
const rampSource=`vec3 belts(float d){vec3 c=vec3(${ramp[0].slice(1).join(',')});
  ${ramp.slice(1).map((row,i)=>`c=mix(c,vec3(${row.slice(1).join(',')}),smoothstep(${ramp[i][0].toFixed(1)},${row[0].toFixed(1)},d));`).join('\n  ')}
  return c;}`;

const jupiterSource=`${head}
  ${rampSource}
  void main(){
    vec3 n=normalize(vLocal),p=frameOf(n);
    float lat=degrees(asin(clamp(p.y,-1.,1.))),lon=degrees(atan(p.x,p.z));
    // The great storm: an oval at 22 south. Inside it the cloud turns; round it the belt is pushed aside.
    vec2 spot=vec2((lon-SPOT_LON)*cos(radians(22.)),lat+22.);
    float oval=length(spot/vec2(9.6,5.6)),near=1.-smoothstep(1.,2.1,oval);
    float turn=2.6*(1.-smoothstep(0.,1.5,oval));
    vec2 wound=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*spot;
    // Long thin streaks: the noise is squeezed in latitude. Two folds of it make the curls.
    vec3 q=vec3(p.x*5.,p.y*21.,p.z*5.);
    vec3 fold=vec3(fbm(q+vec3(1.7,9.2,3.3)),fbm(q*1.1+vec3(8.3,2.8,6.1)),fbm(q*.9+vec3(4.4,5.9,.7)))-.5;
    float coarse=fbm(q+fold*3.4)-.5;
    float fine=fbm(vec3(p.x*17.,p.y*74.,p.z*17.)+fold*7.)-.5;
    // The wake: the belt west of the storm boils.
    float wake=smoothstep(-19.5,-17.,lat)*(1.-smoothstep(-11.,-8.,lat))*smoothstep(4.,16.,lon-SPOT_LON)*(1.-smoothstep(42.,74.,lon-SPOT_LON));
    float boil=fbm(vec3(p.x*24.,p.y*30.,p.z*24.)+fold*9.)-.5;
    float shove=near*sign(spot.y)*(1.-smoothstep(0.,14.,abs(spot.y)))*4.5;
    float seen=lat+coarse*6.2+fine*1.8+boil*wake*9.-shove;
    vec3 c=belts(seen);
    c*=1.+fine*.34+coarse*.16;
    c=mix(c,vec3(.93,.86,.76),wake*smoothstep(.06,.26,boil)*.62);
    // Blue-grey plumes hang from the north belt into the equatorial zone.
    float plume=smoothstep(.05,.30,fbm(vec3(p.x*8.+lat*.10,p.y*9.,p.z*8.)+fold*1.4)-.42)*smoothstep(1.,6.5,lat)*(1.-smoothstep(7.,9.,lat));
    c=mix(c,vec3(.44,.47,.53),plume*.62);
    // White ovals in a row at 34 south, and brown barges at 16 north.
    float cell=floor(lon/15.),jitter=hash(vec3(cell,3.,7.));
    vec2 pearl=vec2((lon-(cell+.3+.4*jitter)*15.)*.83,lat+34.+jitter*1.4);
    float egg=length(pearl/vec2(2.1,1.25));
    c=mix(c,vec3(.95,.92,.86),(1.-smoothstep(.62,1.05,egg))*step(.28,jitter)*.86);
    c*=1.-.22*step(.28,jitter)*smoothstep(.85,1.1,egg)*(1.-smoothstep(1.1,1.6,egg));
    // The storm itself, a pale collar and then brick red with a turning grain.
    float collar=smoothstep(.98,1.12,oval)*(1.-smoothstep(1.18,1.62,oval));
    c=mix(c,vec3(.93,.87,.78),collar*.78);
    float grain=fbm(vec3(wound.x*.42,wound.y*1.25,oval*3.2)+fold*1.2)-.5;
    vec3 red=mix(vec3(.72,.34,.21),vec3(.83,.52,.36),smoothstep(.15,.95,oval))*(1.+grain*.55);
    c=mix(c,red,1.-smoothstep(.93,1.06,oval));
    // Sunlight: a soft terminator, and the darkened limb of a deep atmosphere.
    float day=dot(n,sun),mu=max(0.,dot(n,normalize(eye-vWorld)));
    float light=smoothstep(-.06,.22,day)*pow(max(day,.0001),.42);
    c*=light*mix(.30,1.,pow(mu,.46));
    c=mix(c,c*vec3(1.06,.90,.74),smoothstep(.38,0.,day));
    gl_FragColor=vec4(c+vec3(.006,.007,.010),1.);
  }`;

const moonSource=kind=>`${head}
  void main(){
    vec3 n=normalize(vLocal),p=frameOf(n);
    float broad=fbm(p*3.1+vec3(2.7)),mid=fbm(p*8.3+broad*2.),fine=fbm(p*27.);
    ${kind==='io'?`
    vec3 c=mix(vec3(.80,.70,.36),vec3(.93,.87,.62),smoothstep(.36,.62,broad));
    c=mix(c,vec3(.95,.94,.86),smoothstep(.56,.72,mid)*.7);
    c=mix(c,vec3(.72,.45,.20),smoothstep(.54,.70,fbm(p*4.6+vec3(7.)))*.72);
    c=mix(c,vec3(.50,.34,.20),smoothstep(.62,.95,abs(p.y))*.8);
    // Volcanoes: a black throat in a ring of red or white fallout.
    vec3 cell=floor(p*5.2);float pit=9.,kindOf=0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){
      vec3 g=cell+vec3(float(i),float(j),float(k));float h=hash(g+4.1);if(h<.70)continue;h=(h-.70)/.30;
      vec3 at=(g+vec3(h,hash(g+9.7),hash(g+15.3)))/5.2;
      float d=length(p-at)/(.018+.034*h*h);if(d<pit){pit=d;kindOf=h;}}
    c=mix(c,kindOf>.55?vec3(.70,.24,.12):vec3(.97,.95,.88),smoothstep(3.1,2.1,pit+fine*.8)*smoothstep(.9,1.7,pit)*.62);
    c=mix(c,vec3(.10,.07,.05),1.-smoothstep(.75,1.15,pit+(fine-.5)*.7));`:`
    vec3 c=mix(vec3(.72,.66,.58),vec3(.92,.91,.88),smoothstep(.34,.62,broad));
    float crack=min(abs(fbm(p*3.4+vec3(1.3))-.5),abs(fbm(p*5.6+vec3(6.1))-.5));
    c=mix(c,vec3(.52,.36,.26),(1.-smoothstep(.004,.022,crack))*.7);`}
    c*=.86+.28*fine;
    float day=dot(n,sun);
    c*=smoothstep(-.02,.16,day)*pow(max(day,.0001),.55);
    gl_FragColor=vec4(c+vec3(.004),1.);
  }`;

/** Where the storm stands, in degrees of longitude from the middle of the face turned to the viewer. */
const SPOT_LON=-16;
export const worldLooks=Object.freeze(['jupiter','io','europa']);

/** The axes of a world whose face looks at `toward` from `position`: the pole leans `roll` in the picture and `tip` toward the viewer. */
export function worldAxes(position,toward={x:0,y:0,z:0},{roll=.24,tip=-.10}={}) {
  const face=new Vector3(toward.x-position.x,toward.y-position.y,toward.z-position.z).normalize();
  const right=Vector3.Cross(Vector3.Up(),face).normalize(),up=Vector3.Cross(face,right);
  const lean=up.scale(Math.cos(roll)).add(right.scale(Math.sin(roll)));
  const axis=lean.scale(Math.cos(tip)).add(face.scale(Math.sin(tip))).normalize();
  const prime=face.subtract(axis.scale(Vector3.Dot(face,axis))).normalize();
  return {axis,face:prime,side:Vector3.Cross(axis,prime)};
}

/** The thin warm haze over Jupiter's limb, for the shell a planet body already has. */
export function worldHaze(scene,{camera,key,shellHeight}) {
  const haze=atmosphereMaterial(scene,camera,key,shellHeight);
  haze.setColor3('tint',new Color3(1,.80,.58));haze.setFloat('density',.32);
  return haze;
}

/** A material that paints `look` on a unit-normal sphere at `position`, lit by the key light and darkened toward the limb. */
export function worldMaterial(scene,look,{camera,key,position,toward}) {
  if(!worldLooks.includes(look))throw Error('unknown world look '+look);
  const material=new ShaderMaterial('world '+look,scene,{vertexSource,
    fragmentSource:(look==='jupiter'?jupiterSource:moonSource(look)).replaceAll('SPOT_LON','('+SPOT_LON.toFixed(1)+')')},
  {attributes:['position'],uniforms:['world','worldViewProjection','eye','sun','axis','face','side']});
  const axes=worldAxes(position,toward),sun=new Vector3();
  for(const name of ['axis','face','side'])material.setVector3(name,axes[name]);
  material.onBindObservable.add(()=>{
    sun.copyFrom(key.direction).normalize().scaleInPlace(-1);
    material.setVector3('sun',sun);material.setVector3('eye',camera.globalPosition);
  });
  return material;
}
