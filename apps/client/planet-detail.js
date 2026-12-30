import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';

// What the planet surface spends at each quality setting: texture scales of the close ground, how far out it starts (metres), texture
// anisotropy (surface and ground maps) and whether settled worlds show lights at night. High is the reference look.
export const PLANET_QUALITY={
  low:{scales:1,reach:4500,anisotropy:2,cityLights:false},
  medium:{scales:2,reach:8000,anisotropy:4,cityLights:true},
  high:{scales:2,reach:12000,anisotropy:8,cityLights:true},
};
export const planetQuality=quality=>PLANET_QUALITY[quality]??PLANET_QUALITY.high;
const settingsOf=scene=>planetQuality(scene.metadata?.quality);

// Value noise on the globe, placed by the albedo's own coordinates so it stays on the geography when the planet is turned. The sphere
// makes it continuous at the longitude seam and the poles.
const planetNoise=`
  #ifndef PLANET_NOISE
  #define PLANET_NOISE
  vec3 planetSphere(vec2 uv){
    float lon=uv.x*6.2831853,lat=(uv.y-.5)*3.14159265;
    return vec3(cos(lat)*cos(lon),sin(lat),cos(lat)*sin(lon));
  }
  float planetHash(vec3 p){
    p=fract(p*.3183099+.1)*17.;
    return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
  }
  float planetNoise(vec3 p){
    vec3 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(mix(planetHash(i),planetHash(i+vec3(1.,0.,0.)),f.x),mix(planetHash(i+vec3(0.,1.,0.)),planetHash(i+vec3(1.,1.,0.)),f.x),f.y),
      mix(mix(planetHash(i+vec3(0.,0.,1.)),planetHash(i+vec3(1.,0.,1.)),f.x),mix(planetHash(i+vec3(0.,1.,1.)),planetHash(i+vec3(1.)),f.x),f.y),f.z);
  }
  #endif
`;

// Patterns as broad as a country are worked out at the corners of the globe's mesh, not at every pixel: they are smooth, and on integrated
// graphics the pixel version cost about a seventh of the whole planet.
const broadPattern=(name,when,sum)=>({
  CUSTOM_VERTEX_DEFINITIONS:planetNoise+'varying float '+name+';',
  CUSTOM_VERTEX_MAIN_END:`
    ${name}=0.;
    #ifdef DIFFUSE
    if(${when}){
      #if DIFFUSEDIRECTUV==0
      vec3 at=planetSphere(vDiffuseUV);
      #else
      vec3 at=planetSphere(vMainUV1);
      #endif
      ${name}=${sum};
    }
    #endif
  `,
});

// The ship fill light points into the night side. Attenuate it on the globe
// only, keeping some cool reflected light and a continuous dusk transition.
export class PlanetLight extends MaterialPluginBase {
  // cityLights: how settled the world is, 0 (nobody) to 1; see cityLightsOf in arrival-preload.js.
  constructor(material,key){super(material,'PlanetLight',171);this.key=key;this.material=material;this.scene=material.getScene?.();this.cityLights=0;this._enable(true);}
  getUniforms(){return {ubo:[{name:'planetSun',size:3,type:'vec3'},{name:'planetCities',size:2,type:'vec2'}],vertex:'uniform vec2 planetCities;',fragment:'uniform vec3 planetSun; uniform vec2 planetCities;'};}
  bindForSubMesh(buffer){
    const {x,y,z}=this.key.direction,scale=-1/Math.max(.0001,Math.hypot(x,y,z)),settings=this.scene?settingsOf(this.scene):PLANET_QUALITY.high;
    buffer.updateFloat3('planetSun',x*scale,y*scale,z*scale);
    buffer.updateFloat2('planetCities',settings.cityLights?this.cityLights:0,this.coastal?1:0);
    // Images are shared between bodies; the level is each texture's own and takes effect the next time it is bound.
    const {diffuseTexture,bumpTexture,specularTexture}=this.material??{};
    for(const texture of [diffuseTexture,bumpTexture,specularTexture]) {
      if(texture)texture.anisotropicFilteringLevel=Math.min(settings.anisotropy,this.scene?.getEngine().getCaps().maxAnisotropy||1);
    }
  }
  getCustomCode(stage){
    return stage==='vertex'?broadPattern('vSettledCountry','planetCities.x>0.','planetNoise(at*4.3)*.68+planetNoise(at*11.+7.)*.32'):
      stage==='fragment'?{CUSTOM_FRAGMENT_DEFINITIONS:planetNoise+'varying float vSettledCountry;',CUSTOM_FRAGMENT_BEFORE_FOG:`
      #ifdef NORMAL
        float sunHeight=dot(vNormalW,planetSun);
        float daySide=smoothstep(-.32,.18,sunHeight);
        color.rgb*=mix(vec3(.43,.51,.62),vec3(1.),daySide);
        #ifdef DIFFUSE
        // City lights: land only, clustered, night only, and gone before the range where ground sites are modelled.
        if(planetCities.x>0.&&sunHeight<.04){
          float cityDistance=distance(vEyePosition.xyz,vPositionW);
          float night=(1.-smoothstep(-.22,.04,sunHeight))*smoothstep(2600.,5600.,cityDistance)*
            smoothstep(.16,.6,dot(vNormalW,normalize(vEyePosition.xyz-vPositionW)));
          if(night>0.){
            float land=1.,coast=0.;
            if(planetCities.y>.5){
              // Water is bluer than it is red. A blurred level of the same map says how near the shore is.
              vec3 around=textureLod(diffuseSampler,vDiffuseUV,5.).rgb;
              float sea=smoothstep(-.03,.07,baseColor.b-baseColor.r),seaAround=smoothstep(-.03,.09,around.b-around.r);
              land=(1.-sea)*(1.-smoothstep(.5,.75,min(baseColor.r,min(baseColor.g,baseColor.b))));
              coast=1.-abs(2.*seaAround-1.);
            }
            float edge=mix(.8,.42,planetCities.x);
            float settled=smoothstep(edge,edge+.2,vSettledCountry+.2*coast)*land;
            if(settled>0.){
              vec3 at=planetSphere(vDiffuseUV);
              float towns=smoothstep(.5,.82,planetNoise(at*31.+3.));
              // Points of light inside the towns, in two sizes. Each fades to its average where it would be smaller than a pixel.
              float lamps=mix(.3,smoothstep(.45,.85,planetNoise(at*97.)),1.-smoothstep(9000.,18000.,cityDistance));
              float points=mix(.3,smoothstep(.5,.8,planetNoise(at*263.+5.)),1.-smoothstep(5000.,11000.,cityDistance));
              float glow=settled*(.04+towns*(.1+(.35+1.5*lamps)*(.25+2.5*points)*.6));
              color.rgb+=mix(vec3(1.,.55,.2),vec3(1.,.84,.58),towns*lamps)*glow*night*1.1;
            }
          }
        }
        #endif
      #endif
    `}:null;
  }
}

// Close approaches reveal a material at two physical scales. Both project in
// three dimensions so the coastline, longitude seam and poles stay continuous.
export class GroundDetail extends MaterialPluginBase {
  constructor(material) {super(material,'GroundDetail',170);this.scene=material.getScene();this._enable(true);}
  getUniforms(){return {ubo:[{name:'terrainType',size:1,type:'float'},{name:'cloudShift',size:1,type:'float'},{name:'groundDetail',size:2,type:'vec2'}],vertex:'uniform float terrainType;',fragment:'uniform float terrainType; uniform float cloudShift; uniform vec2 groundDetail;'};}
  getSamplers(samplers){samplers.push('groundMap');}
  bindForSubMesh(buffer){
    buffer.updateFloat('terrainType',this.texture?(this.terrainType??0):-1);
    if(this.terrainType===1)buffer.updateFloat('cloudShift',this.scene.metadata?.cinematicFlight?(performance.now()/3600000)%1:-1);
    const settings=settingsOf(this.scene);
    buffer.updateFloat2('groundDetail',settings.scales,settings.reach);
    if(this.texture) {
      this.texture.anisotropicFilteringLevel=Math.min(settings.anisotropy,this.scene.getEngine?.().getCaps().maxAnisotropy||1);
      buffer.setTexture('groundMap',this.texture);
    }
  }
  getCustomCode(stage) {
    if(stage==='vertex')return broadPattern('vCrackedCountry','terrainType>2.5','planetNoise(at*2.3+11.)*.66+planetNoise(at*5.9)*.34');
    if(stage!=='fragment')return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:planetNoise+`
        varying float vCrackedCountry;
        uniform sampler2D groundMap;
        vec3 groundTurn(vec3 p) {
          return vec3(dot(p,vec3(.8,-.6,0.)),dot(p,vec3(.48,.64,-.6)),dot(p,vec3(.36,.48,.8)));
        }
        vec3 groundUnturn(vec3 p){
          return p.x*vec3(.8,-.6,0.)+p.y*vec3(.48,.64,-.6)+p.z*vec3(.36,.48,.8);
        }
        // Explicit gradients: a fetch with implicit ones inside a branch makes Direct3D run the branch for every pixel.
        vec2 groundTile(vec3 p,vec3 dx,vec3 dy,vec3 n,out vec3 gradient){
          vec3 w=pow(abs(n),vec3(5.));
          w/=dot(w,vec3(1.));
          vec4 x=textureGrad(groundMap,p.yz,dx.yz,dy.yz),y=textureGrad(groundMap,p.zx,dx.zx,dy.zx),z=textureGrad(groundMap,p.xy,dx.xy,dy.xy);
          vec2 sx=x.rg-.5,sy=y.rg-.5,sz=z.rg-.5;
          gradient=w.x*vec3(0.,sx)+w.y*vec3(sy.y,0.,sy.x)+w.z*vec3(sz,0.);
          vec4 materialSample=w.x*x+w.y*y+w.z*z;
          return vec2(materialSample.b,clamp(2.*materialSample.a-1.,0.,1.));
        }`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE:`
        vec3 groundP=vPositionW;
        float groundDistance=distance(vEyePosition.xyz,groundP);
        // Reveal broad relief on the inbound leg. Keep the painted geography
        // visible until the camera can resolve individual ground formations.
        float approachDetail=1.-smoothstep(1800.,groundDetail.y,groundDistance);
        vec3 groundDX=dFdx(groundP),groundDY=dFdy(groundP);
        float surfaceDetail=1.-smoothstep(360.,2600.,groundDistance);
        float nearGround=approachDetail*mix(.18,1.,surfaceDetail);
        #ifdef DIFFUSE
        vec2 highDX=dFdx(vDiffuseUV)*vec2(1.,-1.),highDY=dFdy(vDiffuseUV)*vec2(1.,-1.);
        // Reuse the bright cloud bands from the ocean map as high cirrus.
        // Only the upper layer moves. Coastlines and reflections stay fixed.
        if(cloudShift>=0. && terrainType==1. && groundDistance>1800.){
          vec2 highUV=vec2(vDiffuseUV.x+.34+cloudShift,1.-vDiffuseUV.y);
          vec3 high=textureGrad(diffuseSampler,highUV,highDX,highDY).rgb;
          float cloud=smoothstep(.54,.94,min(high.r,min(high.g,high.b)));
          baseColor.rgb=mix(baseColor.rgb,vec3(.88,.94,1.),cloud*.44*(1.-approachDetail));
        }
        // Ice: broad smooth plains among the cracked regions, and cracks that fade with distance, or the globe reads as leather.
        // The plains are paler and evener in colour, the cracked country is deeper. Coasts, water and towns stay as painted.
        float cracked=1.;
        if(terrainType>2.5){
          cracked=smoothstep(.43,.6,vCrackedCountry);
          float calm=max((1.-cracked)*.82,.5*smoothstep(3500.,13000.,groundDistance))*smoothstep(900.,3200.,groundDistance);
          normalW=normalize(mix(normalW,normalize(vNormalW),calm));
          vec3 even=textureLod(diffuseSampler,vDiffuseUV,5.).rgb;
          float frozen=smoothstep(.34,.6,min(baseColor.r,min(baseColor.g,baseColor.b)))*smoothstep(.4,.62,min(even.r,min(even.g,even.b)))*smoothstep(900.,3200.,groundDistance);
          baseColor.rgb=mix(baseColor.rgb,mix(mix(baseColor.rgb,even,.6)*vec3(1.05,1.07,1.09),baseColor.rgb+.55*(baseColor.rgb-even)-vec3(.09,.06,.035),cracked),frozen);
          baseColor.rgb=clamp(baseColor.rgb,0.,1.);
          cracked=mix(1.,cracked,smoothstep(900.,3200.,groundDistance));
        }
        #endif
        #ifndef DIFFUSE
        float cracked=1.;
        #endif
        if(terrainType>=0.&&nearGround>0.){
          vec3 p=groundTurn(groundP), groundNormal=normalize(vNormalW);
          vec3 facing=groundTurn(groundNormal);
          vec3 broadSlope,fineSlope=vec3(0.);
          vec3 dx=groundTurn(groundDX),dy=groundTurn(groundDY);
          vec2 formation=groundTile(p/187.,dx/187.,dy/187.,facing,broadSlope);
          vec2 fine=vec2(.5,formation.y);
          if(groundDetail.x>1.5)fine=groundTile(groundTurn(p)/43.+vec3(.19,.57,.32)+.08*formation.x,groundTurn(dx)/43.,groundTurn(dy)/43.,groundTurn(facing),fineSlope);
          float bed=clamp((formation.x-.28)*2.,0.,1.);
          float grain=fine.x-.5;
          vec3 pigment;
          vec2 strength;
          if(terrainType<.5){
            float strata=.7*formation.y+.3*fine.y;
            pigment=mix(vec3(.51,.29,.17),vec3(.82,.63,.43),bed);
            pigment*=1.+.34*grain-.13*strata;
            strength=vec2(.75,.40);
          }else if(terrainType<1.5){
            float sea=smoothstep(-.03,.09,baseColor.b-baseColor.r);
            vec3 water=mix(vec3(.036,.14,.21),vec3(.082,.30,.34),bed);
            water+=vec3(.10,.14,.14)*smoothstep(.27,.74,.75*formation.y+.25*fine.y);
            vec3 shore=mix(vec3(.18,.24,.15),vec3(.40,.42,.28),bed)*(1.+.23*grain);
            pigment=mix(shore,water,sea);
            strength=mix(vec2(.55,.28),vec2(.42,.072),sea);
          }else if(terrainType<2.5){
            pigment=mix(vec3(.145,.145,.15),vec3(.40,.32,.27),bed);
            pigment*=.92+.37*grain+.15*formation.y;
            strength=vec2(.84,.49);
          }else{
            float seam=clamp(.88*formation.y+.29*fine.y,0.,1.)*mix(.12,1.,cracked);
            pigment=mix(vec3(.55,.70,.78),vec3(.88,.91,.92),bed);
            pigment=mix(pigment*(1.+.20*grain),vec3(.24,.46,.56),seam*.77);
            strength=vec2(.71,.36)*mix(.3,1.,cracked);
          }
          pigment*=.85+.36*dot(baseColor.rgb,vec3(.299,.587,.114));
          baseColor.rgb=mix(baseColor.rgb,pigment,nearGround);
          vec3 n=normalize(mix(normalW,groundNormal,nearGround));
          vec3 slope=groundUnturn(strength.x*broadSlope+groundUnturn(strength.y*fineSlope));
          normalW=normalize(n-nearGround*(slope-groundNormal*dot(slope,groundNormal)));
        }`
    };
  }
}

