import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {driveBank} from './propulsion-wash.js';

// A single soft reflection probe at the camera for the entire formation.
// RGB is the reflected sky, not another diffuse light. Leave room for
// Epsilon's existing warm desert bounce.
const reflectedSky={
  ice:[.31,.74,1],desert:[1,.58,.25],ocean:[.15,.59,.89],basalt:[.57,.52,.71]
};
const probes=new WeakMap();
export function updateHullReflection(scene,eye,planet,terrain){
  let p=probes.get(scene);
  if(!p){p=new Float32Array(8);probes.set(scene,p);}
  const tint=reflectedSky[terrain];
  if(!tint)return p.fill(0);
  const x=planet.x-eye.x,y=planet.y-eye.y,z=planet.z-eye.z;
  const distance=Math.hypot(x,y,z),size=planet.radius/distance;
  if(!(size>.18 && size<=1))return p.fill(0);
  p[0]=x/distance;p[1]=y/distance;p[2]=z/distance;
  p[3]=Math.sqrt(1-size*size); // cosine of the apparent angular radius
  p.set(tint,4);
  const fade=Math.min(1,(size-.18)/.52);
  p[7]=fade*fade*(3-2*fade);
  return p;
}

// Use the existing paint as a shallow relief map. The two screen derivatives
// give a tangent gradient on the actual surface, including mirrored islands.
// Mip filtering on the original paint naturally smooths this with distance.
const relief=`
  #ifdef DIFFUSE
    float coatHeight=dot(baseColor.rgb,vec3(.27,.56,.17));
    vec3 coatX=dFdx(vPositionW),coatY=dFdy(vPositionW);
    vec3 coatU=cross(coatY,normalW),coatV=cross(normalW,coatX);
    vec3 slope=coatU*dFdx(coatHeight)+coatV*dFdy(coatHeight);
    float pixelSpan=max(length(coatU)+length(coatV),.0001);
    slope*=sign(dot(coatX,coatU))*2.6/pixelSpan;
    normalW=normalize(normalW-slope/(1.+4.*length(slope)));
  #endif
`;

// Share some of the brightest channel's compression with its neighbours.
// A warm or blue star still colours the hull in full sun, where independently
// clamping the channels would drive them all back to white.
const finish=`
  vec3 incident=max(diffuseBase,vec3(0.));
  vec3 surplus=max(incident-vec3(.74),vec3(0.));
  float brightest=max(surplus.r,max(surplus.g,surplus.b));
  float rollOff=.73,rimLight=1.;
  #if defined(SUNSHADOW) && defined(DIRLIGHT0)
  // High quality has a harder sun (sun-shadows.js): less compression, and little sheen where the sun does not reach.
  if(sunOrigin.w>0.){rollOff=hardSun.x;rimLight=mix(hardSun.w,1.,sunSeen);}
  #endif
  vec3 rolled=incident/(1.+rollOff*mix(surplus,vec3(brightest),.52));
  vec3 pigment=baseColor.rgb*diffuseColor;
  vec3 paint=rolled*pigment;
  vec3 highlight=max(color.rgb-finalDiffuse,vec3(0.));
  float grazing=1.-clamp(abs(dot(normalW,viewDirectionW)),0.,1.);
  float rim=grazing*grazing;
  vec3 reflectedEye=reflect(-viewDirectionW,normalW);
  float slopeY=reflectedEye.y;
  float glint=1.-smoothstep(.025,.23,abs(slopeY-.16));
  vec3 sky=mix(vec3(.14,.20,.32),vec3(.40,.65,.92),smoothstep(-.7,.5,slopeY));
  float lightLevel=clamp(dot(incident,vec3(.32,.40,.28)),0.,1.);
  vec3 edge=sky*rim*(.39+.29*lightLevel+.32*glint);
  edge*=rimLight;
  vec3 finishLight=highlight+edge+rimLight*glint*(.02+.06*rim)*lightLevel;
  if(hullDrive.w>0.){
    vec3 toDrive=hullDrive.xyz-vPositionW;
    float d2=dot(toDrive,toDrive);
    float falloff=max(0.,1.-d2*hullDrive.w);
    float incidence=max(0.,dot(normalW,toDrive)*inversesqrt(max(.01,d2)));
    finishLight+=driveTint*(.18+pigment)*falloff*falloff*incidence;
  }
  bool gradeHull=hullDisc.w<0.;
  if(hullSky.a>0.){
    float discCos=gradeHull ? -1.-hullDisc.w : hullDisc.w;
    float limb=dot(reflectedEye,hullDisc.xyz)-discCos;
    float globe=smoothstep(-.18,.13,limb);
    float arc=1.-smoothstep(.005,.105,abs(limb));
    // A soft band on the clear coat, fading to the old sky outside the disc.
    float balance=hullSky.a*(.60+.40*lightLevel);
    vec3 reflectedCoat=hullSky.rgb*(globe*(.115+.42*rim)+arc*(.135+.20*rim));
    finishLight+=balance*(reflectedCoat-edge*globe*.58);
  }
  // Roll paint and glints off together above .75, preserving their hue.
  // The peak approaches 1 smoothly. Leave lamps and dark panel detail alone.
  vec3 coat=paint*baseAmbientColor+.76*finishLight;
  float peak=max(.75,max(coat.r,max(coat.g,coat.b)));
  float excess=peak-.75;
  coat*=1.-excess*excess/(peak*(.25+excess));
  if(gradeHull){
    // Split tone before adding lamps. Retain black and white endpoints.
    vec3 tint=mix(vec3(-.14,-.06,.055),vec3(.18,.085,-.04),lightLevel);
    coat+=coat*(1.-coat)*tint;
  }
  color.rgb=coat+emissiveColor;
`;

class HullFinish extends MaterialPluginBase{
  constructor(material){
    super(material,'flight hull finish',190,{HULLCOAT:false});
    this.registerForExtraEvents=true;
    this._enable(true);
    this.doNotSerialize=true;
  }
  getClassName(){return 'FlightHullFinish';}
  prepareDefines(defines){defines.HULLCOAT=true;}
  getUniforms(){return {externalUniforms:['hullDisc','hullSky','hullDrive','driveTint']};}
  hardBindForSubMesh(buffer,scene,engine,subMesh){
    const p=probes.get(scene);
    if(!p)return;
    const effect=subMesh.effect;
    const bank=driveBank(scene);
    if(bank?.strength>0){
      const {x,y,z}=bank.position;
      effect?.setFloat4('hullDrive',x,y,z,1/(bank.radius*bank.radius));
      const [r,g,b]=bank.tint,power=bank.strength*.82;
      effect?.setFloat3('driveTint',r*power,g*power,b*power);
    }else effect?.setFloat4('hullDrive',0,0,0,0);
    // The disc cosine lies in [0,1]. Encode High in [-2,-1] so a zero
    // cosine still carries quality and no extra per-draw uniform is needed.
    effect?.setFloat4('hullDisc',p[0],p[1],p[2],scene.metadata?.celestialDetail?-1-p[3]:p[3]);
    effect?.setFloat4('hullSky',p[4],p[5],p[6],p[7]);
  }
  getCustomCode(type){
    return type==='fragment'?{CUSTOM_FRAGMENT_DEFINITIONS:'uniform vec4 hullDisc; uniform vec4 hullSky; uniform vec4 hullDrive; uniform vec3 driveTint;',
      CUSTOM_FRAGMENT_BEFORE_LIGHTS:relief,CUSTOM_FRAGMENT_BEFORE_FOG:finish}:null;
  }
}

export function applyHullFinish(material){
  if(material?.getClassName?.()!=='StandardMaterial'||material.shaderLanguage!==0||
    material.disableLighting||material.disableDepthWrite||material.alpha<1||
    material.name==='ship lod body'||material.pluginManager?.getPlugin('flight hull finish'))return;
  new HullFinish(material);
}
