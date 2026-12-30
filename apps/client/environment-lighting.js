import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {ECLIPSE_LIGHT_LAYER} from './render-layers.mjs';
import {hullOcclusion,systemOcclusion} from './stellar-eclipse.mjs';
import {coveringHulls} from './covering-hulls.js';
import {systemStar,starAngularDegrees} from '../../packages/sim/system-bodies.mjs';
import {skyDiameterDegrees} from './star-colour.mjs';
import {switchLight} from './light-switch.js';

const UMBRA_EXPOSURE=.20,FADE_SECONDS=.14;
// How far round the subject ships share its shade, metres: a planet's edge, and the much wider shadow of a great hull.
const SHADE_REACH=1050,HULL_SHADE_REACH=5000;

function receivesStarlight(mesh){
  if(!mesh.layerMask)return false;
  const material=mesh.material;
  return material && !material.disableLighting;
}

// In hyperspace: a warm key from above and to one side, so that a hull has a lit flank and a dark one, and a dim red from all round.
const HYPER_KEY={diffuse:[1,.40,.29],specular:[.42,.13,.09],intensity:.72,direction:[.52,-.74,.43]};
const HYPER_FILL={sky:[.135,.032,.034],ground:[.040,.005,.008],specular:[.03,.006,.006]};
// Seconds into a ride at which the lights change to those of the place it leads to: well after the crossing, well before the exit.
const RIDE_SETTLE=1.6;

/** One hemispheric light that shines like two: the lane's own dim red from above, and a glow from `d` with the colour `c`. Exact but for the
    direction, which the colours share. Pure. */
export function blendGlow({sky,ground},c,d){
  const size=Math.hypot(d.x,d.y,d.z)||1,x=d.x/size,y=d.y/size,z=d.z/size,weight=[.5,.3,.2],to=[0,0,0];
  for(let i=0;i<3;i++){
    const own=(sky[i]-ground[i])/2,glow=c[i]/2;
    to[0]+=weight[i]*glow*x;to[1]+=weight[i]*(own+glow*y);to[2]+=weight[i]*glow*z;
  }
  const length=Math.hypot(...to)||1,direction=to.map(v=>v/length),diffuse=[],back=[];
  for(let i=0;i<3;i++){
    const mean=(sky[i]+ground[i]+c[i])/2,own=(sky[i]-ground[i])/2,glow=c[i]/2;
    const lean=Math.max(-mean,Math.min(mean,own*direction[1]+glow*(direction[0]*x+direction[1]*y+direction[2]*z)));
    diffuse.push(mean+lean);back.push(mean-lean);
  }
  return {diffuse,ground:back,direction};
}

/** Keep body illumination and the distant key fixed. Only lit meshes on nearby eclipse subjects use the dimmed key. */
export function createEnvironmentLighting(scene,{planet,atmosphere,fill,key,eclipse,nearbyRoots}){
  // Reuse the hemispheric slot for cool skylight across the unlit flank.
  // Keep colour underneath and let the star own the highlights.
  fill.diffuse.set(.66,.81,1);
  fill.groundColor.set(.16,.215,.32);
  fill.specular.set(.13,.18,.26);
  const bounce=new DirectionalLight('Epsilon III reflected desert light',Vector3.Up(),scene);
  bounce.diffuse=Color3.FromHexString('#e7ba90');
  bounce.specular=Color3.FromHexString('#493723');
  bounce.excludedMeshes=[planet,atmosphere];
  bounce.intensity=0;
  eclipse.includeOnlyWithLayerMask=ECLIPSE_LIGHT_LAYER;
  eclipse.intensity=0;
  key.excludeWithLayerMask|=ECLIPSE_LIGHT_LAYER;
  // Fog is hyperspace's (hyperspace-scene.js), but its mode is part of every shader. It is always on, and has no density in ordinary space:
  // a crossing changes two numbers and no shader.
  scene.fogMode=Scene.FOGMODE_EXP2;scene.fogDensity=0;
  let system,planetsHide,starWay=[0,1,0],starSize=0,covers=[],eyeAt=null,eyeCover=0,byHull=false,shade=0,away=null,riding=0;
  const plain={up:Color3.White(),down:Color3.White(),lit:false};
  // The star is hidden by a planet or by a very large hull. A hull never shades itself.
  const hullHides=(position,root)=>covers.length?hullOcclusion(root?covers.filter(hull=>hull.root!==root):covers,position,starWay,starSize):0;
  const occlusionAt=(position,root)=>Math.max(planetsHide(position),hullHides(position,root));
  // Keep surviving tags in place instead of rebuilding a set of every lit mesh each frame.
  const tagged=new Map();
  let frameStamp=0,nearby=new Set(),nextNearby=new Set();

  function removeTag(mesh){
    if(mesh.instancedBuffers?.hullSun!==undefined)mesh.instancedBuffers.hullSun=1;
    if(!mesh.isDisposed() && (mesh.layerMask&ECLIPSE_LIGHT_LAYER))mesh.layerMask&=~ECLIPSE_LIGHT_LAYER;
  }

  function clearEclipse(){
    for(const mesh of tagged.keys())removeTag(mesh);
    tagged.clear();nearby.clear();
    shade=0;eclipse.intensity=0;
  }

  function addHull(root){
    // The model can attach or reparent children during this frame, including asynchronous LOD meshes.
    for(const mesh of root.getChildMeshes(false,receivesStarlight)){
      tagged.set(mesh,frameStamp);
      // Babylon chooses lights on the shared source. Match the alternate
      // key per instance without dimming other ships, skylight or emissions.
      if(mesh.instancedBuffers?.hullSun!==undefined){
        mesh.instancedBuffers.hullSun=1-(1-UMBRA_EXPOSURE)*shade;
        continue;
      }
      if(!(mesh.layerMask&ECLIPSE_LIGHT_LAYER))mesh.layerMask|=ECLIPSE_LIGHT_LAYER;
    }
  }

  function updateEclipse(subject,dt){
    if(!subject){clearEclipse();return;}
    const hull=hullHides(subject.position,subject),target=Math.max(planetsHide(subject.position),hull);
    byHull=hull>.02&&hull>=target;
    shade+=(target-shade)*(-Math.expm1(-dt/FADE_SECONDS));
    if(shade<.006){if(tagged.size)clearEclipse();return;}
    eclipse.intensity=key.intensity*(1-(1-UMBRA_EXPOSURE)*shade);
    frameStamp++;
    addHull(subject);
    const position=subject.position;
    for(const root of nearbyRoots()){
      if(root===subject || !root.isEnabled() || root.metadata?.farHidden)continue;
      const held=nearby.has(root);
      const reach=(byHull?HULL_SHADE_REACH:SHADE_REACH)+(held?100:0);
      if(Vector3.DistanceSquared(root.position,position)>reach*reach)continue;
      // Other subjects are eclipsed only if the same local fade is a reasonable fit at their own position.
      const minimum=held?Math.max(.03,shade-.32):Math.max(.06,shade-.24);
      if(occlusionAt(root.position,root)<minimum)continue;
      nextNearby.add(root);addHull(root);
    }
    for(const [mesh,stamp] of tagged){
      if(stamp===frameStamp)continue;
      removeTag(mesh);tagged.delete(mesh);
    }
    [nearby,nextNearby]=[nextNearby,nearby];nextNearby.clear();
  }

  // In hyperspace no star shines: the hulls are dark shapes with one lit flank (the series' ships are near-black there). The star's own
  // values are kept and come back with the first frame of ordinary space. The same lights shine on both sides of a crossing, only their
  // colours change. The desert light goes out at once, but is switched for the next system's need during the ride.
  // glow: {x,y,z,r,g,b,level}, a light in the clouds (hyperspace-scene.js); destination: the system the ride leads to.
  function hyperLight(dt,{glow,destination}={}){
    if(!away || key.diffuse!==away.diffuse){
      if(away)away.star={...away.star,diffuse:key.diffuse,intensity:key.intensity,direction:key.direction.clone()}; // another system's star was set meanwhile
      else {
        away={star:{diffuse:key.diffuse,specular:key.specular,intensity:key.intensity,direction:key.direction.clone()},fill:[fill.diffuse.clone(),fill.groundColor.clone(),fill.specular.clone(),fill.intensity]};
        riding=0;
      }
      away.diffuse=key.diffuse=Color3.FromArray(HYPER_KEY.diffuse);key.specular=Color3.FromArray(HYPER_KEY.specular);
      key.intensity=HYPER_KEY.intensity;key.direction.fromArray(HYPER_KEY.direction);
      fill.specular.fromArray(HYPER_FILL.specular);fill.intensity=1;bounce.intensity=0;
    }
    const level=glow?.level??0,lit=blendGlow(HYPER_FILL,[(glow?.r??0)*level,(glow?.g??0)*level,(glow?.b??0)*level],glow??Vector3.UpReadOnly);
    fill.diffuse.fromArray(lit.diffuse);fill.groundColor.fromArray(lit.ground);fill.direction.fromArray(lit.direction);
    const before=riding;riding+=dt;
    if(destination && before<RIDE_SETTLE && riding>=RIDE_SETTLE)switchLight(bounce,destination==='epsilon');
  }
  function starLight(){
    if(!away)return;
    const {star,fill:[diffuse,ground,specular,intensity]}=away,changed=key.diffuse!==away.diffuse;
    if(!changed){key.diffuse=star.diffuse;key.intensity=star.intensity;key.direction.copyFrom(star.direction);}
    key.specular=star.specular;
    fill.diffuse.copyFrom(diffuse);fill.groundColor.copyFrom(ground);fill.specular.copyFrom(specular);fill.intensity=intensity;
    away=null;system=undefined;
  }

  // A great light in ordinary space (a strike on a planet) tints the skylight of every hull: {x,y,z (toward it),r,g,b,level}.
  function addGlow(glow){
    const level=glow?.level??0;
    if(level<=.002){if(plain.lit){fill.diffuse.copyFrom(plain.up);fill.groundColor.copyFrom(plain.down);plain.lit=false;}return;}
    if(!plain.lit){plain.up.copyFrom(fill.diffuse);plain.down.copyFrom(fill.groundColor);plain.lit=true;}
    const lean=fill.direction.x*glow.x+fill.direction.y*glow.y+fill.direction.z*glow.z,up=level*(1+lean),down=level*(1-lean);
    fill.diffuse.set(plain.up.r+glow.r*up,plain.up.g+glow.g*up,plain.up.b+glow.b*up);
    fill.groundColor.set(plain.down.r+glow.r*down,plain.down.g+glow.g*down,plain.down.b+glow.b*down);
  }

  return {
    // hyper: the ship flies in hyperspace this frame; ride: see hyperLight. In ordinary space ride.glow is addGlow's.
    frame(nextSystem,cameraPosition,subject,dt,hyper=false,ride){
      if(hyper){addGlow(null);covers=[];eyeCover=0;clearEclipse();hyperLight(dt,ride);return;}
      starLight();
      if(nextSystem!==system){
        clearEclipse();
        addGlow(null);system=nextSystem;planetsHide=systemOcclusion(system);
        const star=systemStar(system);
        starWay=star?Vector3.FromArray(star.direction).normalize().asArray():[0,1,0];starSize=star?Math.tan(skyDiameterDegrees(starAngularDegrees(star))*Math.PI/360):0;
        eclipse.direction.copyFrom(key.direction);
        eclipse.diffuse.copyFrom(key.diffuse);
        eclipse.specular.copyFrom(key.specular);
        const epsilon=system==='epsilon';
        bounce.intensity=epsilon ? .27 : 0;
        switchLight(bounce,epsilon);
        fill.direction.copyFrom(key.direction);
        fill.direction.y+=.95;
        fill.direction.normalize();
        fill.intensity=epsilon ? .49 : .55;
      }
      if(system==='epsilon')cameraPosition.subtractToRef(planet.position,bounce.direction).normalize();
      covers=coveringHulls(nearbyRoots());
      eyeAt=cameraPosition;eyeCover=hullHides(cameraPosition);
      updateEclipse(subject,dt);addGlow(ride?.glow);
    },
    /** How much of the star the great hulls hide from the camera, and the first of them: {level, root (null when there is none)}. */
    cover:()=>({level:eyeCover,root:covers.find(hull=>eyeCover>.01&&hullOcclusion([hull],eyeAt,starWay,starSize)>=eyeCover)?.root??covers[0]?.root??null}),
    stats:()=>({system,exposure:tagged.size ? 1-(1-UMBRA_EXPOSURE)*shade : 1,key:key.intensity,fill:fill.intensity,eclipseMeshes:tagged.size}),
  };
}
