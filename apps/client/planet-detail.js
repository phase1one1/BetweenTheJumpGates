import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';

// The ship fill light points into the night side. Attenuate it on the globe
// only, keeping some cool reflected light and a continuous dusk transition.
export class PlanetLight extends MaterialPluginBase {
  constructor(material,key){super(material,'PlanetLight',171);this.key=key;this._enable(true);}
  getUniforms(){return {ubo:[{name:'planetSun',size:3,type:'vec3'}],fragment:'uniform vec3 planetSun;'};}
  bindForSubMesh(buffer){
    const {x,y,z}=this.key.direction,scale=-1/Math.max(.0001,Math.hypot(x,y,z));
    buffer.updateFloat3('planetSun',x*scale,y*scale,z*scale);
  }
  getCustomCode(stage){
    return stage==='fragment'?{CUSTOM_FRAGMENT_BEFORE_FOG:`
      #ifdef NORMAL
        float daySide=smoothstep(-.32,.18,dot(vNormalW,planetSun));
        color.rgb*=mix(vec3(.43,.51,.62),vec3(1.),daySide);
      #endif
    `}:null;
  }
}

// Close approaches reveal a material at two physical scales. Both project in
// three dimensions so the coastline, longitude seam and poles stay continuous.
export class GroundDetail extends MaterialPluginBase {
  constructor(material) {super(material,'GroundDetail',170);this.scene=material.getScene();this._enable(true);}
  getUniforms(){return {ubo:[{name:'terrainType',size:1,type:'float'},{name:'cloudShift',size:1,type:'float'}],fragment:'uniform float terrainType; uniform float cloudShift;'};}
  getSamplers(samplers){samplers.push('groundMap');}
  bindForSubMesh(buffer){
    buffer.updateFloat('terrainType',this.texture?(this.terrainType??0):-1);
    if(this.terrainType===1)buffer.updateFloat('cloudShift',this.scene.metadata?.cinematicFlight?(performance.now()/3600000)%1:-1);
    if(this.texture)buffer.setTexture('groundMap',this.texture);
  }
  getCustomCode(stage) {
    if(stage!=='fragment')return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:`
        uniform sampler2D groundMap;
        vec3 groundTurn(vec3 p) {
          return vec3(dot(p,vec3(.8,-.6,0.)),dot(p,vec3(.48,.64,-.6)),dot(p,vec3(.36,.48,.8)));
        }
        vec3 groundUnturn(vec3 p){
          return p.x*vec3(.8,-.6,0.)+p.y*vec3(.48,.64,-.6)+p.z*vec3(.36,.48,.8);
        }
        vec2 groundTile(vec3 p,vec3 n,out vec3 gradient){
          vec3 w=pow(abs(n),vec3(5.));
          w/=dot(w,vec3(1.));
          vec4 x=texture2D(groundMap,p.yz),y=texture2D(groundMap,p.zx),z=texture2D(groundMap,p.xy);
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
        float approachDetail=1.-smoothstep(1800.,12000.,groundDistance);
        float surfaceDetail=1.-smoothstep(360.,2600.,groundDistance);
        float nearGround=approachDetail*mix(.18,1.,surfaceDetail);
        #ifdef DIFFUSE
        // Reuse the bright cloud bands from the ocean map as high cirrus.
        // Only the upper layer moves. Coastlines and reflections stay fixed.
        if(cloudShift>=0. && terrainType==1. && groundDistance>1800.){
          vec2 highUV=vec2(vDiffuseUV.x+.34+cloudShift,1.-vDiffuseUV.y);
          vec3 high=TEXRD(diffuseSampler,highUV).rgb;
          float cloud=smoothstep(.54,.94,min(high.r,min(high.g,high.b)));
          baseColor.rgb=mix(baseColor.rgb,vec3(.88,.94,1.),cloud*.44*(1.-approachDetail));
        }
        #endif
        if(terrainType>=0.&&nearGround>0.){
          vec3 p=groundTurn(groundP), groundNormal=normalize(vNormalW);
          vec3 facing=groundTurn(groundNormal);
          vec3 broadSlope,fineSlope;
          vec2 formation=groundTile(p/187.,facing,broadSlope);
          vec2 fine=groundTile(groundTurn(p)/43.+vec3(.19,.57,.32)+.08*formation.x,groundTurn(facing),fineSlope);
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
            float seam=clamp(.88*formation.y+.29*fine.y,0.,1.);
            pigment=mix(vec3(.55,.70,.78),vec3(.88,.91,.92),bed);
            pigment=mix(pigment*(1.+.20*grain),vec3(.24,.46,.56),seam*.77);
            strength=vec2(.71,.36);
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

